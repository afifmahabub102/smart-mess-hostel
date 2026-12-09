const API_BASE =
  "https://tokenized.sandbox.bka.sh/v2/tokenized-checkout";
const CHECKOUT_HOST = "sandbox.payment.bkash.com";
const REQUEST_TIMEOUT_MS = 30000;
const TERMINAL_PAYMENT_STATUSES = new Set([
  "cancel",
  "cancelled",
  "canceled",
  "declined",
  "expired",
  "failed",
  "failure",
]);

let tokenCache = null;
let tokenRequest = null;

class BkashError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "BkashError";
    this.status = status;
  }
}

class BkashPaymentNotCompletedError extends BkashError {
  constructor(providerStatus) {
    super("bKash has not completed this payment", 409);
    this.name = "BkashPaymentNotCompletedError";
    this.providerStatus = providerStatus;
    this.terminal = TERMINAL_PAYMENT_STATUSES.has(
      String(providerStatus).toLowerCase(),
    );
  }
}

function getCredentials() {
  const credentials = {
    username: process.env.BKASH_USERNAME,
    password: process.env.BKASH_PASSWORD,
    appKey: process.env.BKASH_APP_KEY,
    appSecret: process.env.BKASH_APP_SECRET,
  };
  if (Object.values(credentials).some((value) => !value)) {
    throw new BkashError("bKash sandbox credentials are not configured", 503);
  }
  return credentials;
}

function safeBaseUrl(value, label) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new BkashError(`${label} must be a valid absolute URL`, 503);
  }
  if (
    (process.env.NODE_ENV === "production" && url.protocol !== "https:") ||
    (url.protocol !== "https:" &&
      !(url.protocol === "http:" && url.hostname === "localhost"))
  ) {
    throw new BkashError(`${label} must use HTTPS`, 503);
  }
  return url.origin;
}

function getPublicUrls() {
  const apiUrl = safeBaseUrl(process.env.API_PUBLIC_URL, "API_PUBLIC_URL");
  const clientUrl = safeBaseUrl(
    process.env.CLIENT_URL || "http://localhost:3000",
    "CLIENT_URL",
  );
  return { apiUrl, clientUrl };
}

function validateConfiguration() {
  getCredentials();
  return getPublicUrls();
}

async function requestJson(path, { headers, body }) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new BkashError("Could not reach the bKash sandbox");
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new BkashError("bKash returned an invalid response");
  }
  if (!response.ok) {
    throw new BkashError("bKash sandbox request failed");
  }
  return data;
}

async function requestToken(credentials) {
  const credentialKey = `${credentials.username}\0${credentials.appKey}`;
  if (
    tokenCache?.credentialKey === credentialKey &&
    tokenCache.expiresAt > Date.now()
  ) {
    return tokenCache.idToken;
  }
  if (tokenRequest) return tokenRequest;

  tokenRequest = (async () => {
    const refreshing =
      tokenCache?.credentialKey === credentialKey &&
      tokenCache.refreshToken;
    const tokenResponse = await requestJson(
      refreshing ? "/auth/refresh-token" : "/auth/grant-token",
      {
        headers: {
          username: credentials.username,
          password: credentials.password,
        },
        body: {
          app_key: credentials.appKey,
          app_secret: credentials.appSecret,
          ...(refreshing ? { refresh_token: tokenCache.refreshToken } : {}),
        },
      },
    );
    const expiresIn = Number(tokenResponse.expires_in);
    if (
      tokenResponse.statusCode !== "0000" ||
      typeof tokenResponse.id_token !== "string" ||
      !tokenResponse.id_token ||
      typeof tokenResponse.refresh_token !== "string" ||
      !tokenResponse.refresh_token ||
      !Number.isFinite(expiresIn) ||
      expiresIn <= 300
    ) {
      throw new BkashError("Could not obtain a bKash authorization token");
    }

    tokenCache = {
      credentialKey,
      idToken: tokenResponse.id_token,
      refreshToken: tokenResponse.refresh_token || null,
      expiresAt: Date.now() + (expiresIn - 300) * 1000,
    };
    return tokenCache.idToken;
  })();

  try {
    return await tokenRequest;
  } finally {
    tokenRequest = null;
  }
}

async function authorizedRequest(path, credentials, body) {
  const idToken = await requestToken(credentials);
  return requestJson(path, {
    headers: {
      Authorization: idToken,
      "X-App-Key": credentials.appKey,
    },
    body,
  });
}

function toCents(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  return Math.round(amount * 100);
}

function verifyCompletedPayment(response, checkout) {
  const invoice =
    response.merchantInvoiceNumber ?? response.merchantInvoice;
  if (
    response.paymentId !== checkout.providerPaymentId ||
    response.transactionStatus !== "Completed" ||
    response.currency !== "BDT" ||
    response.intent !== "sale" ||
    invoice !== checkout.id ||
    response.payerReference !== checkout.id ||
    toCents(response.amount) !== toCents(checkout.amount) ||
    typeof response.trxId !== "string" ||
    !response.trxId.trim()
  ) {
    throw new BkashError("bKash payment details did not match the checkout");
  }
  return {
    transactionId: response.trxId.trim(),
    amount: toCents(response.amount) / 100,
  };
}

async function createPayment({ checkoutId, amount, callbackUrl }) {
  const credentials = getCredentials();
  const result = await authorizedRequest(
    "/payment/create",
    credentials,
    {
      payerReference: checkoutId,
      callbackURL: callbackUrl,
      amount: Number(amount).toFixed(2),
      currency: "BDT",
      intent: "sale",
      merchantInvoiceNumber: checkoutId,
    },
  );

  let checkoutUrl;
  try {
    checkoutUrl = new URL(result.bkashURL);
  } catch {
    throw new BkashError("bKash did not return a valid checkout URL");
  }
  if (
    checkoutUrl.protocol !== "https:" ||
    checkoutUrl.hostname !== CHECKOUT_HOST ||
    result.transactionStatus !== "Initiated" ||
    result.currency !== "BDT" ||
    result.intent !== "sale" ||
    result.merchantInvoiceNumber !== checkoutId ||
    typeof result.paymentId !== "string" ||
    !result.paymentId.trim() ||
    toCents(result.amount) !== toCents(amount)
  ) {
    throw new BkashError("bKash returned an invalid checkout response");
  }
  return {
    paymentId: String(result.paymentId),
    checkoutUrl: checkoutUrl.toString(),
  };
}

async function queryPayment(paymentId, credentials) {
  return authorizedRequest("/query/payment", credentials, { paymentId });
}

async function completePayment(checkout) {
  const credentials = getCredentials();
  let execution;
  try {
    execution = await authorizedRequest("/payment/execute", credentials, {
      paymentId: checkout.providerPaymentId,
    });
  } catch {
    execution = null;
  }

  if (execution?.transactionStatus === "Completed") {
    return verifyCompletedPayment(execution, checkout);
  }

  let query;
  try {
    query = await queryPayment(checkout.providerPaymentId, credentials);
  } catch {
    throw new BkashError("Could not verify the bKash transaction");
  }
  if (query.transactionStatus !== "Completed") {
    if (typeof query.transactionStatus !== "string") {
      throw new BkashError("bKash returned an invalid payment status");
    }
    throw new BkashPaymentNotCompletedError(query.transactionStatus);
  }
  return verifyCompletedPayment(query, checkout);
}

module.exports = {
  BkashError,
  BkashPaymentNotCompletedError,
  completePayment,
  createPayment,
  getPublicUrls,
  validateConfiguration,
  verifyCompletedPayment,
};

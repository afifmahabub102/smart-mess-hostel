const test = require("node:test");
const assert = require("node:assert/strict");
const {
  BkashPaymentNotCompletedError,
  completePayment,
  verifyCompletedPayment,
} = require("./bkash");

const checkout = {
  id: "b2b1d55d-ccba-4752-87ad-ec954d55d93e",
  amount: 125.5,
  providerPaymentId: "BKASH-PAYMENT-1",
};

const response = {
  paymentId: checkout.providerPaymentId,
  transactionStatus: "Completed",
  currency: "BDT",
  intent: "sale",
  merchantInvoiceNumber: checkout.id,
  payerReference: checkout.id,
  amount: "125.50",
  trxId: "BKASH-TRX-1",
};

test("accepts a completed bKash payment matching the checkout", () => {
  assert.deepEqual(verifyCompletedPayment(response, checkout), {
    transactionId: "BKASH-TRX-1",
    amount: 125.5,
  });
});

test("rejects a bKash payment with a different amount", () => {
  assert.throws(
    () =>
      verifyCompletedPayment(
        { ...response, amount: "125.49" },
        checkout,
      ),
    /did not match the checkout/,
  );
});

test("rejects a bKash payment with the wrong invoice or status", () => {
  assert.throws(
    () =>
      verifyCompletedPayment(
        { ...response, merchantInvoiceNumber: "different" },
        checkout,
      ),
    /did not match the checkout/,
  );
  assert.throws(
    () =>
      verifyCompletedPayment(
        { ...response, transactionStatus: "Initiated" },
        checkout,
      ),
    /did not match the checkout/,
  );
});

test("classifies terminal query statuses so failed checkouts can be released", async () => {
  const originalFetch = global.fetch;
  const originalEnv = {
    username: process.env.BKASH_USERNAME,
    password: process.env.BKASH_PASSWORD,
    appKey: process.env.BKASH_APP_KEY,
    appSecret: process.env.BKASH_APP_SECRET,
  };
  process.env.BKASH_USERNAME = "sandbox-user";
  process.env.BKASH_PASSWORD = "sandbox-password";
  process.env.BKASH_APP_KEY = "sandbox-key";
  process.env.BKASH_APP_SECRET = "sandbox-secret";
  const responses = [
    {
      statusCode: "0000",
      id_token: "sandbox-token",
      refresh_token: "sandbox-refresh",
      expires_in: 3600,
    },
    { transactionStatus: "Initiated" },
    { transactionStatus: "Failed" },
  ];
  global.fetch = async () => ({
    ok: true,
    json: async () => responses.shift(),
  });

  try {
    await assert.rejects(
      completePayment(checkout),
      (error) =>
        error instanceof BkashPaymentNotCompletedError &&
        error.providerStatus === "Failed" &&
        error.terminal,
    );
  } finally {
    global.fetch = originalFetch;
    for (const [key, value] of Object.entries({
      BKASH_USERNAME: originalEnv.username,
      BKASH_PASSWORD: originalEnv.password,
      BKASH_APP_KEY: originalEnv.appKey,
      BKASH_APP_SECRET: originalEnv.appSecret,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("keeps an initiated bKash query non-terminal", () => {
  const error = new BkashPaymentNotCompletedError("Initiated");
  assert.equal(error.terminal, false);
});

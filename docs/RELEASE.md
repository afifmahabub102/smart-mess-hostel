# Step 12 Release and Sandbox Guide

## Environment and database

- Use Node.js 20 or newer and MySQL.
- Copy `backend/.env.example` to `backend/.env` and
  `frontend/smart-mess/.env.example` to `frontend/smart-mess/.env.local`.
- Keep real credentials in deployment secrets or ignored `.env` files only.
- `API_PUBLIC_URL` must be the public HTTPS origin of the backend so bKash can
  reach its callback. For local sandbox work, expose the backend through a
  temporary HTTPS tunnel and use that origin.
- Set `DB_SSL=true` and HTTPS URLs in production.
- For a new database, apply `backend/db/schema.sql`, then
  `002_receipts.sql`, `004_hostel_rent_submissions.sql`, and
  `005_gateway_checkouts.sql`, in that order. The base schema already includes
  the Step 7 payment column; do not apply `003_monthly_hisab_payments.sql` again.
  For an existing database, follow `docs/pending_steps.md` and apply only
  migrations that have not already been applied.
- Do not run the demo seed script against production data.

## bKash sandbox

- Obtain sandbox merchant credentials through bKash merchant onboarding and
  set `BKASH_USERNAME`, `BKASH_PASSWORD`, `BKASH_APP_KEY`, and
  `BKASH_APP_SECRET` on the backend only.
- The integration uses bKash Tokenized Checkout v2 sandbox endpoints. It
  verifies the completed payment server-side, including payment ID, invoice,
  BDT currency, amount, intent, payer reference, and transaction ID. Browser
  callback parameters alone never confirm a payment.
- The current bKash authorization-token cache is process-local. Run one
  backend instance for sandbox use; horizontal scaling needs a shared,
  rate-limit-aware token store before release.
- A provider-verified transaction remains pending until the existing manager
  review confirms it. If a manager rejects a provider-verified payment, refund
  it through the bKash merchant portal and retain the provider reference.
- This integration targets sandbox only; it does not initiate live charges.

Nagad online checkout is deferred until its official merchant integration
contract is available. The existing Nagad transaction-reference workflow
remains available for manager review.

## PWA and reports

- Serve the frontend over HTTPS (or localhost during development) for service
  worker installation.
- The service worker caches only the generic offline page and app icon. It
  does not cache authenticated pages or API responses.
- Use **Print / Save PDF** on Monthly hisab and choose **Save as PDF** in the
  browser print dialog.

## Verification before release

Run these checks from the corresponding project directories:

```text
backend: npm test
frontend/smart-mess: npm run lint
frontend/smart-mess: npm run build
```

With the backend and database configured, verify `/api/health` and
`/api/db-check`, then test a bKash sandbox checkout for both monthly hisab and
hostel rent. Confirm a completed provider transaction appears as verified and
still awaits manager confirmation. Release remains pending until those
credential-backed sandbox smoke tests and deployment checks pass.



## 1. Current Progress

    Step Module                                         Status           Assigned owner
  ------ ---------------------------------------------- ---------------- ----------------
       1 Initial setup                                  Completed        Afif, Ayshi
       2 Database schema                                Completed        Afif
       3 Authentication, roles & multi-mess             Completed        Afif
       4 Frontend shell                                 Completed        Ayshi
       5 Meal on/off                                    Completed        Riya
       6 Bazar, expenses & receipt upload               Completed        Riya
       7 Monthly হিসাব & payment record                 Completed        Ayshi
       8 Settlement                                     Completed        nowrin
       9 Dispute & audit log                            Completed        nowrin
      10 Inventory & bazar planner                      Completed        Nowrin
      11 Members, notification & hostel module          Completed        Nowrin
      12 Payment integration, PDF, PWA & release work   In progress      nowrin

**Step 7 implementation notes:**

- `003_monthly_hisab_payments.sql` was applied and verified locally, including
  the `payments.hisab_id` foreign key to `monthly_hisab.id`.

- Do not re-import `002_receipts.sql` or the already-applied `003` migration.
- Managers can generate/refresh an open monthly hisab, review member balances,
  and finalize a past month after pending payments are resolved.
- Meal rate is the monthly bazar and expense total divided by meal count.
  Bazar buyers and expense creators receive contribution credit. Confirmed
  payments are allocated proportionally to members with credits, keeping total
  member balances at zero; a payment cannot exceed the payer's remaining due.
  Member-submitted payments stay pending until a manager confirms or marks
  them failed.
- Refreshing an open hisab replays confirmed payments. A previously confirmed
  payment above the payer's due must be reviewed before that hisab can refresh.
- The membership schema has no removal date. For a removed member, only
  explicitly saved meal rows can be counted; default meals cannot be reliably
  reconstructed for their removed period.
- Finalized hisabs and their payments are locked. Settlement remains Step 8.
- Bazar entries and expenses for a finalized month are also locked against
  creation and deletion.

**Step 8 implementation notes:**

- Active members can view all transfers for a finalized hisab in read-only mode.
  Managers can generate deterministic transfers and mark them paid; these
  actions are audit logged.
- The settlement screen is available from member and manager navigation.
  Settlement generation is idempotent when transfer rows already exist.

**Step 9 implementation notes:**

- Members can submit meal disputes and review their own dispute history.
  Managers can review all tenant disputes, approve or reject pending items,
  and leave a reply.
- Dispute creation and resolution are audit logged. Managers can browse
  tenant-scoped audit events with entity filtering and pagination.
- Disputes and audit-log APIs require an active tenant membership and enforce
  member/manager access server-side.

**Step 10 implementation notes:**

- Managers can create and edit tenant inventory items, set low-stock alert
  thresholds, and record signed stock adjustments with a reason. Stock cannot
  be reduced below zero; stock changes and inventory actions are audit logged.
- Inventory shows current quantities, low-stock indicators, and recent stock
  history. No database migration is needed; the existing inventory tables are
  used.
- Managers can view a month-to-date bazar forecast with recorded costs and
  meals, projected month-end totals, and an estimated meal rate. The estimate
  extrapolates observed daily averages and is labeled as a planning estimate.

**Step 11 implementation notes:**

- Managers can review active, pending, and removed members; approve or decline
  join requests; and remove or restore member accounts. Membership changes are
  audit logged, and removal frees an assigned hostel seat while preserving rent
  history. Restoring a removed member starts a new joined-at period; the schema
  does not retain complete membership-period history.
- Members and managers have a tenant-scoped notification inbox with unread and
  read actions. Join requests, membership decisions, seat assignment/rent
  changes, and rent due/payment changes create notifications. Applicants can
  read join decision notifications from the mess-selection screen.
- Hostel managers can manage rooms and seats, assign active members, set
  monthly rent, and generate idempotent monthly dues. Members submit full or
  partial rent payments with a method, transaction reference, optional note,
  and optional receipt; hostel managers confirm or reject each submission.
  Confirmed and pending amounts determine each rent balance, while existing
  rent rows already marked paid remain preserved as legacy records.
- All active hostel members can view a read-only monthly rent ledger with billed,
  confirmed, pending, and outstanding amounts and the latest confirmer. Payment
  references and receipts are limited to the submitting member and hostel
  manager. Rent submission/review actions are audit logged and notify the
  relevant members or managers.
- Apply `backend/db/migrations/004_hostel_rent_submissions.sql` once, after
  `003_monthly_hisab_payments.sql` and the receipt migration. The migration is
  required before using rent submission or receipt endpoints.

**Next planned step:** Step 12 --- Payment integration, PDF, PWA & release work.

**Step 12 progress:**

- The monthly hisab screen can be printed or saved as PDF from the browser.
- The frontend has a web manifest, app icon, and service worker. Offline
  navigation shows a generic offline page; authenticated pages and API
  responses are not cached.
- Manager dashboard and six-month analytics, member home, and role-aware
  profile screens are now available in the sidebar.
- bKash Tokenized Checkout v2 sandbox supports monthly hisab and hostel rent.
  Provider-side completion is verified before a payment is marked verified;
  the existing manager confirmation workflow remains in place.
- Nagad online checkout is deferred by request until its official integration
  contract is available. Existing Nagad transaction-reference submissions
  remain supported.
- Apply `005_gateway_checkouts.sql` after the applicable earlier migrations.
  For a new database whose base schema already includes the Step 7 payment
  column, do not reapply `003_monthly_hisab_payments.sql`; see
  `docs/RELEASE.md` for the exact order.
- Release checks and credential-backed bKash sandbox smoke tests remain
  pending. See `docs/RELEASE.md`.

------------------------------------------------------------------------


------------------------------------------------------------------------



------------------------------------------------------------------------ -->



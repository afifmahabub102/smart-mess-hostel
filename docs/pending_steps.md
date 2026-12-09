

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
       9 Dispute & audit log                            Completed        Riya
      10 Inventory & bazar planner                      Completed        Nowrin
      11 Members, notification & hostel module          Pending          Nowrin
      12 Payment integration, PDF, PWA & release work   Pending          Afif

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

**Next planned step:** Step 11 --- Members, notification & hostel module.

------------------------------------------------------------------------


------------------------------------------------------------------------



------------------------------------------------------------------------ -->



# Smart Mess & Hostel System — Presentation Speech

**Estimated duration:** 6–8 minutes
**Language:** English
**Speakers:** 4 team members

## Member 1 — Riya Rani Dhar
### Slides 1–4: Introduction, problem, workflow, and user roles

**Slide 1 — Introduction**

Good morning, respected sir and everyone. We are here to present our project, *Smart Mess & Hostel System*. It is a digital platform designed to make mess and hostel operations more organized, transparent, and easier to manage.

**Slide 2 — The problem**

In many messes, meal counts, bazar receipts, shared expenses, and monthly dues are handled through paper, chat, or spreadsheets. Information can become outdated, and it may be difficult to verify who owes or is owed money.

**Slide 3 — Our workflow**

Our system connects these activities in one workflow. Members update their meals, managers see the meal information, bazar and expenses are recorded, and the system calculates monthly balances for review and settlement.

**Slide 4 — User roles**

The platform supports different roles: super admins, mess managers, hostel managers, and members. Each role has its own workspace and permissions. It also supports multiple messes, with data scoped to the selected workspace.

**Handoff**

Now, Aishi will explain the main features and how the meal, accounting, and hostel modules work.

## Member 2 — Aishi Dhali Moon
### Slides 5–8: Product modules, meals, accounting, and hostel operations

**Slide 5 — Main modules**

Our main modules cover meal planning, bazar and expenses, monthly accounting, settlements, hostel operations, inventory, and the bazar planner. Together, they support the everyday tasks of running a mess or hostel.

**Slide 6 — Meal planning**

Members can manage their meal schedule, with a 9 PM cutoff based on Bangladesh time. Managers get a live meal sheet, and updates are delivered through Socket.IO. Meal changes can also be traced through the audit log.

**Slide 7 — Monthly accounting**

The meal rate is calculated by dividing monthly bazar and shared expenses by the total meal count. For example, if the costs were 60,000 taka and there were 1,200 meals, the illustrative rate would be 50 taka per meal. This is only an example, not actual project data. Contributions and confirmed payments are included, while submitted payments still require manager review.

**Slide 8 — Hostel operations**

For hostels, managers can create rooms, assign seats, set rent, and generate monthly dues. Members can submit full or partial payments, and managers can review them. The rent ledger separates billed, confirmed, pending, and outstanding amounts.

**Handoff**

Afif will now discuss accountability, the deployed technology, and the current payment integration status.

## Member 3 — Afif Mahbub
### Slides 9–12: Accountability, dashboards, architecture, and payments

**Slide 9 — Trust and accountability**

Trust is supported through tenant boundaries, role-based access, receipts, audit trails, and notifications. Importantly, the PWA offline mode caches only a generic offline page and icon—not authenticated pages or API responses.

**Slide 10 — Dashboards and analytics**

Managers get an operational dashboard and six-month analytics for spending, meals, and outstanding balances. Members get a personal home screen for their meals, monthly balance, and notifications.

**Slide 11 — Technology and deployment**

The frontend uses Next.js and React. The backend uses Node.js and Express, with MySQL hosted on TiDB Cloud. Socket.IO supports real-time meal updates. The production frontend is deployed on Vercel, and the backend is deployed on Render.

**Slide 12 — Payment integration**

We have implemented a bKash sandbox checkout flow for monthly payments and hostel rent. The server verifies payment details, and the manager confirmation process remains in place. The integration is sandbox-only: merchant credentials and end-to-end tests are still pending, and live charges are not enabled. Nagad online checkout is deferred until its official integration details are available.

**Handoff**

Norin will cover reporting, the release status, and our next steps.

## Member 4 — Norin Ignesh Shaina
### Slides 13–16: Reporting, project status, roadmap, and conclusion

**Slide 13 — Reporting and PWA**

Monthly hisab reports can be printed or saved as PDF through the browser. The app also has a web manifest, an icon, a service worker, and a generic offline page as the foundation for an installable PWA.

**Slide 14 — Current status**

Our production deployment is complete on Vercel, Render, and TiDB Cloud. Steps 1 to 11 are complete. Step 12 remains in progress because the bKash sandbox credentials, callback configuration, migration verification, and checkout tests are still to be completed. Our backend test suite has 31 passing tests, and frontend lint and build checks pass.

**Slide 15 — Roadmap**

Our next step is to verify the database migration status, then configure the bKash sandbox credentials and HTTPS callback, and test both monthly and rent payments. Any live payment rollout would require separate approval and validation. Official Nagad integration and richer exports are future improvements.

**Slide 16 — Closing**

To conclude, Smart Mess & Hostel System brings meals, expenses, accounting, rent, and member communication into one platform. Our goal is to save time, make accounts more transparent, and make responsibilities clearer. Thank you for listening. We are happy to answer your questions.

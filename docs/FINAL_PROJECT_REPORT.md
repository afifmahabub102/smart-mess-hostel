# Smart Mess & Hostel System
## Final Project Report

Prepared: 09 December 2026

Production deployment: Frontend on Vercel | Backend on Render | Database on TiDB Cloud

Project status: Steps 1-11 are documented as complete. Step 12 remains in progress while credential-backed payment checks and release verification are pending.

### Project Team
- Riya Rani Dhar
- Ayshi Dhali Moon
- Afif Mahabub
- Nowrin Ibrahim Shaina

<!-- pagebreak -->

## 1. Executive Summary

Smart Mess & Hostel System is a web-based management platform for student messes and hostels. It brings meal planning, bazar and shared expenses, monthly accounting, rent management, notifications, and operational reporting into a role-based application. The project responds to a common operational problem: essential records are often spread across paper notebooks, messaging apps, and spreadsheets, making it difficult to confirm current balances or review how a decision was made.

The application connects daily member activity to manager workflows. Members can manage their meal schedules, review their own balances and notifications, and submit payment records. Managers can coordinate meals, record costs, review payments, manage hostel seats and rent, and view operational summaries. The platform also supports multiple mess workspaces with tenant-scoped data access.

The system has been deployed for production use, with the frontend hosted on Vercel, the backend hosted on Render, and the MySQL-compatible database hosted on TiDB Cloud. The recorded project validation includes 31 passing backend tests, backend syntax checks, frontend linting, and a successful frontend production build.

The project is not yet fully release-verified for online payment. A bKash Tokenized Checkout v2 sandbox flow has been implemented for monthly hisab and hostel rent, but provider credentials, public HTTPS callback checks, database migration verification, and credential-backed end-to-end tests remain outstanding. Live payment processing is not enabled. Nagad online checkout is deferred until official merchant integration details are available.

### Key Outcomes
- A unified workflow for meals, expenses, monthly accounts, rent, and member communication.
- Role-aware screens and manager/member dashboards for routine operations.
- Audit and review workflows for disputes, payments, and other important actions.
- Production deployment across Vercel, Render, and TiDB Cloud.
- A documented release path that clearly distinguishes implemented code from external verification still required.

<!-- pagebreak -->

## 2. Background, Problem, and Objectives

### 2.1 Background

Student messes and hostels depend on frequent coordination among residents and managers. Meal counts change daily, food costs are shared, members may make payments at different times, and hostel rent is tracked alongside room and seat assignments. When this information is kept in separate tools, people must manually compare records before they can understand the current position.

### 2.2 Problem Statement

Paper records and informal spreadsheets can become outdated, incomplete, or difficult to reconcile. Transaction references may be disconnected from the relevant month or rent balance. Members may not have a simple way to view their own records, while managers must spend time gathering information from several sources. These conditions can lead to calculation mistakes, unclear dues, repeated questions, and disagreements.

### 2.3 Project Objectives
- Centralize meal, expense, accounting, rent, and notification workflows in one application.
- Reduce repetitive manual calculations through automated meal-rate, balance, and due workflows.
- Make member and manager responsibilities clearer through role-specific access and screens.
- Preserve reviewable histories for disputes, payment decisions, membership changes, and other important operations.
- Support more than one mess workspace while keeping each workspace's data separated.
- Provide reporting and an installable-web-app foundation that is usable on common devices.

### 2.4 Project Scope

The delivered scope includes account roles, meal scheduling, bazar and expense records, monthly hisab, payment review, settlements, disputes, audit history, inventory, a bazar planner, member notifications, hostel rooms and seats, rent ledgers, dashboards, analytics, PDF printing, and PWA support.

Payment integrations have a deliberate boundary. Existing transaction-reference submissions remain available for manager review. bKash online checkout is implemented for sandbox testing only. Live charges and Nagad online checkout are not part of the verified release scope at this time.

<!-- pagebreak -->

## 3. Users, Permissions, and Main Workflows

### 3.1 User Groups
- **Super administrators** manage platform-level access and support the operation of multiple mess workspaces.
- **Managers** handle workspace operations such as meals, bazar and expenses, member requests, monthly accounting, payment review, and hostel administration.
- **Members** manage their own meal schedules, view personal balances and notifications, and submit payment information.
- **Hostel operations** are managed by authorized managers; hostel members receive a read-only rent ledger for their own workspace.

Access to tenant data and operations is enforced in the application rather than relying only on what is shown in the interface. A user's role determines which actions are available, and workspace membership is used to scope records.

### 3.2 Monthly Mess Workflow
1. Members update meal on/off selections before the 9 PM Bangladesh-time cutoff.
2. Managers monitor the current meal sheet, with updates delivered through the real-time event layer.
3. Bazar purchases and shared expenses are recorded, with receipt upload available for supporting evidence.
4. The system uses the recorded costs and meal counts to calculate monthly rates and member balances.
5. Members submit payment information. A manager reviews and confirms or rejects pending submissions.
6. Once the month is ready, managers can finalize the hisab and use the settlement workflow to coordinate remaining transfers.

### 3.3 Hostel Rent Workflow

Managers create rooms and seats, assign active members, set rent, and generate monthly dues. Members can submit full or partial rent payments with a method and transaction reference, and may attach a note or receipt. Managers review each submission. The rent ledger distinguishes billed amounts, confirmed payments, pending submissions, and outstanding balances.

### 3.4 Review and Accountability Workflow

Members can raise meal disputes and review their own dispute history. Managers can review workspace disputes and record decisions. Important events are audit logged, and relevant membership, rent, and payment actions can generate notifications. These workflows are intended to make decisions easier to trace and follow up.

<!-- pagebreak -->

## 4. Functional Capabilities: Meals and Accounting

### 4.1 Meal Planning

Members can update meal availability through their account, subject to the 9 PM cutoff in Bangladesh time. Managers have a live view of meal information, helping them plan food quantities with more current data. Socket.IO supports real-time delivery of meal updates between the frontend and backend.

The meal workflow is connected to monthly accounting: meal totals are used in the calculation of the monthly meal rate. The cutoff and update history help establish a predictable daily process, while role restrictions keep member actions separate from manager operations.

### 4.2 Bazar, Expenses, and Inventory

Managers and authorized users can maintain bazar and expense records used in the monthly accounts. Receipt uploads provide supporting documentation for purchases. The inventory module allows managers to maintain stock items, record signed adjustments with a reason, and monitor low-stock thresholds. Stock cannot be adjusted below zero, and inventory actions are audit logged.

The bazar planner uses recorded costs and meal information to produce a month-to-date forecast. It projects month-end totals and an estimated meal rate based on observed daily averages. The estimate is intended for planning and is labeled as an estimate rather than a final account result.

### 4.3 Monthly Hisab and Payment Records

Monthly hisab brings the period's meal counts, recorded costs, contribution credits, and payment records together. Managers can generate or refresh an open monthly hisab, review member balances, and finalize a past month after pending payments have been resolved. Finalized hisabs and their payments are locked from ordinary changes so that a completed period remains stable.

Members can submit payment records that remain pending until a manager confirms or marks them failed. Confirmed payments are incorporated into the account workflow. Refresh operations replay confirmed payments and apply validation safeguards when a recorded payment would exceed the payer's remaining due.

### 4.4 Settlement

For finalized accounts, the settlement module can generate deterministic transfers between members and managers can mark transfers as paid. Generation is idempotent when transfer rows already exist, reducing the risk of duplicate settlement instructions. Settlement actions are audit logged.

<!-- pagebreak -->

## 5. Functional Capabilities: Hostel, Trust, and Reporting

### 5.1 Hostel and Rent Management

The hostel module supports room and seat administration, active-member assignment, rent configuration, and monthly due generation. It also supports full or partial rent submissions. Managers review submissions, while members receive a read-only ledger showing their rent position. Payment references and receipts are limited to the submitting member and authorized hostel managers.

Membership removal and restoration are handled with rent history in mind. Removing a member frees an assigned seat while preserving rent records. Restoring a removed member starts a new joined-at period; the current schema does not retain a complete history of every membership period.

### 5.2 Disputes, Audit History, and Notifications

The dispute workflow lets members submit meal-related concerns and managers review, approve, or reject them with a reply. Workspace-scoped audit history supports review of important actions with entity filtering and pagination. Notifications provide an inbox for unread and read messages and are produced for selected membership, seat, and rent events.

Together, these features provide operational context: users can see relevant updates, managers can review requests, and important decisions have a traceable record.

### 5.3 Dashboards and Analytics
- **Manager dashboard:** summarizes operational activity and key current account information.
- **Six-month analytics:** presents historical trends for activity such as spending, meals, and outstanding balances.
- **Member home:** provides a personal view of meal activity, monthly balance, and notifications.
- **Profile:** displays role-aware account information in a read-only profile view.

These pages organize existing system information for faster review; they do not replace the underlying manager workflows or payment approval steps.

### 5.4 PDF Reports and PWA

Monthly hisab can be printed or saved as PDF through the browser's print dialog. The frontend includes a web manifest, app icon, service worker, and a generic offline page to support installation and basic offline navigation. The service worker intentionally does not cache authenticated pages or API responses.

<!-- pagebreak -->

## 6. Technical Architecture and Production Deployment

### 6.1 Application Components
- **Frontend:** Next.js and React, providing role-specific pages and the installable-web-app foundation.
- **Backend:** Node.js and Express, exposing application APIs and handling business rules.
- **Real-time updates:** Socket.IO supports live meal updates between members and manager views.
- **Database:** MySQL-compatible relational storage, with the production database hosted on TiDB Cloud.
- **Production hosting:** Vercel hosts the frontend, Render hosts the backend, and TiDB Cloud hosts the database.

The deployed components communicate over network APIs. The backend is responsible for validation, access control, and persistence; the frontend provides user workflows and displays the data allowed for the current role.

### 6.2 Deployment Configuration

The release guide documents Node.js 20 or newer and environment-based configuration. Frontend and backend environment templates are committed as examples; actual credentials belong in deployment secrets or ignored local environment files. Production endpoints should use HTTPS, and database SSL should be configured according to the deployment environment.

The project uses SQL migrations for schema changes. The gateway checkout feature requires migration `005_gateway_checkouts.sql`. Existing installations must check migration history and apply only migrations that are not already present. The release guide provides a separate migration order for a new database and warns against reapplying migrations already represented in the base schema.

### 6.3 Operational Considerations
- The bKash authorization-token cache is currently process-local. Sandbox use is documented for a single backend instance.
- Horizontal scaling would require a shared, rate-limit-aware token store before the checkout flow is considered ready for that deployment model.
- The production health and database checks should be run against the deployed services as part of release verification.
- Demo seed scripts must not be run against production data.

<!-- pagebreak -->

## 7. Data Protection, Payment Controls, and Known Boundaries

### 7.1 Access and Data Integrity

The application uses role checks and tenant-scoped operations so that users work within the correct mess workspace. Important operations such as payment review, disputes, membership changes, inventory changes, and rent actions are covered by audit or notification workflows where implemented. Finalized monthly accounts are protected from ordinary edits, and payment and rent ledgers distinguish pending submissions from confirmed amounts.

For sensitive data, deployment credentials are not stored in committed source files. The repository includes environment templates for configuration guidance, but live merchant credentials, database passwords, and signing secrets must be supplied through deployment secret management or ignored local environment files.

### 7.2 bKash Sandbox Verification

The bKash Tokenized Checkout v2 integration is a sandbox implementation for monthly hisab and hostel rent. A browser redirect or callback parameter alone does not confirm a payment. The backend verifies provider-side details, including the payment identifier, invoice, BDT currency, amount, intent, payer reference, and transaction identifier. A provider-verified payment remains subject to the existing manager review workflow.

The integration does not initiate live charges. If a manager rejects a provider-verified payment, the release guide requires the refund to be handled through the bKash merchant portal and the provider reference to be retained.

### 7.3 Integration and Data Model Limitations
- bKash merchant sandbox credentials and end-to-end callback reachability have not yet been confirmed.
- Migration 005 must be checked against the deployed database and applied only if it is missing.
- Nagad online checkout is deferred until official merchant integration documentation is available; transaction-reference submissions remain supported.
- Membership history is not fully periodized in the current schema, limiting reconstruction of default meal counts for a removed member's past period.
- A process-local token cache is not suitable for horizontally scaled checkout traffic without a shared token strategy.

<!-- pagebreak -->

## 8. Testing, Current Status, and Release Readiness

### 8.1 Recorded Validation

The latest recorded development validation for the delivered changes included:
- **Backend:** 31 automated tests passed.
- **Backend syntax:** syntax checks passed for the relevant JavaScript files.
- **Frontend lint:** ESLint completed successfully.
- **Frontend build:** the production build completed successfully.
- **Presentation deliverable:** the English presentation was checked for slide count and valid package XML.

These checks provide evidence that the local implementation builds and that the tested backend behaviors pass. They do not replace validation against live deployment configuration or provider systems.

### 8.2 Implementation Status
- **Steps 1-11:** documented as implemented and complete in the project progress notes.
- **Step 12 - monthly PDF and PWA foundation:** implemented.
- **Step 12 - manager/member dashboard pages:** implemented and included in frontend validation.
- **Step 12 - bKash sandbox checkout code:** implemented for monthly hisab and hostel rent.
- **Step 12 - Nagad online checkout:** deferred.
- **Step 12 - release readiness:** still in progress pending migration and deployment verification plus credential-backed sandbox smoke tests.

### 8.3 Release Decision

The production frontend, backend, and database are deployed according to the project team's environment information. However, the available evidence does not establish that the bKash sandbox flow has completed end-to-end against provider credentials or the deployed HTTPS callback. The project should therefore be described as deployed with payment sandbox validation pending, not as having fully verified online payments.

<!-- pagebreak -->

## 9. Recommended Roadmap and Conclusion

### 9.1 Immediate Release Checklist
1. Inspect the deployed database migration history and confirm whether migration 005 is present.
2. If migration 005 is absent, apply it using the documented order and verify the resulting checkout tables.
3. Obtain authorized bKash sandbox merchant credentials and store them only in backend deployment secrets.
4. Configure the public HTTPS backend callback URL and confirm that the provider can reach it.
5. Run sandbox checkout scenarios for both monthly hisab and hostel rent.
6. Verify successful provider-side payment details, failed or cancelled flows, manager review, and the final ledger state.
7. Check deployed health and database endpoints, review logs, and document the test evidence before deciding on release readiness.

### 9.2 Future Improvements
- Complete the bKash sandbox validation and decide on production payment enablement only after a separate security and operational review.
- Add official Nagad checkout if and when merchant integration details are approved and available.
- Introduce a shared, rate-limit-aware token store if the backend is scaled to multiple instances.
- Consider fuller membership-period history to improve historical meal and account reconstruction.
- Continue improving exports and reporting based on manager and member feedback.

### 9.3 Conclusion

Smart Mess & Hostel System provides a connected digital workflow for meals, bazar and expenses, monthly accounts, hostel rent, settlement, notifications, and operational reporting. It combines member-facing self-service with manager review and workspace-scoped records. The production deployment establishes a real operating environment, while recorded tests and frontend build checks provide implementation evidence.

The remaining work is specific and measurable: verify the deployed migration state, configure authorized sandbox credentials and a reachable HTTPS callback, and complete payment smoke tests for both supported checkout categories. Until that work is complete, the accurate project status is that Step 12 is in progress and live payment readiness has not been established.

### Project Team
- Riya Rani Dhar
- Ayshi Dhali Moon
- Afif Mahabub
- Nowrin Ibrahim Shaina

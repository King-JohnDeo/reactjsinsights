## 17. Database design

Use the existing database if it is appropriate. Otherwise, propose MongoDB with Mongoose before introducing it.

Design entities for:

- Users.
- Organizations.
- Properties.
- Floors.
- Rooms.
- Beds.
- Guests.
- Occupancy records.
- Rental agreements.
- Rent invoices.
- Payments.
- Deposit transactions.
- Checkout settlements.
- Reminders.
- Expenses.
- Subscription plans.
- Subscriptions.
- Support tickets.
- AI conversations.
- AI usage.
- Audit logs.

Include appropriate indexes, tenant ownership, timestamps, validation and uniqueness constraints.

Use transactions or equivalent consistency guarantees for financial operations and bed allocation.


## Implemented storage

Production stores users, sessions, requests, images and records in pg360 on MongoDB Atlas. server/mongo.ts shares a Mongoose connection promise across concurrent requests within one runtime. Maximum pool size is five per server per runtime. server/atlas.ts uses the connection's MongoDB driver for indexes, sessions and transactions. SQLite remains an isolated local demo and unit test store. Each user currently represents one organization. Each record has an opaque ID, organization, kind, timestamp and JSON payload. Property, Bed, Guest, Move, Invoice, Payment, Deposit, Settlement, Refund, Reminder, Schedule, Expense, Plan, Sale, Subscription, Ticket, Chat, Usage, Invitation and Audit are record kinds. Floor and room labels live on beds. The guest stores the agreement and current allocation. Move records preserve transfer history. Unique expression indexes guard bed labels, current allocation, invoice dates and nonempty payment references per organization. See server/db.ts for DDL.

Atlas commands read one organization in a snapshot transaction, record changes in a Workspace and write only the changed documents. An update to the active account revision detects competing commands. The MongoDB driver can retry transient conflicts. External network calls stay outside retried transactions. Role-limited administrative operations can view business metadata and aggregate usage. MongoDB unique indexes enforce request IDs, bed allocations, billing periods, reminder dates and payment references. Sessions expire through both runtime checks and a TTL index. Local demo writes use BEGIN IMMEDIATE. Monetary fields use integer paise. The first period begins on joining and ends just before the next anchor. Rent is due at the start of each period. The February clamp never becomes a new anchor. Billing projects through the later of month-end and seven days ahead. Transfers preserve dates. Checkout uses full billed periods with no automatic proration. Deductions are applied before rent offsets. Payments use compensating entries. Deposit offsets settle rent but do not increase cash collected.

## Backup and recovery

Configure Atlas backups and recovery objectives before onboarding customers. Verify the cluster tier supports the chosen backup policy. Test a restore to a separate cluster with the scheduler and external services disabled. Verify indexes and counts, expire restored sessions, reconcile payments and queued messages, then switch the server-side connection setting. No existing SQLite business data is automatically migrated.

## Invoice links and manual UPI

SQLite and Atlas use the tenant records collection. Existing invoices gain an optional independent random 256-bit linkKey on first use. No backfill is needed. Both databases have a unique index on populated link keys, a unique event reference per organization and a partial unique index allowing one Pending or Processing request per organization and invoice. SQLite creates these on open. Run the existing npm run db:init against the intended Atlas database before rollout. Do not apply TTL indexes to financial history.

- PaymentRequest stores the invoice, guest, property, integer paise, server-selected merchant, expiry in epoch milliseconds, status and separate bearer linkKey. A replacement references its predecessor. Processing records the attempt and startingBalance.
- GatewayEvent records the verified reference, amount, merchant, attempt's request ID and result. Replays of the same outcome never post another Payment. Payment.requestId and merchant link the existing receipt and ledger to the request.
- Reconciliation records the entire unapplied capture, original reference, outstanding balance and Open or Resolved state. The resolution reference and audit entry preserve the reason without modifying rent. Audit records also track request transitions.
- SQLite uses BEGIN IMMEDIATE for mutations. Atlas owner commands run in snapshot transactions with the existing organization revision lock. Permanent invoice reads on Atlas use a single snapshot. Simulated charges are restricted to local SQLite.
- Link keys are bearer credentials stored with private records for owner resends. Restrict database access and backups. Never log request bodies or post these links to public channels.

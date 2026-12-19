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

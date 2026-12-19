## 1. Existing project instructions

- Inspect the entire existing project structure before making changes.
- Next.js and Node.js are already configured.
- Reuse the existing setup, dependencies and configurations wherever possible.
- Do not create another Next.js project.
- Do not unnecessarily upgrade or downgrade existing dependencies.
- Preserve existing working functionality.
- Identify missing dependencies and explain why they are needed.
- Use TypeScript and modular architecture.
- Implement actual functionality, not just static UI screens.

## 2. Product objective

Build a mobile-first, multi-tenant SaaS application that allows PG owners to manage their entire accommodation business without maintaining notebooks or Excel sheets.

The application must be extremely comfortable for nontechnical PG owners to use.

Support desktop browsers, mobile browsers and installable Progressive Web App functionality.

## 3. User roles

### SUPER_ADMIN

The platform owner must be able to:

- Register PG owners and businesses.
- Send account invitations.
- Manage PG subscriptions.
- Activate, suspend and reactivate accounts.
- Track registered and active PG businesses.
- Monitor subscription revenue.
- Manage subscription plans, trials and renewals.
- View aggregate platform usage.
- Monitor AI and notification usage.
- Manage customer support.
- View administrative audit logs.

### PG_OWNER

Each PG owner must be able to:

- Manage one or multiple PG properties.
- Configure floors, rooms and beds.
- Register and manage guests.
- Collect rent and advance deposits.
- Track unpaid and overdue payments.
- Configure automatic reminders.
- Transfer guests between rooms.
- Manage checkout and refunds.
- Record expenses.
- View financial reports.
- Access an AI chatbot.

Enforce strict tenant isolation. One PG owner must never access another owner's business records.

Next App Router hosts the UI and Node API. The production API and worker use the same MongoDB Atlas database through Mongoose. Local demos use SQLite.

## Implementation map

The client submits a command with a stable request ID. app/api/v1 checks origin, payload, rate and cookie, then calls server/service.ts. Production uses MongoDB transactions and unique indexes in server/atlas.ts. server/db.ts provides shared record operations and the SQLite demo adapter. server/dates.ts provides shared calendar arithmetic. server/billing.ts handles invoices and payment posting. server/jobs.ts and server/worker.mts implement durable reminder records and a periodic scanner. Reprocessing the same date uses database uniqueness for invoices and transactional checks for reminders. server/providers.ts contains disabled-by-default gateway adapters. server/assistant.ts restricts tools and meters usage. Each financial correction adds a compensating entry. Stored payment dates remain separate from insertion timestamps.

The protected POST /api/v1/jobs endpoint and the standalone worker use server/scheduled.ts. The current implementation reads a tenant snapshot per command and scans tenants sequentially per job. Profile large workloads and bound scheduled batches before scaling.

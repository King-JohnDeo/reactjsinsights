# PG360 — Complete SaaS Application Implementation

Act as a senior full-stack developer, software architect and UI/UX designer.

Implement a production-oriented PG (Paying Guest) management SaaS application called PG360 inside my existing Next.js and Node.js workspace.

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

## 4. UI/UX design

Create a premium, modern, clean and mobile-first interface.

Use the following design system:

- Primary colour: #08664F
- Background: #F4F7F6
- Success: #16A34A
- Warning: #D97706
- Overdue: #DC5252
- White cards with subtle borders and shadows.
- Inter or Noto Sans typography.
- Lucide icons.
- Large touch-friendly buttons.
- Accessible contrast and readable text.
- Responsive desktop sidebar.
- Mobile bottom navigation.
- Skeleton loaders.
- Helpful empty states.
- Toast notifications.
- Confirmation dialogs for important actions.
- Consistent form validation.
- Minimal mandatory input fields.

Mobile navigation:

Home | Rooms | Guests | Payments | More

Provide an AI assistant button accessible from every authenticated page.

Avoid excessive animations, complicated menus and unnecessary dashboard clutter.

## 5. Authentication

Implement secure authentication and authorization.

Required pages:

- Login
- Mobile OTP verification
- Account invitation
- Property onboarding
- Session expiration
- Unauthorized access

Use secure server-side sessions or appropriately secured HTTP-only cookies.

Do not expose credentials or authentication secrets.

Enforce role-based authorization in the backend.

If an actual OTP provider is not configured, provide a clearly identified development-only authentication mechanism that cannot be enabled accidentally in production.

## 6. PG Owner dashboard

Create a dashboard containing:

- Total guests
- Total rooms
- Total beds
- Occupied beds
- Available beds
- Occupancy percentage
- Monthly expected rent
- Rent collected
- Outstanding rent
- Paid guests
- Unpaid guests
- Partially paid guests
- Overdue guests
- Payments due today
- Upcoming payments
- Advance deposits collected
- Pending advance deposits
- Pending refunds

Provide quick actions:

- Add guest
- Collect rent
- View rooms
- Send reminder
- Record expense

Include rent collection charts and a section showing items requiring immediate attention.

All dashboard metrics must be calculated from actual authorized backend records.

## 7. Interactive room view

Make Rooms a primary navigation item.

Create a visual, interactive 2D floor-wise room layout.

Support:

- Multiple properties.
- Custom floor names.
- Custom room numbers.
- Single, double, triple, four and custom sharing capacities.
- Individual bed numbers.
- AC and non-AC rooms.
- Attached bathroom configuration.
- Room photographs.
- Default rent per room or bed.

Display individual beds with clear status colours and labels:

- Green: Available.
- Red: Occupied.
- Yellow: Reserved.
- Blue: Notice period.
- Grey: Maintenance.

Provide two viewing modes:

1. Occupancy view.
2. Rent payment status view.

Clicking an available bed should open a guest registration form with the room and bed already selected.

Clicking an occupied bed should display:

- Guest name.
- Mobile number.
- Joining date.
- Monthly rent.
- Next due date.
- Payment status.
- Advance received.
- Outstanding balance.

Provide actions to collect rent, view guest profile, transfer guest, record notice and initiate checkout.

Prevent double allocation of beds at the database and backend levels.

## 8. Guest management

Implement guest list, search, filters, profile, registration, editing and checkout.

Guest registration should use three simple steps:

Step 1 — Personal details:

- Full name.
- Mobile number.
- Joining date.
- Optional email.
- Optional emergency contact.
- Optional identity documents.

Step 2 — Room allocation:

- Property.
- Floor.
- Room.
- Available bed.

Step 3 — Financial details:

- Monthly rent.
- Required advance deposit.
- Advance received.
- First rent payment.
- Payment method.

Automatically calculate pending advance and pending rent.

Provide guest payment history, room transfer history and reminder history.

Do not permanently delete historical financial records when a guest leaves.

Support Excel or CSV import with validation and duplicate detection.

## 9. Monthly rent billing

This is a critical business requirement.

Every guest's recurring monthly rent due date must be based on their joining date.

Example:

A guest joins on 19 December 2026.

Future due dates:

- 19 January 2027.
- 19 February 2027.
- 19 March 2027.

For guests joining on the 29th, 30th or 31st, use the last valid day of shorter months while preserving the original billing anchor.

Example:

- 31 January.
- 28 February in a non-leap year.
- 31 March.
- 30 April.

Implement:

- Automatic recurring rent invoice generation.
- Unique invoice per guest and billing period.
- Paid, unpaid, partially paid and overdue statuses.
- Upcoming and due-today indicators.
- Outstanding balance calculation.
- Historical invoices.
- Payment adjustments with audit logs.
- Idempotent background processing.
- Asia/Kolkata business timezone.

Clearly define the first rental period and first payment due date.

Room transfers must not reset the original billing cycle unless explicitly authorized.

## 10. Payment management

Support:

- Cash.
- UPI.
- Bank transfer.
- Online payment gateway integration when configured.
- Full payments.
- Partial payments.
- Payment reference numbers.
- Payment dates.
- Downloadable receipts.
- Payment history.
- Authorized corrections and reversals.

Prevent duplicate payment records.

Do not mark online payments as successful without verified provider confirmation.

Store monetary values as integer paise to avoid floating-point calculation errors.

## 11. Advance deposit management

Track security deposits separately from rent income.

Required information:

- Advance amount required.
- Advance amount received.
- Pending advance.
- Deposit payment history.
- Deposit amount held.
- Refund amount.
- Authorized deductions.
- Refund status.

Support multiple deposit instalments.

Create an advance dashboard showing total expected, collected, pending and refundable deposits.

Refundable security deposits must not be counted as rental revenue.

## 12. Automated reminders

Support three configurable reminders per rent invoice.

Default schedule:

- Reminder 1: Three days before the due date.
- Reminder 2: On the due date.
- Reminder 3: Three days after the due date.

Requirements:

- WhatsApp and SMS provider adapters.
- Configurable reminder timing.
- Default sending time of 9 AM IST.
- Local-language templates.
- Manual reminder option with confirmation.
- Reminder history.
- Delivery status.
- Retry handling.
- Duplicate prevention.
- Recipient consent handling.

Stop reminders immediately when the outstanding invoice is fully paid.

For partial payments, remind only about the remaining amount.

Respect the configured reminder limit.

Use reliable background jobs with Redis and BullMQ or an equivalent architecture compatible with the existing project.

Reminders must work even when the owner closes the application.

Do not send real messages until the provider is configured and explicitly enabled.

## 13. Checkout and final settlement

Implement guest checkout with:

- Notice date.
- Expected vacating date.
- Actual checkout date.
- Outstanding rent.
- Security deposit held.
- Agreed damage deductions.
- Other authorized deductions.
- Final refund calculation.
- Remaining amount payable by guest.
- Settlement history.
- Refund receipt.

After confirmed checkout:

- Stop future rent billing.
- Stop inappropriate future reminders.
- Release the allocated bed.
- Preserve historical guest and payment records.
- Track any outstanding settlement obligations.

## 14. Expenses and reports

Allow owners to record:

- Food and groceries.
- Electricity.
- Water.
- Staff salaries.
- Building rent.
- Internet.
- Maintenance.
- Other expenses.

Provide daily, monthly and yearly reports.

Include:

- Rent collections.
- Outstanding rent.
- Operating expenses.
- Net operating cash flow.
- Occupancy reports.
- Advance deposit liabilities.
- Refund reports.
- Guest payment reports.

Support CSV, Excel and printable report exports where appropriate.

## 15. AI chatbot

Implement an integrated assistant called PG360 Assistant.

The chatbot must be accessible from every authenticated page.

Provide:

- Floating assistant button.
- Chat interface.
- Conversation history.
- Suggested questions.
- Loading states.
- Error handling.
- Local-language text support.
- Future voice-input support.
- Human support escalation.

The assistant should answer questions such as:

- Who has not paid rent this month?
- Which guests have overdue payments?
- How many beds are available?
- Show available rooms on the second floor.
- How much rent did I collect this month?
- How much advance is pending?
- Who is leaving this week?
- How much should I refund a guest?
- How do I add a guest?
- Show my monthly report.
- Prepare reminders for overdue guests.

Use OpenAI API integration with secure server-side function calling.

Create authorized backend tools such as:

- getOverdueGuests
- getUnpaidGuests
- getAvailableRooms
- getMonthlyRentCollection
- getPendingDeposits
- getGuestPaymentHistory
- calculateCheckoutRefund
- getUpcomingCheckouts
- prepareRentReminders
- getMonthlyReport
- getSubscriptionDetails

Do not provide unrestricted database access to the AI.

Derive tenant identity from the authenticated session, never from AI-generated arguments.

Require explicit user confirmation before executing write operations, sending reminders, modifying financial records or changing room allocations.

Perform financial calculations using deterministic backend services.

Do not fabricate financial information.

Provide a development mock adapter when an OpenAI API key is unavailable.

Track AI usage and enforce configurable limits per subscription.

## 16. Super Admin pages

Implement:

- Admin dashboard.
- PG business list.
- Register PG business.
- PG business details.
- Subscription plans.
- Subscription management.
- Revenue dashboard.
- Renewal tracking.
- Usage analytics.
- Notification monitoring.
- AI usage monitoring.
- Customer support.
- Audit logs.
- Platform settings.
- Admin profile.
- Admin AI assistant.

The Super Admin should have platform-level aggregate information.

Do not expose unnecessary guest identity documents or private resident information.

Keep SaaS subscription billing separate from guest rental billing.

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

## 18. Backend architecture

Follow the existing Node.js backend structure where possible.

Use modular separation for:

- Routes.
- Controllers.
- Services.
- Models.
- Validation schemas.
- Middleware.
- Authorization.
- Background jobs.
- External provider adapters.
- Error handling.

Implement versioned REST APIs.

Provide consistent API response structures, pagination, filtering and validation.

Add health checks and structured logging.

## 19. Security

Implement:

- Tenant isolation.
- Role-based access control.
- Server-side validation.
- Secure authentication.
- Rate limiting.
- Secure CORS configuration.
- CSRF protection where applicable.
- Protection against injection attacks.
- Secure file uploads.
- Financial audit logs.
- Environment variable validation.
- Sensitive-data redaction.
- Backup and recovery documentation.

Never hardcode API keys, database credentials or provider secrets.

## 20. Required documentation

Create or update:

- AGENTS.md
- README.md
- docs/PRODUCT_REQUIREMENTS.md
- docs/UI_UX_DESIGN.md
- docs/ARCHITECTURE.md
- docs/DATABASE_DESIGN.md
- docs/API_DESIGN.md
- docs/AI_CHATBOT.md
- docs/DEVELOPMENT_ROADMAP.md
- docs/IMPLEMENTATION_STATUS.md

These files must preserve all requirements from this prompt for future Codex sessions.

## 21. Implementation order

Phase 1: Inspect existing project and establish architecture, design system and responsive layouts.

Phase 2: Authentication, authorization and tenant isolation.

Phase 3: Super Admin and PG business registration.

Phase 4: Properties, floors, rooms and interactive bed view.

Phase 5: Guest registration and management.

Phase 6: Rent invoices and payment management.

Phase 7: Advance deposits and checkout settlements.

Phase 8: Automated reminders.

Phase 9: Expenses and reports.

Phase 10: AI chatbot.

Phase 11: Subscriptions and external provider integrations.

Phase 12: PWA, accessibility, security, performance and testing.

## 22. Execution instructions

Start by inspecting the current workspace.

Create the documentation and implementation plan, then begin implementing the application in the existing project.

Proceed incrementally through the phases.

Do not stop after only creating a plan or documentation.

Run linting, type checking, tests and builds after each phase.

Fix implementation errors before continuing.

Maintain IMPLEMENTATION_STATUS.md with completed, pending and blocked functionality.

Use realistic development seed data.

Clearly distinguish real functionality from mocked integrations.

Do not deploy publicly, purchase services, send real messages or execute real payments without my approval.

If an essential credential or architectural decision is missing, explain the blocker and continue with independent tasks where possible.

Explain major implementation decisions because I also want to learn Node.js and full-stack development.

Begin inspecting and implementing the project now.
## Manual UPI rent requests

Owners can open UPI requests in Payments, on an occupied room card or in a guest profile. Choose an invoice and enter the full balance or a smaller amount. The amount includes paise. The local simulator accepts 1 hour, 24 hours, 48 hours and 7 days. A future live provider must confirm the expiry options and the owner's verified settlement account before checkout is enabled.

The permanent invoice link is read-only and tracks payments and reversals. Treat the link as private. Anyone holding it can see the business name, billing date and outstanding balance. Share the separate expiring request to collect a payment. Copy opens no external app. WhatsApp and SMS open a draft for manual review. The owner sends the message. Resending uses the same link and original expiry.

One active request is allowed per invoice. Regeneration replaces a pending link atomically. Failed, expired and cancelled requests can be regenerated up to the current balance. Processing blocks replacement while the outcome is unknown. Paid requests cannot collect again, including after reversal. A new request can collect a remaining balance.

The owner sees the request history and can download a receipt for posted payments. The guest can print the receipt from a completed request. Unapplied captures appear under Payments for review. Resolve one only after reconciling it and entering a reference. Recording a resolution never sends money.

The local simulation is for fictional data. It cannot charge a UPI account or settle funds. An external phone cannot reach a localhost link. Do not share demo links with actual residents.

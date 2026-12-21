# PG360 implementation status

The complete scope is preserved in PRODUCT_REQUIREMENTS.md. The existing Next app uses MongoDB Atlas for production operations and SQLite for its local demo. Deployment configuration and provider acceptance testing remain.

| Phase | Implemented | Pending or unverified |
| --- | --- | --- |
| 1 | Existing Next project, contact route, responsive owner and admin shells, Inter and Lucide | Broader accessibility and device review |
| 2 | Development OTP, provider contract, server sessions, suspension, role checks and tenant lookups | Production verification and independent security review. Expired sessions use the sign-in screen. |
| 3 | Register businesses, invitation records, activation controls, audit, aggregate analytics, ticket resolution | Dedicated invitation acceptance, detailed customer support conversations and editable platform preferences |
| 4 | Property picker, custom floors, room labels and capacity, amenities, bed states, room images and two modes | Room editing and independent per-bed overrides |
| 5 | Three-step allocation, search and filter, updates, private identity image on profile, moves, CSV import | Multiple documents and document retention automation |
| 6 | IST anchor billing, invoice history, receipts, partial payments, reversals, reference and request uniqueness | Reconciliation with real payment gateway. Corrections use reversal and repost. |
| 7 | Instalments, notice, same-day checkout, full-period settlement, deductions, refunds, arrears and history | Backdated departures, partial final settlement and proration policies |
| 8 | Persistent scanner, manual and timed reminders, template, consent, retries and preview mode | Provider testing and asynchronous delivery webhooks. A missed schedule day is not replayed. |
| 9 | Expenses, charts, period totals, transaction rows, CSV and print | Native XLSX and historical occupancy trends. Occupancy and deposit cards show current snapshots. |
| 10 | Mock and optional OpenAI tool selection, deterministic answers, quotas, support escalation, history | Live provider testing, conversational follow-ups, multilingual response generation, voice. Admin assistant currently reports active count. |
| 11 | Plans, recorded sales, trials, renewals, AI limits and optional gateway contracts | Automatic renewal charging, plan expiry enforcement, provider credentials and end-to-end contract validation |
| 12 | Manifest, icons, offline fallback, validation, tests, isolated files and recovery instructions | PWA install on physical devices, load testing, distributed limits, retention, restore drill and deployment review |

## Evidence

Lint, type checking, Node tests and production builds were run incrementally. The final suite has 12 tests. A local Chrome smoke test at mobile and desktop widths exercised OTP, room navigation, registration opening, the assistant, reports, logout and denial of another business's image. A development worker tick ran locally. The dashboard reads a full tenant snapshot, so validate performance before large imports or high concurrency. The Atlas connection, pool reuse, read access and health endpoint were verified. The pg360 collections and indexes were initialized. A live transaction tested session lookup, bed allocation, payments, deposits and checkout, then was aborted and checked for leftover data. No demo data or administrator was inserted permanently. No real payments, messages or deployment were initiated.

## Remaining deployment work

Configure Vercel server secrets, OTP verification, production administrator, backups, networking and a scheduler. The protected jobs endpoint is implemented but no external schedule has been registered. Production provider behavior and full authenticated Vercel traffic remain unverified.

## Dev production sign-in checks

The production origin is https://reactjsinsights.vercel.app. Set PG_ORIGIN to this exact origin in Vercel Production. An explicit PG_ORIGIN overrides the default. Previews require their own configured origin. Login and uploads compare the browser Origin against the same server-side value. No cross-origin sharing is required.

Set MONGODB_URI in Vercel Production and verify the deployment network can reach Atlas. The health handler returns a generic 503 and logs only an atlas_health_failed category on failure. Production OTP supports Twilio Verify or the custom gateway. See README.md for activation. No production demo login is available. Local npm run dev uses only demo accounts.

The local suite now has 19 tests. A production smoke test confirmed that the canonical origin reaches the 401 authentication boundary while unrelated and absent origins get 403. A local Chrome test verified development OTP, sign-out and private image isolation. Recheck the deployed health endpoint and signed-out login after redeployment.

## Twilio Verify

The opt-in Twilio adapter supports Indian mobile numbers, a secure browser challenge cookie, atomic resend limits and single-use verification. A local mobile browser test used mocked SMS responses. A rolled-back Atlas test exercised the cooldown, attempts, expiry and replay rejection. Live delivery, first admin registration and deployment remain pending.

## Manual UPI requests

Implemented owner controls, private invoice balance links, local multi-tenant mock checkout, payment request history, manual sharing, event verification, receipt generation and a reconciliation queue. The simulator selects one mock merchant per organization. It runs only in the existing non-Vercel demo environment. Production allows permanent invoice balance reads but rejects mock request creation, checkout and mock webhooks. Real merchant onboarding, settlement, live webhook verification and refunds remain disabled. No payment provider subscription is needed for local tests.

Run npm run check for the domain tests and production build. Run node tests/payment-browser.mjs from the project root with Chrome installed to exercise a temporary demo database, two concurrent checkout attempts, balance refresh, receipt and all three owner entry points. The browser test uses loopback port 3497.

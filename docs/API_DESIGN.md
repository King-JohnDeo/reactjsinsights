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


## Current endpoints

- GET /api/v1/health performs an uncached ping against pg360 via Mongoose. Returns 200 or a generic 503.
- POST /api/v1/jobs checks the bearer token against CRON_SECRET before running Atlas billing and reminder processing. Disabled in demo mode.
- POST /api/v1 uses JSON string fields and an exact Origin. The action field selects otp, verify, logout, read or a named command defined in server/service.ts. Authenticated commands require a UUID request field. Successful responses contain user, items, businesses, usage, day and provider flags. OTP responses contain pending or a development-only code. Failures return error with a non-2xx status. Session and organization come from a server-side lookup.
- GET and PUT /api/v1/images?id=... require an owned bed or guest. PUT accepts a raw JPEG or PNG up to 3 MB and 16 megapixels. Re-encoding strips metadata. Only one image per target is retained.

## Optional outbound contracts

The adapters POST JSON to separately configured HTTPS gateways with bearer authentication. The OTP gateway receives action otp or verify, mobile and optionally code. It must enforce expiry, attempt limits and single use. Verification must return verified true and the same mobile. SMS and WhatsApp receive idempotencyKey, mobile and message. Require durable gateway deduplication. Return accepted true and optionally delivered true. Three delivery attempts are allowed for eligible queued messages within the same IST day. Consent or balance changes cancel stale work. Payment verification sends action verify, reference, invoice and organization. A captured status, matching identifiers, currency INR, integer paise and payment date must all match. Verification never initiates a charge.
- GET /api/v1/records supports optional kind, property, page and limit filters. The maximum page size is 100. Results are tenant-scoped and newest first. The current dashboard uses the full business snapshot.

## Twilio Verify adapter

When explicitly enabled for production, the server normalizes Indian mobile numbers to ten digits for user lookup and +91 format for Twilio. The otp action reserves a send slot for active accounts. The browser gets a Secure, HttpOnly, SameSite=Strict challenge cookie. Atlas stores the challenge hash and provider verification SID, never the plaintext code. Each account can start at most one verification per minute and five per fixed UTC hour. Verification allows five attempts per challenge within five minutes. Only an approved check matching the service, phone and verification SID can consume a challenge. Successful consumption gates the normal server session. The UI must preserve the verification form on an invalid code. Provider documentation is at https://www.twilio.com/docs/verify/api/verification and https://www.twilio.com/docs/verify/api/verification-check.

## Manual UPI API

Owner commands use POST /api/v1 with the authenticated owner session, exact origin and fresh request UUID. All IDs resolve within the session organization.

| Action | Additional string fields |
| --- | --- |
| Invoice link | invoice |
| Request UPI | invoice, amount in rupees, hours (1, 24, 48 or 168) |
| Regenerate UPI | previous request id in id, invoice, amount, hours |
| Cancel UPI | id, invoice |
| Resolve excess | reconciliation id in id, reason with an external reference |

The response includes the tenant snapshot and mockRequests capability. Manual share and resend use the existing URL with a local message composer. They never invoke a sending provider.

The public page /pay uses a URL fragment containing a random link key. It submits JSON to POST /api/v1/pay with key and action read. The key stays out of HTTP paths. Responses are private and uncached. No tenant identifier, guest contact, destination or amount is accepted from the payer. Invoice links return the current balance. Only the local simulator supports begin followed by success or failure on a request key. Paid links display a receipt and reject another attempt. The browser checks the balance on focus and every ten seconds while visible. The owner refreshes on the same schedule while requests are active.

POST /api/v1/pay/webhook is a **local mock** receiver. It returns 404 outside demo mode or without PG_MOCK_WEBHOOK_SECRET of at least 32 characters. Set a random local test secret only for external fixture tests. Normal local checkout needs no credentials. The x-pg-signature header is lowercase hex HMAC-SHA256 over the raw JSON body. The mock payload contains org, merchant, request, invoice, attempt, reference, paise, currency INR, status captured or failed and time in epoch milliseconds. The handler checks the signature before parsing, enforces a five-minute clock window and validates the merchant, organization, invoice, attempt and transaction reference. Duplicate matching events are acknowledged. Late, excess or mismatched captures are held for reconciliation. The simulator generates signed events internally and uses the same verifier.

A production provider needs its own verified settlement account mapping, provider-specific event verification, expiry and cancellation support, settlement reporting and approved integration tests. Never point a live gateway at the mock endpoint. The existing Online reference verification adapter does not enable request checkout.

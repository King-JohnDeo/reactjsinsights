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

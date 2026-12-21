# PG360

PG management in the existing Next.js App Router project. The original contact form remains at /contact. The Node API, scheduled endpoint and worker share domain services.

## Local demo

Use Node 26 and run from reactjsinsights. Dependencies are installed in this workspace. For a clean checkout use `npm ci --legacy-peer-deps` because existing ESLint plugins declare older peer ranges.

```sh
npm run dev
```

Visit http://localhost:3000. Use 9000000001 for Sunrise Residency, 9000000002 for an empty business or 9000000000 for platform administration. Enter the temporary development code shown above the mobile field. Use fictional data only. For a different local origin set PG_ORIGIN to match exactly. The Webpack fallback is `npm run dev -- --webpack`.

Run the worker in another terminal from the same directory.

```sh
NODE_ENV=development PG_DEMO=1 npm run worker
```

Add `-- --once` to process one tick. Demo mode uses demo.sqlite for local records. Its health endpoint still checks Atlas. Demo data is never copied into Atlas. Never expose development servers publicly.

## MongoDB Atlas

Mongoose owns the server-side connection pool. The database name is fixed to `pg360`. The server reads MONGODB_URI from the environment. Next loads the application .env.local automatically. Development and local database scripts also support the workspace .env.local one level above this project. Only MONGODB_URI is read from that fallback. Production uses injected environment variables and never searches the parent folder. Keep the variable server-only.

- `npm run db:check` tests connection pooling, ping and a projected read without logging credentials.
- `npm run db:init` initializes indexes once for each new database. It is safe to repeat with matching index definitions.
- `npm run test:atlas` runs a synthetic workflow inside a transaction, explicitly aborts and verifies cleanup. Run against a test cluster when real customers are present.
- `GET /api/v1/health` is a live, uncached Atlas check. Expect 200 on success or 503 on failure.

On Vercel configure MONGODB_URI, PG_ORIGIN and the OTP gateway in the target environment. Use a dedicated cluster or credentials for previews and a distinct origin for each environment. Allow the deployment network in Atlas. Use a Node runtime supporting node:sqlite and TypeScript execution for CLI scripts. Run the index initializer before enabling requests. Keep database secrets out of the client and source control.

Use either a continuously running Node worker with NODE_ENV=production and injected settings, or a scheduler that sends an authenticated POST to /api/v1/jobs with the Authorization header set to Bearer followed by the CRON_SECRET value. Run once per minute for minute-level accuracy. Do not schedule both. A Git push does not configure a scheduler. Keep provider flags disabled until delivery is approved.

## Checks

- `npm run check` runs ESLint, TypeScript, Node tests and the Next production build with Turbopack. The existing Tailwind loader is scoped to *.tailwind.css so plain CSS avoids unnecessary worker sockets.
- `npm run browser` runs a separate Webpack development server on loopback port 3489, uses browser.sqlite and requires installed Chrome. It uses synthetic records and writes screenshots under /private/tmp on macOS.
- Both the default Turbopack build and the Webpack fallback have been checked.

## Twilio Verify production login

1. Create a Twilio Verify service for SMS with six-digit codes. Confirm India is enabled for the service and check any trial recipient restrictions. Use a server-side Twilio API key for the account that owns the service.
2. Configure Vercel Production with PG_OTP_PROVIDER=twilio, TWILIO_VERIFY_SERVICE_SID (VA prefix), TWILIO_API_KEY_SID (SK prefix) and TWILIO_API_KEY_SECRET. Leave PG_OTP_ENABLED unset until ready to authorize real SMS charges. Twilio mode does not use PG_OTP_URL or PG_OTP_TOKEN.
3. For initial setup only, put PG_ADMIN_MOBILE in the private workspace .env.local alongside MONGODB_URI. Use the designated administrator's ten-digit Indian number without +91. From reactjsinsights run `npm run admin:init` once. This inserts the administrator directly into the specified Atlas database. Confirm the number and target database before running it. Remove PG_ADMIN_MOBILE afterward. No SMS is sent by setup.
4. Keep PG_ORIGIN=https://reactjsinsights.vercel.app and MONGODB_URI in Vercel Production. When authorized, set PG_OTP_ENABLED=yes and deploy the new code. Keep real Twilio credentials out of previews. Sign in with the registered phone. The first live test can incur SMS charges.
5. Disable the integration by removing PG_OTP_ENABLED and redeploying. Local `npm run dev` remains isolated from real SMS. No provider credentials are needed for the local tests.

## Operator configuration

See docs/IMPLEMENTATION_STATUS.md for release gaps. Production requires HTTPS, PG_ORIGIN with no trailing slash and a verification service. To create the first platform administrator, inject MONGODB_URI and PG_ADMIN_MOBILE into a trusted shell and run `NODE_ENV=production node server/bootstrap.mts` once. The script initializes indexes and inserts a single platform account. No production administrator is created by a build or connection check.

The custom gateway option uses PG_ plus OTP, SMS, WHATSAPP or PAYMENTS and the suffixes _URL, _TOKEN and _ENABLED. Each requires an HTTPS endpoint, a bearer token, the exact value yes for the enable flag and production mode. Use secrets management for both processes. The worker requires NODE_ENV=production. The JSON contracts are documented in docs/API_DESIGN.md. These are gateway contracts and require a compatible provider or translation service. No credentials belong in source or public Next environment variables.

## Dependencies

Lucide supplies interface icons. Fontsource serves Inter locally. Zod checks API payloads. csv-parse handles quoted guest data. Sharp was already present through Next and is now declared directly to re-encode private images. Node 26 typings expose node:sqlite. Prettier formats the source. Playwright Core drives installed Chrome without a bundled browser download. Next, React and Tailwind versions are unchanged.

## Import

Under Guests choose Import CSV and select up to 100 guests for the selected property. The header must match exactly. Use existing floor, room and bed labels, ISO dates and rupee amounts. Any invalid row aborts the entire batch.

```csv
name,mobile,date,floor,room,bed,rent,advance
Sample Guest,9000000099,2026-12-19,Second floor,301,A,8500,10000
```

The complete original specification is in docs/PRODUCT_REQUIREMENTS.md. The other documents separate design goals from implementation details.

### Manual UPI requests

Run `npm run dev`, open the demo owner dashboard and select **Payments → Request UPI** on an unpaid invoice. Create a request and select **Open** to simulate payment in a new tab. The permanent invoice link is separate and read-only. No paid service or gateway credentials are required. See [the API contract](docs/API_DESIGN.md#manual-upi-api) and [database rollout notes](docs/DATABASE_DESIGN.md#invoice-links-and-manual-upi).

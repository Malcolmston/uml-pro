# UML Pro

Draw class diagrams, import code, and generate code in 12 languages: Java, Kotlin, TypeScript, JavaScript, Python, C#, C++, Go, Rust, Swift, PHP and Ruby.

## Run it

Put your Font Awesome package token in `.env` as `AUTH_TOKEN=...`, then:

```bash
bun install
UML_HOST=127.0.0.1 bun dev          # http://localhost:3000, with /dashboard, /editor, /signin and /signup
bun test
bun run build    # the pages, in dist/
```

## The AI assistant

The AI button in the editor uses [Vercel AI Gateway](https://vercel.com/docs/ai-gateway). On Vercel it signs in by itself. To use it on your own computer, make a key in the Vercel dashboard under AI Gateway and put it in `.env` as `AI_GATEWAY_API_KEY=...`. Paid plans prefer the latest available Claude Sonnet. Free uses economy models. The server checks the selected model against the current plan.

The assistant requires a verified account and available AI credits. Keep a project budget in AI Gateway as an additional safeguard.

`bun run build:vercel` puts everything Vercel needs, with the functions, in `.vercel/output`.

## Accounts

People sign up with a name, age, username and password, using [Better Auth](https://better-auth.com) and Postgres. Put these in `.env`, or in the Vercel project:

- `DATABASE_URL`: the Postgres database. Run `bun run migrate` once, and again after changing `src/accounts/auth.ts`
- `BETTER_AUTH_SECRET`: a long random text, from `openssl rand -base64 32`
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: optional, they turn on the Google button. The OAuth client needs the redirect address `/api/auth/callback/google` for each site, such as `https://www.umlpro.app/api/auth/callback/google`

There is no email for people who sign up with a username, so a forgotten password can't be reset.

### Google sign-in for development and preview

Keep the production OAuth client separate from development or preview. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure branding and audience, then create a **Web application** client. Add `http://localhost:3000` as the local origin and `http://localhost:3000/api/auth/callback/google` as its authorized redirect URI. For a Vercel preview, add its exact HTTPS origin and callback URI, not a wildcard. Download the client JSON to a private local folder and run:

```bash
python3 scripts/configure-google.py ~/Downloads/client_secret_....json
```

The script installs only the Google keys into ignored, owner-only `.env.local`, without printing either value. Never commit the download or environment file. For Vercel, configure the keys in the Preview environment only (or scope them to a specific branch), then redeploy that preview. Do not replace working production credentials. Google accounts still need a verified application session; no Drive or Gmail access is requested. The local server requires its own development database and auth secret before you can complete sign-in.

## Where things are

- `src/accounts`: sign-up and sign-in
- `src/index.html`, `src/dashboard.html`, `src/site`: the home page and the dashboard
- `src/editor.html`, `src/App.tsx`: the editor
- `src/assistant`: the AI assistant; its instructions and quick actions are in `prompts/`
- `src/components`: the toolbar, diagram, dialogs and code editor
- `src/lib`: the diagram model, layout, undo and saving
- `src/lib/languages`: one code generator per language
- `src/lib/importers`: one code reader per language, on top of tree-sitter

To add a language, add a generator and an importer, list them in the two `index.ts` files, and `bun test` checks that code survives a round trip.

### Private workspace routes

The dashboard, account, editor and AI assistant require a valid session at the server. Local development builds the protected pages before startup; rerun the build after changing dashboard or editor client code.

### Cloud storage and gallery

The dashboard and plan page show the account-wide total for active, owned documents. Usage includes the current diagram, offsets, name and description in bytes. Version backups, deleted projects and projects shared with you are excluded. A collaborator's edits use the owner's storage. The existing 500,000-byte request limit still applies to each write. The API checks growth, creation and restoration under a per-owner lock. An optional row in `uml_storage_override` sets an account-specific byte limit. Remove the row to restore the plan default.

| Monthly plan | Storage | Private projects |
| --- | --- | --- |
| Free | 100 MB | 5 |
| $20 | 1 GB | Unlimited |
| $100 | 100 GB | Unlimited |
| $200 | 1 TB | Unlimited |
| $500 | 5 TB | Unlimited |
| $1,000 | Unlimited | Unlimited |

Storage uses decimal units and is independent of AI credits. An expired plan keeps all existing private projects private. When an account is over a limit, users can remove projects, reduce usage or upgrade. The private cap also counts unlisted links. The gallery at `/gallery` shows explicitly listed projects only. Listing shares the owner's username and the current project, including notes and future edits. Membership and history stay restricted. Making a listing private or deleting it also revokes the link. Undo restores a project as private if capacity allows.

### Account-scoped local projects

Unsynced drafts and older local projects use account-specific browser keys. Older unscoped projects are intentionally left intact but not automatically attached to an account, because the browser cannot establish their owner. They require an explicit recovery/import workflow. Browser storage is not encrypted or synced; this is application-level separation, not protection against someone with access to the browser profile or developer tools.

### AI credits and Stripe

Free accounts receive $1 of AI credits per UTC calendar month. Paid plans provide $20, $100, $200, $500 or $1,000 in monthly credits, with all supported, priced, tool-capable text models. Credits do not roll over; each provider step reserves credits using its prompt size and model output allowance before calling the gateway. Completed steps are reconciled using gateway cost metadata. Interrupted requests and missing cost metadata keep their reservation until manually reconciled; never blindly release these holds. Provider cost and Stripe processing fees are separate. Set a gateway project spend cap as an additional safeguard; estimates are not a guaranteed provider-side hard cap.

Run the migration against each isolated environment's PostgreSQL database before enabling AI or billing. Checkout requires a server-side verified account. Configure `APP_ORIGIN` (exact https://dev.umlpro.app for development, https://www.umlpro.app for production, or a local loopback origin for local development), `STRIPE_SECRET_KEY` (a dedicated restricted key is recommended), `PUBLIC_STRIPE_PUBLISHABLE_KEY` or the official Vercel integration's `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, and five distinct same-mode USD monthly recurring Price IDs: `STRIPE_PRICE_20`, `STRIPE_PRICE_100`, `STRIPE_PRICE_200`, `STRIPE_PRICE_500`, `STRIPE_PRICE_1000`. If both publishable key names are configured, they must match. Configure the matching-mode `STRIPE_PORTAL_CONFIGURATION` for a customer portal that permits cancellation at period end but not plan changes. Keep all private credentials in production-only secret storage, not source control.

Development is sandbox-only and requires `STRIPE_TEST_CHECKOUT_ENABLED=true`. Production requires `STRIPE_LIVE_BILLING_ENABLED=true`, the verified Stripe account ID in `STRIPE_ACCOUNT_ID`, `STRIPE_AUTOMATIC_TAX=true`, the correct product `STRIPE_TAX_CODE`, and live keys. Production checkout additionally requires `STRIPE_LIVE_CHECKOUT_ENABLED=true`, `STRIPE_LIVE_TAX_VERIFIED=true` and the portal configuration. Leave checkout disabled until all keys, direct signed webhooks, portal, inclusive monthly prices and applicable tax registrations and collection have been verified. Production prices are tax-inclusive. Never copy sandbox or CLI login credentials into production.

Checkout displays Stripe's embedded payment form in the account page (card methods only, no hosted-checkout redirects). Stripe receives card details directly. Billing grants credits only on signed `invoice.paid` webhooks to `/api/billing/webhook`, after retrieving the canonical invoice and subscription, validating the exact paid cycle and linked account, and recording each invoice/event once transactionally. The app never grants credits based on client-side checkout completion. Cancellation and failed renewals stop future paid-period grants, while an already paid period remains valid. Signed refund, dispute and early fraud warning events trigger a manual billing review hold; a failed payment sets a payment-attention flag.

Vercel deployment protection may block external preview webhook delivery. Keep it enabled: do not expose protection bypass tokens in webhook URLs. Use an isolated local test forwarding path until a durable isolated webhook ingress is configured. Production supports signed direct events but no automatic refunds, disputes resolution, plan upgrades/downgrades, or automatic overages. Operational reconciliation and review are required; no direct card handling.

The assistant streams text, continues long replies and combines multi-part builds for one review. Continuations use the same model and original snapshot. Every provider step is metered, including automatic continuations. The assistant sends recent chat text and the visible diagram. The editor excludes hidden elements before sending, and the server filters the snapshot again. Notes and generated source previews share an opt-in toggle. Saved chat history belongs to the signed-in user for the current project and counts toward their storage. Public projects and forks never include chats. Changing access starts a fresh conversation. Hiding from AI does not change project or gallery visibility. The model can ask questions or propose a batch of diagram operations. The editor validates and previews that batch before the user applies it as one undo step. The tools cannot execute code or access files.

## Sentry observability (opt-in)
The React page entrypoints and every Vercel API/protected-page function plus Bun routes use Sentry. A React error boundary offers a reload recovery; uncaught exceptions and rejected promises, server errors, route latency/status and page-load/browser performance are instrumented. Set the following environment keys for the intended environment (start with Preview; never paste the private token into a browser variable):
- `PUBLIC_SENTRY_DSN`: browser ingest DSN; public by design.
- `SENTRY_DSN`: server ingest DSN; can be the same project or a separate server project.
- `SENTRY_ENVIRONMENT`: `development`, `preview`, `production`, or `test`; defaults to Vercel's environment or Node mode.
- `SENTRY_RELEASE`: optional commit/version tag (Vercel's commit SHA is the fallback).
- `SENTRY_TRACES_SAMPLE_RATE`: number from 0 to 1 (defaults to 0.10; use 1 briefly for a controlled test).
- Optional build-only source-map uploads: set `SENTRY_UPLOAD_SOURCEMAPS=true`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`. The build injects debug IDs and uploads browser and Vercel function maps via Sentry CLI, then deploys browser assets without public source maps. If uploads are explicitly enabled, a failed upload fails the build rather than silently shipping a mismatched artifact. The token is not bundled. Build in a clean environment; use a scoped organization token with only required source-map/release permissions.
- For Bun hot reload the browser obtains its public configuration via GET `/api/observability/config`; static Vercel builds embed only the browser DSN, environment, release and sample rate.

Monitoring is disabled if its DSN is absent. In Sentry Logs, filter by `app.event` (for example `ui.press`, `assistant.apply` or `api.response`) and `user.id` to follow a signed-in account across the browser and server. The ID is a domain-separated hash of the internal account ID. Events can include role, numeric plan, normalized page, fixed control names, action, counts, timing and HTTP status. Unknown labels fall back to control type. Activity logs are independent of the trace sample rate. Background sync reads use sampled spans. Delivery is best effort, especially during navigation, offline use or blocking by browser extensions.

Session replay, console capture, automatic AI/SQL content capture and profiling are disabled. Logs exclude names, email, input values, HTTP bodies, headers, cookies, raw query strings, prompts, diagrams and payment details. Error groups retain stack locations and generic error types. Keep Sentry's project-side data scrubbers enabled too.

### Security policy reports

The Vercel build and Bun production server add a report-only CSP on app pages. The two browser reporting APIs point to `/api/security/csp`. The relay uses the public Sentry Cloud DSN to derive the security endpoint and tags reports with the configured environment and release. Keep `APP_ORIGIN` set to the browser-facing deployment origin. Set `SENTRY_CSP_REPORTING=false` and rebuild to disable reporting. With no supported DSN, the headers are omitted.

The relay sends route names, recognized directives and coarse destination categories. It drops query strings, fragments, referrers, samples and arbitrary external URLs. It accepts up to 32 KiB, deduplicates each batch and forwards at most five events per request and 60 per minute per instance. Inspect the HTML response headers, run `bun test src/observability/security.test.ts`, then check the CSP issue group in Sentry for actual reports. No policy is enforced by these headers.

### Verify before production
Configure DSNs on Preview, build and launch the intended branch, open a non-sensitive test page and check Sentry Performance/Explore for the normalized page and API route. In a temporary local-only test, a deliberate generic exception captured via the SDK can be used to verify that Issues receives an event. Restore the sample rate after testing and don't ship a deliberate error endpoint. Source maps can be verified in Sentry's Debug IDs/artifact bundles. Production deployment and alert policies (notification recipients and thresholds) are separate decisions.

### Stable development hostname

Bind `dev.umlpro.app` to the Vercel Preview environment for the `development` Git branch. Set `APP_ORIGIN=https://dev.umlpro.app` for that branch only and authorize `https://dev.umlpro.app/api/auth/callback/google` in the separate development OAuth client. Use a separate development database and auth secret; do not share production credentials or deploy to the production branch.

### Account settings and Apple sign-in

The authenticated `/account` page contains profile, security, AI plans, individual AI usage and project preferences. Passkeys use the exact stable hostname as the relying party and require discoverable credentials with authenticator verification. When a session is at least 24 hours old, sign in again from the Passkeys section before registering a new credential. Password accounts may enroll in app-generated TOTP verification and recovery codes; Apple and Google manage their own sign-in verification. Account database migrations add user preference fields and passkey and two-factor tables. The browser-only project retention preference supports manual review and explicit deletion, not an automatic purge. Manage sharing and gallery visibility in the workspace.

For Sign in with Apple on the web, register a Services ID in [Apple Developer](https://developer.apple.com/account/) associated with a primary App ID enabled for Sign in with Apple. For the development service register domain `dev.umlpro.app` and exact return URL `https://dev.umlpro.app/api/auth/callback/apple`. Configure `APPLE_CLIENT_ID` (Services ID) and `APPLE_CLIENT_SECRET` (signed ES256 JWT, not the private key) in the development branch's Preview environment. Keep the private signing key out of the repository and rotate the JWT before it expires (Apple allows at most six months). The sign-in button remains disabled unless both secrets are present and the app is served over HTTPS at its stable hostname. Apple doesn't accept localhost web return URLs. Production uses a separate Services ID, `app.umlpro.web`, grouped with `app.umlpro.production`. The production domain is `www.umlpro.app` with return URL `https://www.umlpro.app/api/auth/callback/apple`. Set both Apple variables as sensitive values in the Vercel production environment. Rotate the client secret before it expires and redeploy. Keep development changes scoped to Preview.

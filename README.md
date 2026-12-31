# UML Pro

Draw class diagrams, import code, and generate code in 12 languages: Java, Kotlin, TypeScript, JavaScript, Python, C#, C++, Go, Rust, Swift, PHP and Ruby.

## Run it

Put your Font Awesome package token in `.env` as `AUTH_TOKEN=...`, then:

```bash
bun install
bun dev          # http://localhost:3000, with /dashboard, /editor, /signin and /signup
bun test
bun run build    # the pages, in dist/
```

## The AI assistant

The AI button in the editor uses [Vercel AI Gateway](https://vercel.com/docs/ai-gateway). On Vercel it signs in by itself. To use it on your own computer, make a key in the Vercel dashboard under AI Gateway and put it in `.env` as `AI_GATEWAY_API_KEY=...`. `AI_GATEWAY_MODEL` picks another model.

The assistant doesn't ask people to sign in, so anyone who can open the site can use it. Set a budget for the project under AI Gateway before the site is public.

`bun run build:vercel` puts everything Vercel needs, with the functions, in `.vercel/output`.

## Accounts

People sign up with a name, age, username and password, using [Better Auth](https://better-auth.com) and Postgres. Accounts don't hold projects yet. Put these in `.env`, or in the Vercel project:

- `DATABASE_URL`: the Postgres database. Run `bun run migrate` once, and again after changing `src/accounts/auth.ts`
- `BETTER_AUTH_SECRET`: a long random text, from `openssl rand -base64 32`
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: optional, they turn on the Google button. The OAuth client needs the redirect address `/api/auth/callback/google` for each site, such as `https://www.umlpro.app/api/auth/callback/google`

There is no email for people who sign up with a username, so a forgotten password can't be reset.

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

Dashboard and non-demo editor pages require a valid session at the server, as does the AI assistant. The public demo does not use the AI assistant. Local development builds the protected pages before startup; rerun the build after changing dashboard or editor client code.

### Account-scoped local projects

New projects are stored under account-specific browser keys. Older unscoped projects are intentionally left intact but not automatically attached to an account, because the browser cannot establish their owner. They require an explicit recovery/import workflow. Browser storage is not encrypted or synced; this is application-level separation, not protection against someone with access to the browser profile or developer tools.

### AI credits and Stripe (test-only)

Free accounts receive $1 of AI credits per UTC calendar month. Paid plans provide $20, $100, $200, $500 or $1,000 in monthly credits, with all supported, priced, tool-capable text models. Credits do not roll over; requests reserve an estimated maximum before calling the gateway. Completed steps are reconciled using gateway cost metadata. Interrupted requests and missing cost metadata keep their reservation until manually reconciled; never blindly release these holds. Provider cost and payment processing fees are separate. Set a gateway project spend cap as an additional safeguard; estimates are not a guaranteed provider-side hard cap.

Run the migration against an isolated development/preview PostgreSQL database before enabling AI. Billing requires a server-side verified account. Configure `APP_ORIGIN` (exact origin without trailing slash), `STRIPE_SECRET_KEY` (test key), `STRIPE_WEBHOOK_SECRET`, and five test USD monthly recurring Price IDs: `STRIPE_PRICE_20`, `STRIPE_PRICE_100`, `STRIPE_PRICE_200`, `STRIPE_PRICE_500`, `STRIPE_PRICE_1000`. Configure signed `invoice.paid` webhooks to `/api/billing/webhook` and the Stripe test customer portal. Subscription cancellations and failed renewals stop future paid-period grants. This implementation intentionally declines live keys: test subscription cycles, refunds/disputes, cancellation and plan changes, and implement operational reconciliation before enabling real payments. No automatic overages or direct card handling.

Assistant prompts are defined in `src/assistant/prompts/instructions.md` and `read-tools.md`. They describe permissions; enforcement is in the server snapshot validator and fixed read-only tool implementations. Chat history remains on screen but only the latest question is sent, so earlier shared material isn't silently reintroduced. The AI cannot edit a diagram or execute code.

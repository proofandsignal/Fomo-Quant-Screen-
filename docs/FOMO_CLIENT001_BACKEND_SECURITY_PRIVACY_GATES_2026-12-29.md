# CLIENT-001 — FOMO Quant Screen protected client backend (NOT DEPLOYED)

**Project:** existing `proofandsignal/Fomo-Quant-Screen-` · stacked on Draft PR #32 / PR #31. This is a **code/DB migration and contract-test handoff**, not a live client portal.

## Architecture / trust boundaries
- **Supabase Auth:** managed identity and verified user session via `GET /auth/v1/user` for every API request. No local passwords and **no API-only fake role toggle**.
- **PostgreSQL / RLS:** Supabase-managed database migration `supabase/migrations/202612290001_fomo_client_backend.sql`. All exposed tables enforce RLS and `auth.uid()`; client watchlists are per-user. No untrusted user ID accepted from request bodies.
- **API gateway:** `backend/fomo-client-api.mjs`, built with Node.js built-ins, no payment or trade actions. It forwards the validated **user access token**, never `service_role`, to Supabase PostgREST (RLS). CSRF risk reduced by Bearer-only auth and strict allowlisted Origin; do not use cookie sessions without a separate CSRF design.
- **Admin:** no customer export or campaign send routes. Aggregate `fomo_admin_summary()` in PostgreSQL requires independently granted `fomo_admin_grants` AND verified Supabase JWT `aal2` MFA; counts only watchlists with separate active monitoring consent. No individual customer watchlist is available to admin yet.
- **Marketing:** three independent purposes: `product_updates`, `marketing_email`, `watchlist_monitoring`. All defaults OFF. Product/marketing selections record `pending_confirmation`, never active; withdrawal is immediate. An append-only event table records history. **No double opt-in confirmation flow or outbound mail exists yet.**
- **Assets:** initial research watchlist uses canonical Ethereum/Base ERC-20 contract identifiers only (contract address, chain), not FOMO official trading eligibility. At most 20 per customer enforced atomically by the database. Do not equate monitored instruments with verified FOMO tradability.

## Endpoints (all inactive while FOMO_CLIENT_DATA_ENABLED=false)
| Method | Path | Authorization | Result |
|---|---|---|---|
| GET | `/api/v1/health` | none | operational release-lock indicator only |
| GET | `/api/v1/me` | authenticated Supabase user | own user ID only |
| GET | `/api/v1/watchlist` | authenticated | own watchlist |
| POST | `/api/v1/watchlist` | authenticated | add address/chain via capped, serialized RPC |
| DELETE | `/api/v1/watchlist/:id` | authenticated | remove own item, never another client's |
| GET | `/api/v1/preferences` | authenticated | own consent statuses |
| PUT | `/api/v1/preferences/:purpose` | authenticated | explicit boolean + exact notice version |
| GET | `/api/v1/consent-events` | authenticated | own evidence journal |
| GET | `/api/v1/admin/summary` | MFA AAL2 + DB-granted admin | pseudonymous aggregate only |

There are no signup, newsletter sends, affiliate activation, mailing lists, personal-data export or real-client behavior monitoring endpoints in this PR.

## Running isolated tests (Node 22 or 24, no npm dependencies)
```bash
node --check backend/fomo-client-api.mjs
node --test tests/fomo-client-backend-contract.mjs
node --test tests/fomo-marketlab-premium-portals.mjs tests/quant-protected-preview.mjs
```
These are **contract, negative-auth and mocked-DB tests**. They do NOT prove actual PostgreSQL RLS, a real user login, Supabase Auth or hosted-origin security. Those require an **owner-approved** non-production Supabase project and independent G1/G3 reviewer executing real multi-user sessions and SQL privilege tests.

## Configuration — local QA ONLY, no credentials in GitHub/ChatGPT
```dotenv
# Configure only in a local secrets manager or protected environment. Not a real .env file.
FOMO_BACKEND_BIND=127.0.0.1
FOMO_CLIENT_DATA_ENABLED=false
FOMO_WEB_ORIGIN=https://<approved-private-qa-origin>
SUPABASE_PROJECT_URL=https://<approved-project-ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=<publishable-key-ONLY>
PORT=38781
```
Once data processing and infrastructure are approved, configure **real credential storage within the selected service**. Never share keys, session tokens or personal data in GitHub, screenshots, QA artifacts or this chat. The runner `backend/serve.mjs` refuses to listen on an external host. No API is deployed or accepting customers.

## Required independent approval before any activation
1. Owner chooses an existing approved Supabase account/project, region and spending limit (prefer EU-region for EEA users), and approves creation of a **non-production** database. Confirm data processing terms, retention, privacy notice, breach response and rights procedures.
2. Independent Security reviews DB migrations: service role and privilege ownership, `SECURITY DEFINER` search path and grants, cross-user RLS denial, SQL function permissions, concurrent watchlist limit, MFA authorization, spoofed Origin, expired/revoked Auth tokens, rate limits and credential handling.
3. Independent Legal/privacy review confirms controller identity, specific consent purposes, notices, non-marketing transactional communications, opt-in and withdrawal, email double opt-in, data export/erasure/retention obligations, EU ePrivacy rules and affiliate disclosures.
4. Integration QA with two genuinely separate non-production accounts + a separate MFA-protected admin. Confirm that one user cannot see another's watchlist/consent and admin cannot view unconsented watched assets. Record first-party raw logs with redacted identity.
5. Implement actual identity login/enrollment UX, account recovery, email verification, confirmed marketing opt-in with suppression list, data subject rights, secure admin audit and user-facing privacy controls; **do not enable real users until all are independently verified**.
6. Independent G1a for the exact commit → owner-authorized private HTTPS staging → hosted-origin G1b → physical Samsung QA → explicit owner go/no-go. No merge or public GitHub Pages change.

**Status:** `CODE-ONLY BACKEND FOUNDATION · MOCKED QA · NO SUPABASE PROJECT CONNECTED · NO DB MIGRATION APPLIED · NO CUSTOMER DATA · G1/G3 HOLD · NO DEPLOY · NO EMAIL CAMPAIGNS · REAL FUNDS LOCKED`.

Official basis: https://supabase.com/docs/guides/api, https://supabase.com/docs/guides/auth/jwts, https://supabase.com/docs/guides/database/postgres/row-level-security, https://www.edpb.europa.eu/sme/be-compliant/process-personal-data-lawfully_en

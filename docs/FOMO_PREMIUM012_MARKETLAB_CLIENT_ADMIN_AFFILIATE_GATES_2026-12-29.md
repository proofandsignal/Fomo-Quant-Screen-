# FOMO Quant Screen — PREMIUM-012: Market Lab, Affiliate Slot, Client/Admin Portals

**Prepared:** 2026-12-29 | **Branch:** `build/fomo-premium-marketlab-portals-20261229` | **Parent:** Draft PR #31 exact source `b2b5580031aa138dbe6117d47a05f4ea148e9670`.
**Release classification:** DEVELOPMENT / PRIVATE QA ONLY. No merge to main, GitHub Pages publish, new API rights, user enrollment, wallet, orders, financial advice or verified profit.

## Scope / change
- Preserve the existing FOMO Quant Screen Premium Home and original Radar, without creating a second application.
- Make the Market Lab visibly part of **FOMO Quant Screen · Created by Proof & Signal**, with prominent links to `premium-demo.html` and `index.html?mode=sim`.
- Retain the existing synthetic BTC/ETH/SOL SPOT reference calculator. Those BTC/ETH/SOL fixtures are **not verified FOMO tradable instruments**. All costs and NET results remain hypothetical and NON-PAPER-ELIGIBLE.
- Reserve a premium **FOMO affiliate/creator banner** position. At this stage there is **no outbound referral URL**, no third-party logo or copyrighted banner asset, and **no assertion of affiliation or commission**.
- Create two functional *interface previews*, `quant-client-demo.html` and `quant-admin-demo.html`, with synthetic fictional watchlists, opt-in states and simulated withdrawal. These are **not live client accounts** and the admin UI has no server-side role privileges.
- Protect both preview page paths and their CSS/JS within the existing preview server's Basic Auth allowlist; it is **not deployed** pending independent G1a. The static source is public in GitHub; **never use this mechanism for real admin or customer data**.

## Client preview (synthetic only)
- A client can add/remove fictional scenario identifiers from a session-only watchlist.
- **Two separate, initially OFF preferences:** product research updates, and promotional/affiliate marketing emails.
- The demo lets a user withdraw both preferences in one step and shows session-only audit examples. No email or password input. **No fetch, XHR, cookie, storage, send, API or enrollment**.
- The displayed action time is not a real legal consent proof or record.

## Admin preview (synthetic only)
- Displays three entirely fictional profiles, watchlists, opt-in/withdrawal states and example counts.
- **Send campaign** and **Export customer data** are disabled. The preview holds no real identities or email addresses.
- There is **no actual login, customer monitoring, GDPR register, marketing system or client analytics**. The UI explicitly states this. Do not market the preview as a working client platform.

## Real client/admin backend — acceptance gate before any user enrollment
A separate server-backed system is REQUIRED (for example managed Auth + PostgreSQL/RLS in a user-approved account). A purely static GitHub Pages deployment cannot provide secure role-based account management or a trusted consent ledger.

Minimum release-eligible contracts:

1. **Authentication / authorization:** email verification or trustworthy identity provider, strong sessions, password reset and revocation, per-user account isolation and **server-enforced admin RBAC** (not hidden buttons). Test horizontal and vertical access denial, rate limits, MFA for administrators, CSRF and audit logging.
2. **Data minimization:** collect only necessary user identifier, chosen watchlist, separated research-alert and marketing preferences, timestamp, consent text version, legitimate processing purpose, policy version, confirmation evidence and withdrawal state. No exchange keys, wallets, positions or card data. Minimize IP/user-agent retention; publish retention/deletion policy.
3. **Legal consent:** marketing default **unchecked** and separate from account/service use. Provide controller identity, purposes, contact and privacy notice before opt-in. EEA email direct marketing must comply with GDPR + ePrivacy/national rules. Verify email control; double opt-in recommended where appropriate. Service/transactional communications cannot silently convert to marketing. Consent must be as easy to revoke as to provide, and withdrawal must not remove service access.
4. **Delivery safeguards:** only message users with active, independently evidenced permission for that exact purpose; implement suppression list, unsubscribe token + link, campaign preview, sending quotas, bounce handling, replay protection, audit of operator, and race-safe withdrawal filtering at send time. No campaign send until owner/Legal/Security sign-off. Admin list/export must not expose another customer's data.
5. **Customer monitoring:** watchlist and behavioral observations are separate from marketing opt-in. Avoid profiling/behavioral tracking without a documented purpose, transparent notice and appropriate legal basis and preferences. Client can delete watchlist and request data access/erasure as applicable.
6. **Security:** encrypted transport and at-rest controls, secrets only on server, environment separation, backup/recovery, dependency/SAST QA, independent source review, CORS/CSP, no PII in frontend bundles, and incident-response plan.
7. **FOMO affiliate activation:** owner supplies the unique FOMO referral URL and verifies rights/program terms. Independently validate the exact hostname, partner eligibility, permitted creative assets and required ad disclosure. Display an obvious `Affiliate link` label; outbound links use `rel="sponsored noopener noreferrer"`. No unlicensed FOMO logos or claims of endorsement. Any commission rate requires current primary-source verification. The only active banner in this PR is a non-clickable placeholder.
8. **Operational deployment:** keep existing PR #31 unmerged, one restricted staging preview with auto-deploy OFF, synthetic mode and access control. After independent G1a pass, hosted G1b tests and real Samsung S24 Ultra QA, collect explicit owner approval before any wider release. GitHub Pages is not a platform for the production commercial SaaS/client backend.

## BUILD and QA
- `node --test tests/fomo-marketlab-premium-portals.mjs`: checks brand, links, partner placeholder, consent default/withdraw, no network/PII, admin locks, protected allowlist.
- `node --test tests/quant-protected-preview.mjs`: negative auth and resource tests.
- `node --test tests/quant-multivenue.mjs tests/quant-release-invariants.mjs`: preserve calculator and release invariants.
- `python tests/quant-browser-qa.py`: existing browser QA for exact checked SHA, plus manual Chrome visual smoke on Market Lab and two portal previews.
- Verify 390px mobile layout, keyboard focus, no unchecked required marketing tied to account, clear disclosure and unchanged FOMO-only trade claims.
- Independent Security/Financial/Legal/IP and privacy reviews: pending. UI prototype PASS does **not** close G1a/G2/G3/G1b or validate real customers.

## Evidence controls
`TECHNICAL UI PROTOTYPE · SYNTHETIC ONLY · FOMO AFFILIATE URL NOT CONFIGURED · CLIENT DATA BACKEND NOT IMPLEMENTED · INDEPENDENT QA PENDING · PUBLIC RELEASE HOLD · REAL FUNDS LOCKED`.

Reference documentation: https://help.fomo.family/en/articles/14478825-the-affiliate-and-creator-program ; https://www.edpb.europa.eu/sme/be-compliant/process-personal-data-lawfully_en ; https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages

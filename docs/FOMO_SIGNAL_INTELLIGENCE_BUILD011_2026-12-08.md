# FOMO Signal Intelligence — Read-only public evaluator → Original Planner (BUILD-011)
**Date:** 2026-12-08 · **Branch:** build/fomo-original-planner-spot-perps-20261119 · **Source baseline:** 4f30775f68f6559c038d2f0fb82ccb8a771c81e6

## Evidence-backed starting point
- `scripts/fomo-api-readonly-evidence.mjs`: two keyless public CoinGecko / DEX Screener GETs for one exact contract-identified Ethereum PEPE.
- `scripts/fomo-public-signal-evaluator.mjs`: `WATCH | RISK_WATCH | OBSERVE | REVIEW | VERIFY` external PUBLIC MARKET context; 11 source tests succeeded. Real PEPE observation was `OBSERVE`, not a confirmed FOMO trade.
- fomoapi.io is **independent and unofficial** relative to https://fomo.family/; requires Bearer API key for data endpoints, and separate rights and reliability vetting. DO NOT use client-side API keys, scrape official FOMO or claim listing without authorized proof.

## What BUILD-011 changes
- A **read-only public evidence panel inside the ORIGINAL `index.html` Position Planner**, preserving the full established design, Radar, PAPER journal, Security Gate and navigation.
- Import the real JSON report produced by the pre-existing CI public evaluator. Bounded: max 20 reports and 250kB each; de-duplicate by exact chain+contract, not ticker. Stale/future report must downgrade claimed WATCH to VERIFY.
- An optional exact RADAR chain+contract match to the import marks context ONLY; never injects prices into Planner's financial calculation, alters trade mode, triggers PAPER, grants FOMO tradability, or stores API keys.
- Evidence panel displays external public data **claims**, not cryptographically attested source authenticity. Uploaded JSON is untrusted. It is not a continuous live source nor verified multi-coin FOMO instrument list.
- New synthetic negative tests cover contract collision, inconsistent pool identity, stale/future, missing/invalid metrics, false trade flags, import cap and no background egress. Preview remains auth-gated `connect-src 'none'`.

## Explicitly still pending
1. A **verified, permitted token-universe feed** and per-token independent CoinGecko/DEX Screener reports (current CI collector only PEPE). Multi-file import is a UI capability, not evidence that multiple market coins were observed.
2. FOMO market/listing and instrument-specific SPOT versus PERPS LONG/SHORT eligibility with authorized source and Legal/IP clearance.
3. Independent financial/security review on new exact SHA, protected Render HTTPS (only after owner authorization), actual Samsung QA, full English localization and human approval.
4. Any statistically demonstrated trading edge, forward-only PAPER outcomes, fees and realized net profits: **NONE**.

`PUBLIC SIGNAL RESEARCH VIEW ONLY · NO TRADING AUTH · SOURCE AUTHORITY UNVERIFIED · PUBLIC RELEASE HOLD · REAL FUNDS LOCKED`

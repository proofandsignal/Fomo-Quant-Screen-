// One-shot public provider discovery ONLY: no keys, no FOMO account,
// no third-party data collection, no trading, no scraping or redirects.
// This script records metadata/status and whether a protected route denies anonymous GET.
// Never treat a successful discovery response as a FOMO trading signal.
import { pathToFileURL } from 'node:url';

const CHECKS = Object.freeze([
  { name: 'FOMOAPI_DISCOVERY', url: 'https://api.fomoapi.io/v1', expected: [200] },
  { name: 'FOMOAPI_SERVICE_STATUS', url: 'https://api.fomoapi.io/status', expected: [200] },
  { name: 'FOMOAPI_ANONYMOUS_DENY', url: 'https://api.fomoapi.io/v2/leaderboard/tokens/trending?limit=1', expected: [401,403] },
  { name: 'SOCIALSCAN_PAGE_REACHABILITY', url: 'https://socialscan.sh/leaderboards', expected: [200] },
]);
const ALLOWED = new Set(['api.fomoapi.io', 'socialscan.sh']);
export async function inspect(check, fetcher = fetch) {
  const u = new URL(check.url);
  if (u.protocol !== 'https:' || !ALLOWED.has(u.hostname)) throw Error('Disallowed discovery destination');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetcher(check.url, {
      method: 'GET', redirect: 'manual', signal: controller.signal,
      headers: {Accept: 'application/json, text/html;q=0.5'},
    });
    let meta = null;
    // Only inspect non-personal, public JSON metadata; never read body of protected datasets.
    if (response.status === 200 && check.name === 'FOMOAPI_SERVICE_STATUS') {
      try {
        const txt = await response.text();
        if (txt.length <= 64000) {
          const obj = JSON.parse(txt);
          meta = {
            serviceStatus: typeof obj?.status === 'string' ? obj.status.slice(0,40) : 'UNKNOWN',
            reportedAt: typeof obj?.updatedAt === 'string' ? obj.updatedAt.slice(0,40) : null,
          };
        }
      } catch {}
    }
    return {
      source: check.name, url: check.url, httpStatus: response.status,
      result: check.expected.includes(response.status) ? 'OBSERVED_EXPECTED_HTTP' : 'VERIFY',
      note: check.name === 'FOMOAPI_ANONYMOUS_DENY'
        ? 'Anonymous denial is expected; real FOMO data needs a user-provided server-side key and license review.'
        : check.name === 'SOCIALSCAN_PAGE_REACHABILITY'
          ? 'HTTP availability only; API documentation, data rights and FOMO relevance still unverified.'
          : 'Public discovery only; not FOMO instrument availability or trading evidence.',
      ...(meta ? {meta} : {}),
    };
  } catch (e) {
    return {source: check.name, url: check.url, httpStatus: null, result: 'VERIFY',
      reason: e?.name === 'AbortError' ? 'TIMEOUT' : 'REQUEST_FAILED'};
  } finally {clearTimeout(timer)}
}
export async function run(fetcher = fetch, now = Date.now()) {
  const results = await Promise.all(CHECKS.map(c => inspect(c, fetcher)));
  return {
    product: 'FOMO Quant Screen',
    checkedAt: new Date(now).toISOString(),
    providerRole: 'EXTERNAL_UNOFFICIAL_RESEARCH_ONLY',
    checks: results,
    FOMOOfficialDeveloperApi: 'NOT_VERIFIED',
    permittedThirdPartyRedistribution: 'UNVERIFIED',
    thirdPartyAuthenticatedData: 'NOT_ACCESSED',
    fomoSignals: 'NOT_VERIFIED',
    realtimeTrading: 'BLOCKED',
    commercialRelease: 'HOLD',
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(await run(), null, 2));

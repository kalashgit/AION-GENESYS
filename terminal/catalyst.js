// Catalyst wire: which official items are Tier-1 market movers, and how late Genesis took them in. A fixed, versioned
// keyword rule on the item's own title or summary (never a model), so the same item is always classified the same way.
// Tier-1 means "the kind of release that moves markets", not that this one did: no impact is assigned or implied.
export const CATALYST = Object.freeze({
  version: 'genesis-catalyst-tier1/1',
  freshMs: 15 * 60_000, // a Tier-1 item first recorded within this window raises a catalyst-corner alert
});
export const TIER1 = /\b(fomc|federal funds|monetary policy|interest rates?|rate decision|policy rate|cpi|consumer price|inflation|payrolls?|employment situation|unemployment|jobless|gdp|gross domestic|pce|personal income|retail sales|ppi|producer price|earnings|8-k|halt(?:ed|s)?|trading suspension|suspends? trading|sanctions?|tariffs?|default(?:ed|s)?|bankrupt(?:cy)?|enforcement action|emergency)\b/i;

// Quiet context (routine central-bank statistics, sweep 8) is never Tier-1, whatever its title says.
export const isTier1 = event => !(event?.instrument_tags ?? []).includes('quiet context') && TIER1.test(`${event?.summary ?? ''} ${event?.title ?? ''}`);

// Publication to first intake, only for the first revision (a later revision's record time is the update, not intake).
export function intakeLatencyMs(event) {
  const published = Date.parse(event?.published_at), recorded = Date.parse(event?.recorded_at);
  if (!Number.isFinite(published) || !Number.isFinite(recorded) || (event.revision ?? 1) !== 1) return null;
  return recorded - published;
}

export function formatLatency(ms) {
  if (ms === null || ms === undefined) return null;
  if (ms < 0) return 'recorded before its stated publication time (source clock)';
  if (ms < 60_000) return `taken in ${Math.round(ms / 1000)} s after publication`;
  if (ms < 3_600_000) return `taken in ${Math.round(ms / 60_000)} min after publication`;
  return `taken in ${(ms / 3_600_000).toFixed(1)} h after publication`;
}

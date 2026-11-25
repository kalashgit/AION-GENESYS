// I04.04 versioned directed mechanism/hypothesis graph and I04.05 temporal-order check.
// Event type -> economic mechanism -> asset, each edge with a conditional expected direction, its assumptions and
// what would contradict it. Surprise direction needs a consensus source and base rates need an authorized
// historical study (FEAT02 frozen): both are declared UNMEASURED, so no hypothesis is ever scored or called causal.
export const MECHANISM_GRAPH = Object.freeze({
  version: 'mechanism-graph/1',
  baseRates: 'UNMEASURED: no authorized historical event study (FEAT02 frozen); plausibility is not evidence of impact',
  surprise: 'UNMEASURED: no authorized consensus or expectations source; direction is conditional on the surprise sign',
  events: {
    FOMC_POLICY: { label: 'FOMC statement or rate decision', mechanisms: ['DISCOUNT_RATE', 'USD_LIQUIDITY', 'RISK_APPETITE'] },
    FED_MINUTES: { label: 'Federal Reserve minutes or discount-rate minutes', mechanisms: ['DISCOUNT_RATE', 'RISK_APPETITE'] },
    INFLATION_RELEASE: { label: 'CPI / PCE / price index release', mechanisms: ['DISCOUNT_RATE', 'USD_LIQUIDITY'] },
    GROWTH_RELEASE: { label: 'GDP or national accounts release', mechanisms: ['RISK_APPETITE', 'DISCOUNT_RATE'] },
    LABOUR_RELEASE: { label: 'Employment or wage release', mechanisms: ['DISCOUNT_RATE', 'RISK_APPETITE'] },
    ECB_POLICY: { label: 'ECB monetary policy decision or statement', mechanisms: ['USD_LIQUIDITY', 'RISK_APPETITE'] },
    CRYPTO_REGULATION: { label: 'SEC action or statement on crypto assets', mechanisms: ['REGULATORY_RISK'] },
    ISSUER_FILING: { label: 'Issuer 8-K / 10-Q / 10-K filing', mechanisms: ['ISSUER_FUNDAMENTALS'] },
  },
  mechanisms: {
    DISCOUNT_RATE: { label: 'Expected policy rate and real yields', ifHawkish: 'DOWN', ifDovish: 'UP', assets: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'NVDA', 'AAPL', 'TSLA', 'SPX500'],
      assumptions: ['risk assets are priced against real yields', 'the release changed rate expectations'],
      contradictedBy: 'risk assets move with the surprise sign while rate-sensitive assets do not move, or the move starts before publication' },
    USD_LIQUIDITY: { label: 'Dollar strength and funding liquidity', ifHawkish: 'DOWN', ifDovish: 'UP', assets: ['BTC-USD', 'ETH-USD', 'SOL-USD'],
      assumptions: ['crypto is quoted and funded in USD', 'the dollar reacted to the release'],
      contradictedBy: 'a crypto move with no dollar or funding change in the same window' },
    RISK_APPETITE: { label: 'Growth outlook and broad risk appetite', ifHawkish: 'DOWN', ifDovish: 'UP', ifStronger: 'UP', ifWeaker: 'DOWN',
      assets: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'NVDA', 'AAPL', 'TSLA', 'SPX500'],
      assumptions: ['assets co-move with broad risk sentiment in this window'],
      contradictedBy: 'idiosyncratic moves with low cross-asset co-movement' },
    REGULATORY_RISK: { label: 'Regulatory risk premium on crypto assets', ifRestrictive: 'DOWN', ifPermissive: 'UP', assets: ['BTC-USD', 'ETH-USD', 'SOL-USD'],
      assumptions: ['the action is material to the traded asset or its venues'],
      contradictedBy: 'the action concerns an unrelated issuer or the move began before the action was public' },
    ISSUER_FUNDAMENTALS: { label: 'Issuer cash flows and disclosures', ifPositive: 'UP', ifNegative: 'DOWN', assets: ['NVDA', 'AAPL', 'TSLA'],
      assumptions: ['the filing contains new material information'],
      contradictedBy: 'the filing is procedural or amends a prior one without new figures' },
  },
});

// Event type comes from the source registry and recorded facts, never from free-text instructions.
export function classifyEvent(development) {
  const member = development.members.at(-1);
  const title = development.title.toLowerCase();
  const source = member.sourceId;
  if (source === 'federal-reserve') return /minutes/.test(title) ? 'FED_MINUTES' : /fomc|federal funds|monetary policy|rate/.test(title) ? 'FOMC_POLICY' : null;
  if (source === 'ecb-releases') return /monetary policy|interest rate|decision/.test(title) ? 'ECB_POLICY' : null;
  if (source === 'bea-releases') return /gdp|national/.test(title) ? 'GROWTH_RELEASE' : /price|pce|income/.test(title) ? 'INFLATION_RELEASE' : null;
  if (source === 'bls-indicators' || source === 'bls-calendar') return /cpi|price/.test(title) ? 'INFLATION_RELEASE' : /employ|payroll|job|wage/.test(title) ? 'LABOUR_RELEASE' : 'INFLATION_RELEASE';
  if (source === 'sec-press') return /crypto|digital asset|bitcoin|ethereum|stablecoin/.test(title) ? 'CRYPTO_REGULATION' : null;
  if (String(source).startsWith('sec-edgar:')) return 'ISSUER_FILING';
  return null;
}

// I04.05: a move that began before the information was public cannot have been caused by its publication.
export function temporalOrder(publishedAt, moveStartAt) {
  const published = Date.parse(publishedAt), started = Date.parse(moveStartAt);
  if (!Number.isFinite(published) || !Number.isFinite(started)) return { state: 'UNKNOWN' };
  const lagMinutes = Math.round((started - published) / 60_000);
  return started < published ? { state: 'MOVE_PRECEDED_PUBLICATION', lagMinutes, note: 'publication cannot be the trigger; leak, anticipation or another cause' }
    : { state: 'MOVE_AFTER_PUBLICATION', lagMinutes, note: 'order is consistent with, but does not establish, a reaction' };
}

// Hypotheses for one asset: every path from recent developments to the asset, with the conditional direction,
// the observed direction (if an episode exists), temporal order, and competing developments in the same window.
export function hypotheses(developments, instrument, { episode = null, windowMs = 24 * 3_600_000, cutoff } = {}) {
  const cut = Date.parse(cutoff);
  const recent = developments.filter(d => !d.review?.withdrawn && cut - Date.parse(d.firstPublishedAt) <= windowMs && Date.parse(d.firstPublishedAt) <= cut);
  const out = [];
  for (const development of recent) {
    const type = classifyEvent(development);
    if (!type) continue;
    for (const key of MECHANISM_GRAPH.events[type].mechanisms) {
      const mechanism = MECHANISM_GRAPH.mechanisms[key];
      if (!mechanism.assets.includes(instrument)) continue;
      const conditional = Object.entries(mechanism).filter(([k]) => k.startsWith('if')).map(([k, v]) => `${k.slice(2).toLowerCase()} → ${v.toLowerCase()}`);
      const order = episode ? temporalOrder(development.firstPublishedAt, episode.start_at) : null;
      const observed = episode ? (episode.price_change_pct > 0 ? 'UP' : 'DOWN') : null;
      out.push({ development: development.id, title: development.title, eventType: type, eventLabel: MECHANISM_GRAPH.events[type].label,
        mechanism: key, mechanismLabel: mechanism.label, path: [type, key, instrument], conditionalDirection: conditional,
        assumptions: mechanism.assumptions, contradictedBy: mechanism.contradictedBy, observedDirection: observed, temporalOrder: order,
        status: !episode ? 'NO_MOVE_TO_EXPLAIN' : order.state === 'MOVE_PRECEDED_PUBLICATION' ? 'EXCLUDED_BY_TEMPORAL_ORDER' : 'CONDITIONAL_UNTESTED',
        surprise: 'UNMEASURED', baseRate: 'UNMEASURED', causal: false });
    }
  }
  const byDevelopment = new Set(out.map(h => h.development));
  for (const h of out) h.competing = [...byDevelopment].filter(id => id !== h.development).length;
  return { model: MECHANISM_GRAPH.version, instrument, cutoff, hypotheses: out, baseRates: MECHANISM_GRAPH.baseRates, surprise: MECHANISM_GRAPH.surprise,
    note: 'Competing paths are listed side by side. None is ranked, scored or called causal.' };
}

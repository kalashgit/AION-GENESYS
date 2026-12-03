// Genesis synthesis (directive IV; constitution S07, I03, I04, U04): one evolving, evidence-grounded investigation per
// instrument. It assembles what the engines already measured — multi-timeframe trend, structure, emerging and completed
// formations, VWAP, liquidity, attention, pressure, cross-asset co-movement, linked official developments, scheduled
// releases, conditional scenarios and broker feasibility — into directional evidence, counterevidence, confirmation and
// invalidation conditions and a deterministic conclusion.
//
// Rules: every item names its basis and lineage (the bar window it was computed from, or recorded evidence IDs). The
// stance is a count of observations, never a probability, an expected return or an instruction. Stale, unauthorised
// or insufficient data makes Genesis abstain. No model is invoked.
import { analyzeStructure, contiguousTail } from './market-structure.js';
import { detectStructurePatterns } from './pattern-structures.js';
import { VWAP_ANCHORS, analyzeIntelligence, multiTimeframe } from './market-intelligence.js';
import { priceScenarios } from './price-scenarios.js';
import { detectGuideConventions } from './guide-conventions.js';
import { routeAndScore } from './regime-routing.js';
import { PATTERN_OUTCOMES, patternOutcomes } from './pattern-outcomes.js';

export const SYNTHESIS_MODEL = Object.freeze({
  version: 'genesis-synthesis/2',
  candleRecentBars: 3,             // candle conventions count only within 3 primary bars (guide VIII.4 time decay)
  eventLeadMinutes: 60, eventAfterMinutes: 30, // a release inside this window asks for the first close after it
  historyBars: 2000,               // primary-frame history read for base rates (about 7 days of 5-minute bars)
  frames: [60, 300, 900, 3600],
  structureFrames: [300, 900],     // formations, structure and liquidity are read on these frames
  primaryFrame: 300,
  leanMargin: 2, leanMinimum: 3,   // lean only when (for - against) >= 2 and for >= 3 (Genesis convention, uncalibrated)
  recentBars: 12,                  // completed formations older than this many primary-frame bars are context, not drivers
  maxBarAgeFrames: 3,              // a frame whose last closed bar is older than three of its intervals is stale
  correlationFloor: 0.5,
});
const S = SYNTHESIS_MODEL;
const FRAME = { 15: '15s', 60: '1m', 300: '5m', 900: '15m', 3600: '1h', 14400: '4h', 86400: '1d' };
const finite = value => typeof value === 'number' && Number.isFinite(value);
const fmt = value => (finite(value) ? Number(value.toPrecision(6)).toString() : '—');
const lower = value => String(value ?? '').toLowerCase().replaceAll('_', ' ');

function windowLineage(frame, bars, model) {
  if (!bars.length) return { basis: 'DERIVED_FROM_BARS', frame, bars: 0, model };
  return { basis: 'DERIVED_FROM_BARS', frame, bars: bars.length, from: bars[0].start_ts, to: bars.at(-1).start_ts, model,
    ...(bars[0].evidenceId ? { evidenceIds: [bars[0].evidenceId, bars.at(-1).evidenceId] } : {}) };
}

// Pure: every input is passed in, so the synthesis is reproducible from the same bars and records.
export function synthesizeInvestigation(input) {
  const { instrument, basis, nowMs, barsByFrame = {}, attention = null, pressureRow = null, pressureContext = null,
    crossAsset = null, developments = [], calendar = null, sessionState = null, sourceStale = false, rightsAllowed = true,
    historyBars = null, responses = [] } = input;
  const evidence = [], counter = [], notAssessed = [], conditions = { confirmation: [], invalidation: [] };
  const add = (list, item) => list.push(item);

  // Freshness per frame: a closed bar older than three intervals is stale; outside the session is labelled, not stale.
  const freshness = S.frames.map(frame => {
    const bars = contiguousTail(barsByFrame[frame] ?? []).bars;
    const last = bars.at(-1);
    const closedAt = last ? (last.start_ts + frame) * 1000 : null;
    const ageMs = closedAt === null ? null : nowMs - closedAt;
    return { frame, bars: bars.length, lastClosedAt: closedAt === null ? null : new Date(closedAt).toISOString(), ageMs,
      state: !last ? 'NO_BARS' : sessionState && sessionState !== 'REGULAR' ? 'SESSION_CLOSED' : ageMs > S.maxBarAgeFrames * frame * 1000 ? 'STALE' : 'FRESH' };
  });
  const primaryBars = contiguousTail(barsByFrame[S.primaryFrame] ?? []).bars;
  const abstain = [];
  if (!rightsAllowed) abstain.push('RIGHTS_NOT_ALLOWED');
  if (sourceStale) abstain.push('SOURCE_STALE');
  if (sessionState && sessionState !== 'REGULAR') abstain.push(`SESSION_${sessionState}`);
  if (primaryBars.length < 52) abstain.push(`PRIMARY_FRAME_NEEDS_52_BARS (${primaryBars.length})`);

  // 1. Multi-timeframe trend (EMA20/EMA50, ADX): one observation per usable frame.
  const mtf = multiTimeframe(Object.fromEntries(S.frames.map(frame => [frame, barsByFrame[frame] ?? []])));
  for (const f of mtf.frames) {
    if (f.status !== 'OK') { notAssessed.push(`TREND_${FRAME[f.frame]}_${f.status}`); continue; }
    if (f.direction === 'MIXED') continue;
    add(evidence, { id: `TREND_${f.frame}`, side: f.direction, category: 'TREND',
      text: `${FRAME[f.frame]} trend ${lower(f.direction)}: EMA20 ${fmt(f.ema20)} ${f.direction === 'UP' ? 'above' : 'below'} EMA50 ${fmt(f.ema50)}, ADX ${finite(f.adx) ? f.adx.toFixed(1) : '—'} (${lower(f.strength)})`,
      lineage: windowLineage(f.frame, contiguousTail(barsByFrame[f.frame]).bars, 'genesis-market-intelligence/1') });
  }

  // 2. Structure, formations, VWAP and liquidity on the structure frames.
  const formations = { emerging: [], completed: [], unqualified: [] };
  let structureSummary = null, scenarios = null, vwap = null, liquidity = [], regime = null;
  const suppressed = [];
  for (const frame of S.structureFrames) {
    const bars = contiguousTail(barsByFrame[frame] ?? []).bars;
    if (bars.length < 20) { notAssessed.push(`STRUCTURE_${FRAME[frame]}_INSUFFICIENT_BARS`); continue; }
    const lineage = windowLineage(frame, bars, 'genesis-pattern-structures/1');
    const detected = detectStructurePatterns(bars);
    const structure = analyzeStructure(bars, detected.detections);
    const intel = analyzeIntelligence(bars, { anchor: String(instrument).endsWith('.IEX') ? VWAP_ANCHORS.NYSE_REGULAR : VWAP_ANCHORS.UTC_DAY,
      volumeEligible: basis !== 'ETORO_BID_ASK' && basis !== 'ETORO_BID' });
    const close = bars.at(-1).close;
    for (const e of detected.emerging ?? []) {
      formations.emerging.push({ ...e, frame });
      if (e.direction === 'BULLISH' || e.direction === 'BEARISH') {
        const side = e.direction === 'BULLISH' ? 'UP' : 'DOWN';
        add(evidence, { id: `EMERGING_${e.key}_${frame}`, side, category: 'FORMATION', conditional: true,
          text: `${e.name} emerging on ${FRAME[frame]}: completes on a close ${side === 'UP' ? 'above' : 'below'} ${fmt(e.completionLevel)}`, lineage });
        add(conditions.confirmation, { text: `${FRAME[frame]} close ${side === 'UP' ? 'above' : 'below'} ${fmt(e.completionLevel)} (${e.name} completion)`, side, level: e.completionLevel, frame });
        if (finite(e.invalidationLevel)) add(conditions.invalidation, { text: `${FRAME[frame]} close ${side === 'UP' ? 'below' : 'above'} ${fmt(e.invalidationLevel)} (${e.name} fails)`, side, level: e.invalidationLevel, frame });
      } else if (e.completionLevel?.upper !== undefined) {
        add(conditions.confirmation, { text: `${FRAME[frame]} close above ${fmt(e.completionLevel.upper)} or below ${fmt(e.completionLevel.lower)} (${e.name})`, side: 'EITHER', frame });
      }
    }
    const recentFrom = bars[Math.max(0, bars.length - S.recentBars)].start_ts;
    // Latest completed formation per pattern and direction on this frame: repeats of one structure count once.
    const latestSetups = new Map();
    for (const setup of (structure.setups ?? []).filter(item => item.engine === 'GENESIS_STRUCTURE' && item.time >= recentFrom && item.direction)) {
      const id = `${setup.key}|${setup.direction}`;
      if (!latestSetups.has(id) || latestSetups.get(id).time < setup.time) latestSetups.set(id, setup);
    }
    for (const setup of latestSetups.values()) {
      formations.completed.push({ ...setup, frame });
      const side = setup.direction === 'BULLISH' ? 'UP' : 'DOWN';
      // Price moving through the pattern extreme is evidence against it; a missing volume confirmation or a lapse
      // without follow-through only means the setup did not qualify, so it is listed but not counted.
      const failedByPrice = setup.state === 'CONFIRMED_THEN_INVALIDATED' || (setup.state === 'INVALIDATED' && setup.reason === 'CLOSE_BEYOND_EXTREME_PLUS_ATR_BUFFER');
      const unqualified = !failedByPrice && ['INVALIDATED', 'EXPIRED', 'COVERAGE_GAP'].includes(setup.state);
      const item = { id: `FORMATION_${setup.key}_${frame}_${setup.time}`, category: 'FORMATION',
        text: `${setup.name} on ${FRAME[frame]} ${lower(setup.state)}${setup.reason ? ` (${lower(setup.reason)})` : ''}`, lineage };
      if (failedByPrice) add(counter, { ...item, side: side === 'UP' ? 'DOWN' : 'UP' });
      else if (unqualified) add(formations.unqualified ??= [], { ...item, side: null });
      else add(evidence, { ...item, side });
      if (setup.state === 'PENDING') {
        add(conditions.confirmation, { text: `${FRAME[frame]} close ${side === 'UP' ? 'above' : 'below'} ${fmt(setup.triggerLevel)} with relative volume >= 1.5 (${setup.name} follow-through)`, side, level: setup.triggerLevel, frame });
        add(conditions.invalidation, { text: `${FRAME[frame]} close ${side === 'UP' ? 'below' : 'above'} ${fmt(setup.invalidationLevel)} (${setup.name} invalidation)`, side, level: setup.invalidationLevel, frame });
      }
    }
    if (frame === S.primaryFrame) {
      structureSummary = { frame, trend: intel.structure.trend ?? null, bias: intel.structure.bias ?? null, lastEvent: intel.structure.lastEvent ?? null,
        levels: structure.levels?.levels?.slice(0, 6) ?? [], zones: structure.zones ?? [], profile: structure.profile ?? null };
      scenarios = priceScenarios(bars, structure);
      vwap = intel.vwap;
      liquidity = intel.liquidity.pools ?? [];
      if (intel.structure.lastEvent) {
        const event = intel.structure.lastEvent, side = event.kind.endsWith('UP') ? 'UP' : 'DOWN';
        add(evidence, { id: `STRUCTURE_${event.kind}_${event.time}`, side, category: 'STRUCTURE',
          text: `${FRAME[frame]} ${event.kind.startsWith('CHOCH') ? 'change of character' : 'break of structure'} ${lower(side)} through ${fmt(event.level)}`, lineage });
      }
      if (vwap?.status === 'OK' && finite(vwap.vwap)) {
        const side = close > vwap.vwap ? 'UP' : close < vwap.vwap ? 'DOWN' : null;
        if (side) add(evidence, { id: `VWAP_${frame}`, side, category: 'VWAP', text: `close ${fmt(close)} ${side === 'UP' ? 'above' : 'below'} ${lower(vwap.anchor).split(' (')[0]} VWAP ${fmt(vwap.vwap)}`, lineage });
      } else notAssessed.push(`VWAP_${vwap?.status ?? 'UNAVAILABLE'}`);
      // Candle conventions and TA-Lib mirror forms on the primary frame, routed under the regime of their own bar; only recent,
      // non-suppressed ones count (a suppressed one stays listed with its reason).
      const vwapByTime = intel.vwap?.status === 'OK' ? new Map(intel.vwap.series.map(point => [point.time, point.vwap])) : null;
      const candleFrom = bars[Math.max(0, bars.length - S.candleRecentBars)].start_ts;
      const candles = detectGuideConventions(bars, { vwapByTime }).detections.filter(d => d.time >= candleFrom && d.direction);
      const routed = routeAndScore(candles, { bars, trend: intel.trend });
      regime = { frame, ...routed.regime };
      for (const d of routed.detections) {
        const side = d.direction === 'BULLISH' ? 'UP' : 'DOWN';
        const item = { id: `CANDLE_${d.key}_${frame}_${d.time}`, category: 'CANDLE', key: d.key, direction: d.direction,
          text: `${d.name} on ${FRAME[frame]} (${lower(d.routing.route)}: ${d.routing.reason})`, routing: d.routing, lineage };
        if (d.routing.route === 'SUPPRESSED') suppressed.push({ ...item, side: null });
        else add(evidence, { ...item, side });
      }
      for (const pool of liquidity.filter(p => p.status === 'SWEPT' && p.eventAt >= recentFrom)) {
        const side = pool.side === 'EQUAL_HIGHS' ? 'DOWN' : 'UP';
        add(evidence, { id: `LIQUIDITY_${pool.side}_${pool.eventAt}`, side, category: 'LIQUIDITY',
          text: `${lower(pool.side)} at ${fmt(pool.level)} swept and rejected on ${FRAME[frame]}`, lineage });
      }
    }
  }

  // 3. Recorded attention (S07) and the pressure matrix.
  if (attention) {
    if (attention.eligible && (attention.direction === 'UP' || attention.direction === 'DOWN')) {
      add(evidence, { id: 'ATTENTION', side: attention.direction, category: 'ATTENTION',
        text: `attention tier ${lower(attention.tier ?? 'ranked')}, ${lower(attention.phase)} phase, direction ${lower(attention.direction)} (score ${finite(attention.score) ? attention.score.toFixed(3) : '—'}, attention priority)`,
        lineage: { basis: 'COMPUTED_LIVE', model: 'sentinel-attention/1' } });
    } else if (!attention.eligible) notAssessed.push(`ATTENTION_INELIGIBLE: ${(attention.reasons ?? []).join(', ')}`);
    for (const item of attention.counterevidence?.items ?? []) add(counter, { id: `COUNTER_${item.code}`, side: attention.direction === 'UP' ? 'DOWN' : 'UP', category: 'COUNTEREVIDENCE',
      text: lower(item.code) + (item.detail ? `: ${item.detail}` : ''), lineage: { basis: 'COMPUTED_LIVE', model: 'attention-counterevidence/1' } });
  } else notAssessed.push('ATTENTION_RECORD');
  if (pressureRow?.summary) {
    const s = pressureRow.summary;
    const side = s.label === 'POSITIVE' ? 'UP' : s.label === 'NEGATIVE' ? 'DOWN' : null;
    if (side) add(evidence, { id: 'PRESSURE', side, category: 'PRESSURE', text: `multi-timeframe pressure ${lower(s.label)}: ${s.up} of ${s.available} frames up, ${s.down} down`,
      lineage: { basis: 'COMPUTED_LIVE', model: 'pressure-matrix' } });
    else if (s.label === 'UNAVAILABLE') notAssessed.push('PRESSURE_UNAVAILABLE');
  }

  // 4. Cross-asset co-movement (descriptive), official developments and scheduled releases (no market effect attributed).
  // Co-movement at or above 0.2 is listed with a strength label; only >= correlationFloor is called related (moves together).
  const related = (crossAsset?.pairs ?? []).filter(pair => (pair.a === instrument || pair.b === instrument) && finite(pair.rho) && Math.abs(pair.rho) >= 0.2)
    .sort((x, y) => Math.abs(y.rho) - Math.abs(x.rho))
    .map(pair => ({ other: pair.a === instrument ? pair.b : pair.a, rho: pair.rho, ci95: pair.ci95 ?? null, samples: pair.samples,
      strength: Math.abs(pair.rho) >= 0.8 ? 'STRONG' : Math.abs(pair.rho) >= S.correlationFloor ? 'MODERATE' : 'WEAK',
      beta: pair.a === instrument ? pair.betaAonB ?? null : null, leadLag: pair.leadLag ?? null }));
  const news = developments.slice(0, 6).map(d => ({ title: d.title, lifecycle: d.lifecycle, status: d.status, basis: d.basis, scope: d.scope,
    knownAt: d.members?.at(-1)?.firstKnownAt ?? null, evidenceIds: (d.members ?? []).slice(-3).map(m => m.id), attribution: 'NO_MARKET_EFFECT_ATTRIBUTED' }));
  const upcoming = (calendar?.events ?? []).filter(event => Date.parse(event.scheduledAt) - nowMs <= 48 * 3_600_000).slice(0, 5)
    .map(event => ({ title: event.title ?? event.name ?? event.release, scheduledAt: event.scheduledAt, publisher: calendar.publisher ?? null }));
  if (!news.length) notAssessed.push('NO_LINKED_OFFICIAL_DEVELOPMENTS');

  // 4b. Base rates on the instrument's own history (primary frame): only an interval that clears the any-bar baseline counts.
  const history = contiguousTail(historyBars ?? barsByFrame[S.primaryFrame] ?? []).bars;
  const historyDetections = history.length ? [...detectStructurePatterns(history).detections, ...detectGuideConventions(history).detections] : [];
  const outcomes = patternOutcomes(history, historyDetections);
  const relevant = new Map();
  for (const item of [...formations.completed.map(f => ({ key: f.key, direction: f.direction })), ...formations.emerging.map(f => ({ key: f.key, direction: f.direction })),
    ...evidence.filter(e => e.category === 'CANDLE').map(e => ({ key: e.key, direction: e.direction }))]) relevant.set(`${item.key}|${item.direction}`, item);
  const baseRates = (outcomes.patterns ?? []).filter(p => relevant.has(`${p.key}|${p.direction}`));
  const historyLineage = { ...windowLineage(S.primaryFrame, history, PATTERN_OUTCOMES.version) };
  for (const rate of baseRates) {
    // Only a decided verdict has an interval; a pattern with no decided sample (all pending or unresolved) is not described.
    if (rate.verdict !== 'ABOVE_BASELINE' && rate.verdict !== 'BELOW_BASELINE') continue;
    const side = rate.direction === 'BULLISH' ? 'UP' : 'DOWN';
    const text = `history of ${rate.name} on ${FRAME[S.primaryFrame]}: ${rate.followThrough} of ${rate.decided} reached +1 ATR before -1 ATR within ${outcomes.horizonBars} bars `
      + `(${(rate.rate * 100).toFixed(0)}%, interval ${(rate.ciAdjusted[0] * 100).toFixed(0)}-${(rate.ciAdjusted[1] * 100).toFixed(0)}% adjusted for ${outcomes.testsRun} patterns tested) against ${(rate.baselineRate * 100).toFixed(0)}% for any bar; a lead to look at, not an edge`;
    if (rate.verdict === 'ABOVE_BASELINE') add(evidence, { id: `BASE_RATE_${rate.key}_${rate.direction}`, side, category: 'BASE_RATE', text, lineage: historyLineage });
    else if (rate.verdict === 'BELOW_BASELINE') add(counter, { id: `BASE_RATE_${rate.key}_${rate.direction}`, side: side === 'UP' ? 'DOWN' : 'UP', category: 'BASE_RATE', text, lineage: historyLineage });
  }
  if (!baseRates.some(rate => rate.verdict !== 'INSUFFICIENT_SAMPLE')) notAssessed.push(`BASE_RATES_${outcomes.status === 'OK' ? `UNDER_${PATTERN_OUTCOMES.minSample}_DECIDED_SAMPLES` : outcomes.status}`);

  // 4c. Event risk (guide VIII.3 news regime): a scheduled release soon, or one just published, asks for the first close after it.
  const soon = upcoming.find(event => { const minutes = (Date.parse(event.scheduledAt) - nowMs) / 60_000; return minutes >= 0 && minutes <= S.eventLeadMinutes; });
  const justOut = news.find(item => item.knownAt && nowMs - Date.parse(item.knownAt) >= 0 && nowMs - Date.parse(item.knownAt) <= S.eventAfterMinutes * 60_000);
  const eventRisk = soon ? { state: 'RELEASE_SCHEDULED_SOON', title: soon.title, at: soon.scheduledAt, minutes: Math.round((Date.parse(soon.scheduledAt) - nowMs) / 60_000) }
    : justOut ? { state: 'RELEASE_JUST_PUBLISHED', title: justOut.title, at: justOut.knownAt, minutes: Math.round((nowMs - Date.parse(justOut.knownAt)) / 60_000) } : { state: 'NONE_WITHIN_WINDOW' };
  if (eventRisk.state !== 'NONE_WITHIN_WINDOW') {
    add(conditions.confirmation, { text: `the first ${FRAME[S.primaryFrame]} close after ${eventRisk.title} (${eventRisk.at.slice(11, 16)} UTC): patterns formed around a release need next-candle confirmation`, side: 'EITHER', frame: S.primaryFrame });
  }
  const reactions = (responses ?? []).slice(0, 5).map(r => ({ state: r.state, observed: r.observed ?? null, basis: r.basis ?? null, windowStart: r.windowStart ?? null,
    windowEnd: r.windowEnd ?? null, count: r.count ?? null, caseId: r.caseId ?? null, attribution: 'ABSTAIN' }));

  // 5. Stance: a count of observations; conditional (emerging) items count, failed formations count against.
  const ups = evidence.filter(e => e.side === 'UP').length + counter.filter(c => c.side === 'UP').length;
  const downs = evidence.filter(e => e.side === 'DOWN').length + counter.filter(c => c.side === 'DOWN').length;
  let stance = 'NO_QUALIFIED_DIRECTION', stanceReason = 'evidence is balanced or thin';
  if (abstain.length) { stance = 'ABSTAIN'; stanceReason = abstain.join(', '); }
  else if (ups - downs >= S.leanMargin && ups >= S.leanMinimum) stance = 'EVIDENCE_LEANS_UP';
  else if (downs - ups >= S.leanMargin && downs >= S.leanMinimum) stance = 'EVIDENCE_LEANS_DOWN';
  // Guide Part VIII.3 regime routing: a lean against the two highest usable timeframes is a counter-trend fade.
  const highest = mtf.frames.filter(f => f.status === 'OK').sort((a, b) => b.frame - a.frame).slice(0, 2);
  const opposed = side => highest.length === 2 && highest.every(f => f.direction === (side === 'UP' ? 'DOWN' : 'UP'));
  if ((stance === 'EVIDENCE_LEANS_UP' && (['ALIGNED_DOWN', 'LEANING_DOWN'].includes(mtf.alignment) || opposed('UP'))) ||
      (stance === 'EVIDENCE_LEANS_DOWN' && (['ALIGNED_UP', 'LEANING_UP'].includes(mtf.alignment) || opposed('DOWN')))) {
    stance = 'NO_QUALIFIED_DIRECTION'; stanceReason = 'the higher timeframes oppose the lean (counter-trend)';
  }
  const leaning = stance === 'EVIDENCE_LEANS_UP' ? 'UP' : stance === 'EVIDENCE_LEANS_DOWN' ? 'DOWN' : null;
  const drivers = leaning ? evidence.filter(e => e.side === leaning) : [];
  const against = leaning ? [...evidence.filter(e => e.side && e.side !== leaning), ...counter.filter(c => c.side !== leaning)] : counter;
  const confirm = leaning ? conditions.confirmation.filter(c => c.side === leaning || c.side === 'EITHER') : conditions.confirmation;
  const invalid = leaning ? conditions.invalidation.filter(c => c.side === leaning) : conditions.invalidation;

  const sentences = [];
  if (stance === 'ABSTAIN') sentences.push(`Genesis abstains on ${instrument}: ${stanceReason.toLowerCase().replaceAll('_', ' ')}.`);
  else {
    sentences.push(leaning ? `Evidence on ${instrument} leans ${leaning.toLowerCase()}: ${ups} observation(s) up, ${downs} down across ${mtf.usableFrames} usable timeframe(s).`
      : `No qualified direction on ${instrument}: ${ups} observation(s) up, ${downs} down (${stanceReason}).`);
    if (drivers.length) sentences.push(`Leading evidence: ${drivers.slice(0, 2).map(d => d.text).join('; ')}.`);
    if (against.length) sentences.push(`Against it: ${against.slice(0, 2).map(c => c.text).join('; ')}.`);
    if (confirm.length) sentences.push(`Next confirmation: ${confirm[0].text}.`);
    if (invalid.length) sentences.push(`Invalidation: ${invalid[0].text}.`);
    if (regime && regime.regime !== 'UNMEASURED') sentences.push(`Regime on ${FRAME[regime.frame]}: ${lower(regime.regime)} (${regime.reason}).`);
    if (eventRisk.state === 'RELEASE_SCHEDULED_SOON') sentences.push(`Event risk: ${eventRisk.title} in ${eventRisk.minutes} min; wait for the first close after it.`);
    else if (eventRisk.state === 'RELEASE_JUST_PUBLISHED') sentences.push(`Event risk: ${eventRisk.title} published ${eventRisk.minutes} min ago; patterns around it need next-candle confirmation.`);
  }
  sentences.push('A count of measured observations, not a probability, forecast or instruction.');

  return {
    model: S.version, instrument, basis, asOf: new Date(nowMs).toISOString(),
    stance, stanceReason, counts: { up: ups, down: downs, notAssessed: notAssessed.length },
    conclusion: sentences.join(' '), evidence, counterevidence: counter, conditions: { confirmation: confirm, invalidation: invalid },
    multiTimeframe: { alignment: mtf.alignment, agreement: mtf.agreement, frames: mtf.frames.map(f => ({ frame: f.frame, status: f.status,
      direction: f.direction ?? null, strength: f.strength ?? null, adx: f.adx ?? null })) },
    structure: structureSummary, formations, vwap: vwap ? { status: vwap.status, anchor: vwap.anchor, vwap: vwap.vwap ?? null, upper: vwap.upper ?? null, lower: vwap.lower ?? null } : null,
    liquidity, scenarios, crossAsset: related, news, upcoming,
    regime, suppressed, eventRisk, reactions,
    baseRates: { model: outcomes.model, status: outcomes.status, window: outcomes.window, horizonBars: outcomes.horizonBars, baseline: outcomes.baseline,
      patterns: baseRates, note: outcomes.note },
    feasibility: pressureContext?.brokerFeasibility ?? { state: 'NOT_ASSESSED' },
    freshness, notAssessed,
    parameters: S,
  };
}

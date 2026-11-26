// S05.01 / guide Part V.1 and Part IV.2: gap and opening-range rules for session-traded instruments (US equities on
// the verified NYSE calendar). Guide Part VI.2: equities close overnight and create true gaps; crypto trades
// continuously, so these rules do not apply to it (reported NOT_APPLICABLE_CONTINUOUS, never imputed).
//
// Causal: one forward pass; a detection at a bar uses only bars up to it and is never revised. Daily rules read closed
// regular-session day bars (session 'DAY'); the opening range reads intraday regular-session bars. Definitions follow
// Edwards & Magee (gap taxonomy), Nison (gapping plays, three gaps) and Crabel (opening range); thresholds are declared
// Genesis conventions pending independent review. Geometric matches with a directional implication, not forecasts.
import { atrSeries } from './market-structure.js';
import { sessionAt } from './equity-session.js';

export const SESSION_PATTERN_MODEL = Object.freeze({
  version: 'genesis-session-patterns/1',
  rangeSessions: 10,          // breakaway: the gap clears the prior 10-session range ...
  congestionAtr: 4.0,         // ... and that range was congestion (<= 4 ATR wide, no >= 2 ATR move over 5 sessions)
  trendSessions: 5, trendAtr: 2.0, extendedAtr: 3.0, // runaway inside a >= 2 ATR move; exhaustion after a >= 3 ATR move
  fillSessions: 3,            // exhaustion is confirmed when the gap fills within 3 sessions
  islandSessions: 5,          // island: opposite gap within 5 sessions
  consolidationSessions: 4, consolidationAtr: 1.5, // gapping play: >= 4 tight sessions (range <= 1.5 ATR) before the gap
  openingRangeMinutes: 15,    // the guide notes auction noise in the first 15 minutes; Crabel-style range
  atrPeriod: 14,
});
const G = SESSION_PATTERN_MODEL;

export const SESSION_DEFINITIONS = Object.freeze({
  BREAKAWAY_GAP: { name: 'Breakaway gap', guide: 'Breakaway Gap', source: 'Edwards & Magee', rule: 'a true gap (no overlap with the prior session) clearing a 10-session congestion range (<= 4 ATR wide, no >= 2 ATR move)' },
  RUNAWAY_GAP: { name: 'Runaway (measuring) gap', guide: 'Runaway (Measuring) Gap', source: 'Edwards & Magee', rule: 'a true gap in the direction of a >= 2 ATR move over the prior 5 sessions (classified at the gap; a later fill reclassifies it as exhaustion separately)' },
  EXHAUSTION_GAP: { name: 'Exhaustion gap', guide: 'Exhaustion Gap', source: 'Edwards & Magee', rule: 'a true gap after a >= 3 ATR move that is filled by a close back through it within 3 sessions (detected at the fill)' },
  ISLAND_REVERSAL: { name: 'Island reversal', guide: 'Island Reversal', source: 'Edwards & Magee', rule: 'a true gap followed within 5 sessions by a true gap the other way, leaving the sessions between isolated' },
  OPENING_RANGE_BREAKOUT: { name: 'Opening range breakout', guide: 'Opening Range Breakout (ORB)', source: 'Crabel convention; 15-minute range from the guide session note', rule: 'first regular-session close beyond the first 15 minutes high/low' },
  GAPPING_PLAY: { name: 'High/low-price gapping play', guide: 'High-Price / Low-Price Gapping Plays', source: 'Nison', rule: '>= 4 tight sessions (range <= 1.5 ATR) near the recent high (low), then a true gap beyond them' },
  THREE_GAP_DOWNSIDE: { name: 'Three-gap downside', guide: 'Three-Gap Downside', source: 'Guide Part II (continuation); Nison reads three gaps as exhaustion, the guide type is used', rule: 'the third consecutive true gap down; bearish continuation implication as the guide types it (no upside form in the guide)' },
});

const round = value => (Number.isFinite(value) ? Number(value.toPrecision(12)) : null);

export function detectSessionPatterns(input, { frame, continuous = false } = {}) {
  const base = { model: G.version };
  if (continuous) return { ...base, status: 'NOT_APPLICABLE_CONTINUOUS', detections: [], note: 'Guide VI.2: continuous markets have no session gaps.' };
  const detections = [];
  const emit = (bar, key, direction, extra = {}) => {
    const d = SESSION_DEFINITIONS[key];
    detections.push({ key, name: d.name, guideEntry: d.guide, engine: 'GENESIS_SESSION', family: 'SESSION', direction,
      value: direction === 'BULLISH' ? 100 : direction === 'BEARISH' ? -100 : 0, time: bar.start_ts, interpretation: 'GEOMETRIC_MATCH',
      definitionSource: d.source, ...extra, measures: Object.fromEntries(Object.entries(extra.measures ?? {}).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v])) });
  };
  if (frame === 86_400) {
    const days = (input ?? []).filter(bar => bar.session === 'DAY');
    if (days.length < G.atrPeriod + 2) return { ...base, status: 'INSUFFICIENT_SESSIONS', sessions: days.length, detections };
    const atrs = atrSeries(days, G.atrPeriod);
    const gapAt = i => (i < 1 ? 0 : days[i].low > days[i - 1].high ? 1 : days[i].high < days[i - 1].low ? -1 : 0);
    let run = 0;
    const open = [];
    for (let i = 1; i < days.length; i += 1) {
      const atr = atrs[i - 1] ?? atrs.find(Number.isFinite);
      const gap = gapAt(i), day = days[i], prev = days[i - 1];
      // Exhaustion confirmation: an earlier gap filled by a close back through it within the fill window.
      for (let k = open.length - 1; k >= 0; k -= 1) {
        const g = open[k];
        if (i - g.index > G.fillSessions) { open.splice(k, 1); continue; }
        const filled = g.direction > 0 ? day.close < g.edge : day.close > g.edge;
        if (filled) {
          if (g.extended) emit(day, 'EXHAUSTION_GAP', g.direction > 0 ? 'BEARISH' : 'BULLISH', { measures: { gapAt: days[g.index].start_ts, priorMoveAtr: g.moveAtr } });
          open.splice(k, 1);
        }
      }
      run = gap === 0 ? 0 : Math.sign(run) === gap ? run + gap : gap;
      if (!gap || !Number.isFinite(atr)) continue;
      const direction = gap > 0 ? 'BULLISH' : 'BEARISH';
      const window = days.slice(Math.max(0, i - G.rangeSessions), i);
      const rangeHigh = Math.max(...window.map(b => b.high)), rangeLow = Math.min(...window.map(b => b.low));
      const move = prev.close - days[Math.max(0, i - 1 - G.trendSessions)].close;
      const gapSize = gap > 0 ? day.low - prev.high : prev.low - day.high;
      const measures = { gapAtr: gapSize / atr, priorMoveAtr: move / atr };
      const congestion = window.length >= G.rangeSessions && rangeHigh - rangeLow <= G.congestionAtr * atr && Math.abs(move) < G.trendAtr * atr;
      if (congestion && (gap > 0 ? day.low > rangeHigh : day.high < rangeLow)) emit(day, 'BREAKAWAY_GAP', direction, { measures: { ...measures, rangeAtr: (rangeHigh - rangeLow) / atr } });
      else if (Math.sign(move) === gap && Math.abs(move) >= G.trendAtr * atr) emit(day, 'RUNAWAY_GAP', direction, { measures });
      open.push({ index: i, direction: gap, edge: gap > 0 ? prev.high : prev.low, extended: Math.sign(move) === gap && Math.abs(move) >= G.extendedAtr * atr, moveAtr: move / atr });
      // Island: an opposite gap within the island window after an earlier gap.
      for (let j = i - 1; j >= Math.max(1, i - G.islandSessions); j -= 1) {
        if (gapAt(j) === -gap) {
          const isolated = days.slice(j, i);
          const clear = gap < 0 ? Math.min(...isolated.map(b => b.low)) > day.high : Math.max(...isolated.map(b => b.high)) < day.low;
          if (clear) emit(day, 'ISLAND_REVERSAL', direction, { measures: { islandSessions: isolated.length, firstGapAt: days[j].start_ts } });
          break;
        }
      }
      if (run === -3) emit(day, 'THREE_GAP_DOWNSIDE', 'BEARISH', { measures: { consecutiveGaps: 3 } });
      // Gapping play: tight consolidation sessions immediately before the gap.
      const cons = days.slice(Math.max(0, i - G.consolidationSessions), i);
      if (cons.length === G.consolidationSessions) {
        const hi = Math.max(...cons.map(b => b.high)), lo = Math.min(...cons.map(b => b.low));
        const recent = days.slice(Math.max(0, i - G.rangeSessions), i);
        const nearHigh = hi >= Math.max(...recent.map(b => b.high)) - 0.5 * atr, nearLow = lo <= Math.min(...recent.map(b => b.low)) + 0.5 * atr;
        if (hi - lo <= G.consolidationAtr * atr && (gap > 0 ? nearHigh && day.low > hi : nearLow && day.high < lo)) emit(day, 'GAPPING_PLAY', direction, { measures: { consolidationRangeAtr: (hi - lo) / atr } });
      }
    }
    return { ...base, status: 'OK', sessions: days.length, detections };
  }
  // Opening range breakout on intraday regular-session bars (the session is read from the verified calendar).
  const bars = (input ?? []).filter(bar => bar.session !== 'EXTENDED');
  if (!bars.length || !(frame < 3600)) return { ...base, status: 'NO_INTRADAY_BARS', detections };
  let day = null, high = -Infinity, low = Infinity, rangeEnd = null, broken = false;
  for (const bar of bars) {
    const session = sessionAt(bar.start_ts * 1000);
    if (session.state !== 'REGULAR' || !session.regularOpenMs) continue;
    if (session.tradingDate !== day) { day = session.tradingDate; high = -Infinity; low = Infinity; broken = false; rangeEnd = session.regularOpenMs / 1000 + G.openingRangeMinutes * 60; }
    const end = bar.start_ts + frame;
    if (end <= rangeEnd) { high = Math.max(high, bar.high); low = Math.min(low, bar.low); continue; }
    if (broken || !Number.isFinite(high)) continue;
    if (bar.close > high || bar.close < low) {
      broken = true;
      emit(bar, 'OPENING_RANGE_BREAKOUT', bar.close > high ? 'BULLISH' : 'BEARISH', { extreme: round(bar.close > high ? low : high),
        measures: { rangeHigh: high, rangeLow: low, tradingDate: day } });
    }
  }
  return { ...base, status: 'OK', detections };
}

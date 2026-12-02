// Sweep 7: relative volume (RVOL) and volume-confirmed breakouts on each market's own closed 1-minute bars. Fixed rules:
// - RVOL = mean volume of the last 5 closed minutes / median minute volume of up to the 120 minutes before them (30 needed).
//   Equities use only the current NYSE regular session (no pre-market, no previous day), so the first 35 minutes after the
//   open have no RVOL rather than a misleading one; IEX volume is one venue's, so the ratio is IEX against IEX.
// - Surge: RVOL >= 3. Breakout: the last close beyond the high or low of the 60 minutes before it (30 needed), volume-confirmed
//   when RVOL >= 2. A gap in the last 5 minutes leaves RVOL unknown (missing volume is never treated as zero).
// Descriptive measures of what happened, not forecasts.
import { sessionAt } from './equity-session.js';

export const VOLUME = Object.freeze({ version: 'genesis-volume-signals/1', recentMinutes: 5, baselineMinutes: 120, minBaseline: 30, surge: 3,
  breakoutRvol: 2, breakoutLookback: 60, minLookback: 30 });
const V = VOLUME;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const median = values => { const s = [...values].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const none = reason => ({ rvol: null, rvolReason: reason, surge: false, breakout: null, breakoutVolumeConfirmed: false });

export function volumeSignals(input, { equity = false, nowMs = null, maxAgeMs = 3 * 60_000 } = {}) {
  let bars = (input ?? []).filter(b => b && finite(b.start_ts) && finite(b.close) && finite(b.high) && finite(b.low));
  const last = bars.at(-1);
  if (!last) return none('NO_BARS');
  // A closed market's last session is history, not current participation.
  if (nowMs !== null && nowMs - (last.start_ts + 60) * 1000 > maxAgeMs) return none('LATEST_BAR_TOO_OLD');
  if (equity) {
    const session = sessionAt(last.start_ts * 1000);
    if (session.state !== 'REGULAR') return none('SESSION_NOT_REGULAR');
    bars = bars.filter(b => { const s = sessionAt(b.start_ts * 1000); return s.state === 'REGULAR' && s.tradingDate === session.tradingDate; });
  }
  const recent = bars.slice(-V.recentMinutes);
  const contiguous = recent.length === V.recentMinutes && recent.every((b, i) => !i || b.start_ts - recent[i - 1].start_ts === 60);
  const baseline = bars.slice(-(V.recentMinutes + V.baselineMinutes), -V.recentMinutes).filter(b => finite(b.volume) && b.volume >= 0);
  let rvol = null, rvolReason = null;
  if (!contiguous || !recent.every(b => finite(b.volume))) rvolReason = 'RECENT_MINUTES_INCOMPLETE';
  else if (baseline.length < V.minBaseline) rvolReason = 'BASELINE_TOO_SHORT';
  else {
    const typical = median(baseline.map(b => b.volume));
    if (!(typical > 0)) rvolReason = 'NO_TYPICAL_VOLUME';
    else rvol = Number(((recent.reduce((n, b) => n + b.volume, 0) / V.recentMinutes) / typical).toFixed(2));
  }
  const prior = bars.slice(-(V.breakoutLookback + 1), -1);
  let breakout = null;
  if (prior.length >= V.minLookback) {
    const high = Math.max(...prior.map(b => b.high)), low = Math.min(...prior.map(b => b.low));
    breakout = last.close > high ? 'UP' : last.close < low ? 'DOWN' : null;
  }
  return { rvol, rvolReason, surge: rvol !== null && rvol >= V.surge, breakout,
    breakoutVolumeConfirmed: Boolean(breakout) && rvol !== null && rvol >= V.breakoutRvol,
    rvolBasis: equity ? 'IEX volume, this regular session: last 5 min against the median minute' : 'last 5 min against the median minute of up to 2 h' };
}

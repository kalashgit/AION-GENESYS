// The analysis request key ends with the newest candle's start time and revision, so on a short timeframe it changes about
// every bar. Dropping every overlay at that moment and redrawing them a second later (the TV flashed between the plain and
// the annotated chart on 26 Nov) is worse than briefly showing the analysis of the bar before. The previous analysis is kept
// only for the same live series and only while it is at most `maxBars` bars behind, so a failing analysis can never leave a
// silently stale chart: past that, the overlays go away.
//
// Live exchange keys: coinbase/<instrument>/<seconds>/<start_ts>/<revision>. Other keys (broker candles, fixed history
// slices) are never reused, because their identity is a revision or content hash, not a position in time.
export function reusePreviousAnalysis(previousKey, key, maxBars = 3) {
  if (!previousKey || !key || previousKey === key) return false;
  const previous = previousKey.split('/'), current = key.split('/');
  if (previous[0] !== 'coinbase' || current[0] !== 'coinbase' || previous.length !== 5 || current.length !== 5) return false;
  if (previous[1] !== current[1] || previous[2] !== current[2]) return false;
  const seconds = Number(current[2]), behind = Number(current[3]) - Number(previous[3]);
  return Number.isFinite(seconds) && seconds > 0 && Number.isFinite(behind) && behind >= 0 && behind <= maxBars * seconds;
}

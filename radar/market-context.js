const timeframes = [15, 60, 300, 900, 3600, 14400, 86400, 604800];
const unavailable = (timeframeSeconds, reason) => ({
  timeframeSeconds, status: 'UNAVAILABLE', reason, movePct: null, relativeVolume: null,
});

// Two completed buckets are the minimum for a close-to-close observation.
export function marketContext(barsByTimeframe) {
  return timeframes.map(seconds => {
    const bars = barsByTimeframe[String(seconds)];
    if (!bars) return unavailable(seconds, 'TIMEFRAME_NOT_SUPPORTED');
    const [previous, latest] = bars.filter(bar => bar.closedByLaterEvent).slice(-2);
    if (!latest) return unavailable(seconds, 'INSUFFICIENT_CLOSED_BUCKETS');
    if (latest.t - previous.t !== seconds * 1000) return unavailable(seconds, 'BUCKET_GAP');
    const movePct = (latest.c - previous.c) / previous.c * 100;
    return {
      timeframeSeconds: seconds, status: 'PROVISIONAL', movePct,
      direction: movePct > 0 ? 'UP' : movePct < 0 ? 'DOWN' : 'FLAT',
      relativeVolume: Number.isFinite(latest.v) && Number.isFinite(previous.v) && previous.v > 0
        ? latest.v / previous.v : null,
      barEndMs: latest.t + seconds * 1000, basis: 'SYNTHETIC_TRADE_LAST',
    };
  });
}

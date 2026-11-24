export const MARKET_SOURCE = 'coinbase-btc-usd';
export const NEWS_SOURCE = 'federal-reserve';
export const SOURCES = Object.freeze([
  { id: MARKET_SOURCE, name: 'Coinbase Exchange · BTC-USD', url: 'https://api.exchange.coinbase.com/products/BTC-USD/candles?granularity=60', interval_ms: 60_000 },
  { id: NEWS_SOURCE, name: 'Federal Reserve · press releases', url: 'https://www.federalreserve.gov/feeds/press_all.xml', interval_ms: 3_600_000 },
]);

export function loadConfig(env = process.env) {
  const threshold = Number(env.RADAR_THRESHOLD_PCT ?? 2);
  const resolve = Number(env.RADAR_RESOLVE_PCT ?? 1);
  const port = Number(env.RADAR_PORT ?? 8787);
  if (!Number.isFinite(threshold) || threshold <= 0 || !Number.isFinite(resolve) || resolve < 0 || resolve >= threshold) {
    throw new Error('Require RADAR_THRESHOLD_PCT > RADAR_RESOLVE_PCT >= 0');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid RADAR_PORT');
  return { threshold, resolve, port };
}

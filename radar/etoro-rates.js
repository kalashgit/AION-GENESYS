// eToro LiveRatesResponse, from the published v1 instrument rates OpenAPI.
// A local test mapping is the only accepted identity until an actual account is verified.
export const etoroFixtureInstrument = Object.freeze({
  providerInstrumentId: 900000001,
  instrument: 'BTC-USD',
  instrumentType: 'SPOT_UNDERLYING',
  currency: 'USD',
  provenance: 'OWNED_FIXTURE',
});

export function normalizeEToroFixture(payload, mapping, receivedAtMs) {
  if (mapping !== etoroFixtureInstrument || !Number.isSafeInteger(receivedAtMs) || receivedAtMs <= 0) {
    throw new Error('ETORO_IDENTITY_UNVERIFIED');
  }
  if (!Array.isArray(payload?.rates) || payload.rates.length !== 1) throw new Error('ETORO_SINGLE_RATE_REQUIRED');
  const rate = payload.rates[0];
  const { instrumentID, bid, ask, date } = rate ?? {};
  if (instrumentID !== mapping.providerInstrumentId) throw new Error('ETORO_IDENTITY_MISMATCH');
  if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask < bid) throw new Error('ETORO_BID_ASK_INVALID');
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(date)) {
    throw new Error('ETORO_SOURCE_TIMESTAMP_REQUIRED');
  }
  const eventAtMs = Date.parse(date);
  if (!Number.isSafeInteger(eventAtMs) || eventAtMs > receivedAtMs || receivedAtMs - eventAtMs > 5000) {
    throw new Error('ETORO_RATE_TIME_INVALID_OR_STALE');
  }
  return {
    schema: 'GenesisQuote/1', provider: 'ETORO', mode: 'SYNTHETIC',
    providerInstrumentId: instrumentID, instrument: mapping.instrument,
    instrumentType: mapping.instrumentType, currency: mapping.currency,
    priceBasis: 'BROKER_BID_ASK', bid, ask, eventAtMs, receivedAtMs,
    accountCostStatus: 'UNKNOWN', accountCosts: null, executionAuthority: 'NONE',
  };
}

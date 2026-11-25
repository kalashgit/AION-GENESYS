// OWNED SYNTHETIC ONLY. No provider rights or live ingestion implied.
// Issue #105: bounded causal replay reference, not a production worker.
export function replayAlpacaFixtures(events, { cutoffMs, frames = [15, 60] } = {}) {
  const symbols = new Set(['NVDA', 'AAPL', 'TSLA', 'SPY', 'QQQ']);
  const fail = code => { throw new Error(code); };
  if (!Array.isArray(events) || events.length > 5000 || !Number.isSafeInteger(cutoffMs) ||
      !Array.isArray(frames) || !frames.length || new Set(frames).size !== frames.length ||
      frames.some(f => ![15, 60].includes(f))) fail('INVALID_FIXTURE_INPUT');
  const active = new Map(), seen = new Map(), retired = new Set();
  const time = t => {
    const match = typeof t === 'string' && /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(t);
    if (!match) fail('INVALID_SOURCE_TIME');
    const sec = Date.parse(match[1] + 'Z');
    if (!Number.isSafeInteger(sec) || new Date(sec).toISOString().slice(0,19) !== match[1]) fail('INVALID_SOURCE_TIME');
    return BigInt(sec) * 1000000n + BigInt((match[2] || '').padEnd(9, '0'));
  };
  const validId = id => Number.isSafeInteger(id) && id > 0;
  const validPrice = p => typeof p === 'number' && Number.isFinite(p) && p > 0;
  const validSize = s => Number.isSafeInteger(s) && s > 0;
  const validConditions = c => Array.isArray(c) && c.length <= 8 && c.every(x => typeof x === 'string' && x.length === 1);
  // Deliberately narrow fixture condition policy, NOT an exchange-authoritative condition table.
  const eligible = c => c.length === 1 && c[0] === '@';
  const key = (m, id) => JSON.stringify([m.S,m.x,m.z,m.t.slice(0,10),id]);
  const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
  let lastReceipt = -Infinity;
  for (const entry of events) {
    if (!entry || entry.source !== 'OWNED_SYNTHETIC' || !Number.isSafeInteger(entry.receivedMs) ||
        entry.receivedMs < lastReceipt) fail('INVALID_FIXTURE_RECEIPT');
    lastReceipt = entry.receivedMs;
    if (entry.receivedMs > cutoffMs) break;
    const m = entry.message;
    if (!m || !symbols.has(m.S) || m.x !== 'V' || !['A','B','C'].includes(m.z) ||
        !['t','c','x'].includes(m.T)) fail('INVALID_FIXTURE_MESSAGE');
    const ns = time(m.t);
    if (ns > BigInt(entry.receivedMs) * 1000000n) fail('FUTURE_SOURCE_TIME');
    if (m.T === 't') {
      if (!validId(m.i) || !validPrice(m.p) || !validSize(m.s) || !validConditions(m.c)) fail('INVALID_TRADE');
      const id = key(m,m.i), fingerprint = [m.t,m.p,m.s,m.c];
      if (seen.has(id)) {
        if (!same(seen.get(id),fingerprint)) fail('CONFLICTING_TRADE_ID');
        continue;
      }
      if (retired.has(id)) fail('RETIRED_TRADE_ID');
      seen.set(id,fingerprint);
      active.set(id,{symbol:m.S,ns,t:m.t,price:m.p,size:m.s,conditions:m.c,id});
    } else if (m.T === 'c') {
      if (!validId(m.oi) || !validId(m.ci) || m.oi === m.ci || !validPrice(m.op) || !validPrice(m.cp) ||
          !validSize(m.os) || !validSize(m.cs) || !validConditions(m.oc) || !validConditions(m.cc)) fail('INVALID_CORRECTION');
      const oldId = key(m,m.oi), newId = key(m,m.ci);
      const signature = [m.T,oldId,newId,m.t,m.op,m.os,m.oc,m.cp,m.cs,m.cc];
      const correctionKey = JSON.stringify(['correction',oldId,newId]);
      if (seen.has(correctionKey)) {
        if (!same(seen.get(correctionKey),signature)) fail('CONFLICTING_CORRECTION');
        continue;
      }
      const old = active.get(oldId);
      if (!old || !same([old.price,old.size,old.conditions],[m.op,m.os,m.oc]) ||
          seen.has(newId) || retired.has(newId) || ns < old.ns) fail('UNRESOLVED_CORRECTION');
      seen.set(correctionKey,signature);
      seen.set(newId,[old.t,m.cp,m.cs,m.cc]);
      active.delete(oldId);
      retired.add(oldId);
      active.set(newId,{...old,id:newId,price:m.cp,size:m.cs,conditions:m.cc});
    } else {
      if (!validId(m.i) || !validPrice(m.p) || !validSize(m.s) || !['C','E'].includes(m.a)) fail('INVALID_CANCEL');
      const id = key(m,m.i), cancelKey = JSON.stringify(['cancel',id]);
      const signature = [m.a,m.t,m.p,m.s];
      if (seen.has(cancelKey)) {
        if (!same(seen.get(cancelKey),signature)) fail('CONFLICTING_CANCEL');
        continue;
      }
      const old = active.get(id);
      if (!old || old.price !== m.p || old.size !== m.s || ns < old.ns) fail('UNRESOLVED_CANCEL');
      seen.set(cancelKey,signature);
      active.delete(id);
      retired.add(id);
    }
  }
  const buckets = new Map();
  const ordered = [...active.values()].filter(t => eligible(t.conditions)).sort((a,b) =>
    a.ns < b.ns ? -1 : a.ns > b.ns ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  for (const trade of ordered) {
    for (const frame of frames) {
      const width = BigInt(frame) * 1000000000n;
      const startMs = Number(trade.ns / width * width / 1000000n);
      const id = JSON.stringify([trade.symbol,frame,startMs]);
      const b = buckets.get(id) || {symbol:trade.symbol,frame,startMs,open:trade.price,high:trade.price,
        low:trade.price,close:trade.price,volume:0,count:0,quality:'OWNED_SYNTHETIC_PROVISIONAL',
        feed:'FIXTURE_IMITATING_ALPACA_IEX',basis:'TRADE_LAST',coverageComplete:false};
      b.high = Math.max(b.high,trade.price);
      b.low = Math.min(b.low,trade.price);
      b.close = trade.price;
      b.volume += trade.size;
      if (!Number.isSafeInteger(b.volume)) fail('VOLUME_OVERFLOW');
      b.count++;
      buckets.set(id,b);
    }
  }
  return [...buckets.values()].sort((a,b) => a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 :
    a.frame-b.frame || a.startMs-b.startMs);
}

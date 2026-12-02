// iPhone notifications (founder decision, 1 Dec 2026): Genesis corner alerts are relayed to the founder's iPhone (and from
// there to the Kepler S25, which mirrors iPhone notifications) through ntfy: the free iOS app subscribed to a random,
// secret topic on a relay server (default https://ntfy.sh, a public third-party service).
//
// What leaves the TV is built here from the alert's key, never from its text: 'minimal' (default) says only which corner
// has an alert; 'named' adds the market symbol and a fixed label ("BTC-USD · spread widening"). Never a price, a number,
// account, journal or position data. At most 6 notifications an hour (critical ones too), the same alert at most once in
// 30 minutes. Each attempt is recorded as PUSH_DELIVERY evidence without its text.
import { appendEvidence } from './evidence.js';
import { transaction } from './store.js';

export const PUSH = Object.freeze({ version: 'genesis-push/1', perHour: 6, repeatMs: 30 * 60_000, timeoutMs: 8000 });
const P = PUSH;
const ZONE = { market: 'Market', catalyst: 'Catalyst', risk: 'Risk', system: 'System' };
const LABELS = [
  [/^spread:(.+)$/, 'spread widening'], [/^etoro-spread:(.+)$/, 'eToro spread widening'], [/^absorb:(.+)$/, 'absorption'],
  [/^macro:(.+)$/, 'unusual macro move'], [/^regime:(.+)$/, 'volatility regime'], [/^release:([^:]{1,80}):\d+$/, 'release soon', true],
  [/^volume:(.+)$/, 'volume surge'], [/^breakout:(.+)$/, 'volume-confirmed breakout'],
  [/^news:.+$/, 'Tier-1 official release'], [/^tilt$/, 'your tilt limit'], [/^feed$/, 'feed stale'], [/^connection$/, 'Genesis unreachable'],
];
const SYMBOL = /^[A-Z0-9][A-Z0-9.-]{0,19}$/;

// The notification text, from the key only (the release title is the official schedule's public title).
export function pushText({ zone, key }, detail = 'minimal') {
  const corner = ZONE[zone];
  if (!corner) return null;
  if (detail !== 'named') return `${corner} alert on the TV`;
  for (const [re, label, title] of LABELS) {
    const m = re.exec(String(key ?? ''));
    if (!m) continue;
    const subject = m[1] && (title ? m[1].replace(/[^\w &+().-]/g, '').slice(0, 60) : SYMBOL.test(m[1]) ? m[1] : null);
    return subject ? (title ? `${corner} · ${label}: ${subject}` : `${corner} · ${subject} · ${label}`) : `${corner} · ${label}`;
  }
  return `${corner} alert on the TV`;
}

export function readNotifyConfig(env = process.env) {
  const topic = env.GENESIS_NOTIFY_TOPIC ?? '';
  let server = env.GENESIS_NOTIFY_URL || 'https://ntfy.sh';
  try { const u = new URL(server); if (u.protocol !== 'https:' || u.pathname !== '/' || u.search) server = null; else server = u.origin; } catch { server = null; }
  return { enabled: /^[A-Za-z0-9_-]{20,64}$/.test(topic) && Boolean(server), topic, server, detail: env.GENESIS_NOTIFY_DETAIL === 'named' ? 'named' : 'minimal',
    problem: !topic ? 'NOT_CONFIGURED' : !/^[A-Za-z0-9_-]{20,64}$/.test(topic) ? 'TOPIC_INVALID' : !server ? 'SERVER_NOT_HTTPS_ORIGIN' : null };
}

export function createNotifier({ db = null, config = readNotifyConfig(), fetchImpl = fetch, clock = Date.now } = {}) {
  const sent = [], lastByKey = new Map();
  const status = { enabled: config.enabled, detail: config.detail, server: config.server, problem: config.problem, sent: 0, skipped: 0, failed: 0, lastError: null, lastSentAt: null };
  const record = (outcome, zone, level, nowMs) => {
    if (!db) return;
    const at = new Date(nowMs).toISOString();
    try {
      transaction(db, () => appendEvidence(db, { kind: 'PUSH_DELIVERY', source: 'genesis-push', key: [at, zone, outcome, Math.random().toString(36).slice(2, 8)],
        receivedAt: at, processedAt: at, producerVersion: P.version, rightsProfile: 'founder-private-record/1',
        body: { destination: 'ntfy', detail: config.detail, zone, level, outcome } }));
    } catch { /* a receipt failure never blocks the alert on screen */ }
  };
  async function deliver(text, priority, tags) {
    const response = await fetchImpl(`${config.server}/${config.topic}`, { method: 'POST', body: text,
      headers: { Title: 'Genesis', Priority: String(priority), Tags: tags }, signal: AbortSignal.timeout(P.timeoutMs) });
    if (!response.ok) throw new Error(`HTTP_${response.status}`);
  }
  return {
    status: () => ({ ...status, sentLastHour: sent.filter(t => t > clock() - 3_600_000).length, perHour: P.perHour }),
    async notify(alert) {
      const nowMs = clock();
      const level = alert?.level === 'critical' ? 'critical' : alert?.level === 'warn' ? 'warn' : null;
      const text = pushText(alert ?? {}, config.detail);
      if (!config.enabled) return { outcome: 'NOT_CONFIGURED' };
      if (!level || !text) return { outcome: 'NOT_PUSHED_LEVEL' };
      const key = `${alert.zone}|${alert.key}`;
      if (nowMs - (lastByKey.get(key) ?? -Infinity) < P.repeatMs) { status.skipped += 1; return { outcome: 'REPEAT_SUPPRESSED' }; }
      while (sent.length && sent[0] <= nowMs - 3_600_000) sent.shift();
      if (sent.length >= P.perHour) { status.skipped += 1; record('HOURLY_CAP', alert.zone, level, nowMs); return { outcome: 'HOURLY_CAP' }; }
      lastByKey.set(key, nowMs);
      try {
        await deliver(text, level === 'critical' ? 5 : 4, level === 'critical' ? 'rotating_light' : 'bell');
        sent.push(nowMs); status.sent += 1; status.lastSentAt = new Date(nowMs).toISOString();
        record('SENT', alert.zone, level, nowMs);
        return { outcome: 'SENT', text };
      } catch (error) {
        status.failed += 1; status.lastError = String(error.message).slice(0, 80);
        record('FAILED', alert.zone, level, nowMs);
        return { outcome: 'FAILED' };
      }
    },
    async test() {
      if (!config.enabled) return { outcome: 'NOT_CONFIGURED', problem: config.problem };
      try { await deliver('Genesis test notification: alerts will arrive like this.', 3, 'white_check_mark'); record('TEST_SENT', 'system', 'info', clock()); return { outcome: 'SENT' }; }
      catch (error) { status.lastError = String(error.message).slice(0, 80); return { outcome: 'FAILED', error: status.lastError }; }
    },
  };
}

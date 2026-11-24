import { appendEvidence } from './evidence.js';
import { providerRights } from './provider-rights.js';
import { hash } from './store.js';

const sourceId = 'bls-calendar';
const version = 'BLSEconomicCalendar/1';
const rightsProfile = 'bls-public-calendar/1';
const day = 86_400_000;
const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset',
});

function easternTime(value) {
  const match = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)$/.exec(value);
  if (!match) return null;
  const [year, month, dayOfMonth, hour, minute, second] = match.slice(1).map(Number);
  const nominal = Date.UTC(year, month - 1, dayOfMonth, hour, minute, second);
  const offset = timestamp => {
    const name = formatter.formatToParts(timestamp).find(part => part.type === 'timeZoneName')?.value;
    const gmt = /^GMT([+-])(\d\d):(\d\d)$/.exec(name);
    if (!gmt) throw new Error('Calendar time zone could not be resolved');
    return (gmt[1] === '-' ? -1 : 1) * (Number(gmt[2]) * 60 + Number(gmt[3])) * 60_000;
  };
  const candidate = nominal - offset(nominal - offset(nominal));
  const zoneParts = Object.fromEntries(formatter.formatToParts(candidate).map(part => [part.type, part.value]));
  const verified = [zoneParts.year, zoneParts.month, zoneParts.day, zoneParts.hour, zoneParts.minute, zoneParts.second]
    .join('');
  return verified === match.slice(1).join('') ? candidate : null;
}

export function parseBlsCalendar(text, receivedMs) {
  if (!text.startsWith('BEGIN:VCALENDAR') || !text.trimEnd().endsWith('END:VCALENDAR')) throw new Error('Invalid BLS calendar');
  const normalized = text.replace(/\r?\n[ \t]/g, '').replace(/\r\n/g, '\n');
  const events = new Map();
  for (const match of normalized.matchAll(/BEGIN:VEVENT\n([\s\S]*?)\nEND:VEVENT/g)) {
    const section = match[1];
    const id = /^UID:([a-f\d-]{36})$/im.exec(section)?.[1];
    const stamp = /^DTSTART;TZID=US-Eastern:(.+)$/m.exec(section)?.[1];
    const title = /^SUMMARY:(.+)$/m.exec(section)?.[1]?.replace(/\\([,;\\])/g, '$1').trim();
    if (!id || !title || title.length > 200 || !stamp) continue;
    const scheduled = easternTime(stamp);
    if (scheduled === null || scheduled < receivedMs - day || scheduled > receivedMs + 90 * day) continue;
    const event = { id, title, scheduledAt: new Date(scheduled).toISOString(), status: /^STATUS:CANCELLED$/mi.test(section) ? 'CANCELLED' : 'SCHEDULED' };
    if (events.has(id) && JSON.stringify(events.get(id)) !== JSON.stringify(event)) throw new Error('Conflicting calendar identity');
    events.set(id, event);
  }
  return [...events.values()].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.id.localeCompare(b.id));
}

export const blsCalendarSource = {
  id: sourceId,
  kind: 'calendar',
  name: 'Bureau of Labor Statistics · release schedule',
  url: 'https://www.bls.gov/schedule/news_release/bls.ics',
  interval_ms: 900_000,
  userAgent: 'Genesis Terminal economic calendar reader',
  parse: parseBlsCalendar,
  ingest(db, events, receivedAt) {
    if (!providerRights(sourceId, 'retain').allowed || !providerRights(sourceId, 'derive').allowed) throw new Error('RIGHTS_BLOCKED');
    const contentHash = hash(JSON.stringify(events));
    const previous = db.prepare(`SELECT id,body FROM evidence WHERE kind='ECONOMIC_CALENDAR' AND source_id=?
      ORDER BY first_known_at DESC, rowid DESC LIMIT 1`).get(sourceId);
    const old = previous && JSON.parse(previous.body);
    if (old?.contentHash === contentHash) return { inserted: 0, dataAt: receivedAt };
    const revision = (old?.revision ?? 0) + 1;
    appendEvidence(db, { kind: 'ECONOMIC_CALENDAR', source: sourceId, key: revision, receivedAt,
      processedAt: receivedAt, producerVersion: version, rightsProfile, lineage: previous ? [previous.id] : [],
      body: { revision, contentHash, events, publisher: 'U.S. Bureau of Labor Statistics',
        sourceUrl: blsCalendarSource.url, rightsUrl: 'https://www.bls.gov/bls/linksite.htm' } });
    return { inserted: events.length, dataAt: receivedAt };
  },
};

export function projectBlsCalendar(db, cutoff) {
  if (!providerRights(sourceId, 'private_display').allowed) return null;
  const row = db.prepare(`SELECT body, first_known_at FROM evidence WHERE kind='ECONOMIC_CALENDAR' AND source_id=?
    AND first_known_at <= ? AND processed_at <= ? ORDER BY first_known_at DESC,rowid DESC LIMIT 1`)
    .get(sourceId, cutoff, cutoff);
  if (!row) return null;
  const { events, revision, sourceUrl, publisher } = JSON.parse(row.body);
  return { revision, sourceUrl, publisher, knownAt: row.first_known_at,
    events: events.filter(event => event.scheduledAt >= cutoff).slice(0, 30) };
}

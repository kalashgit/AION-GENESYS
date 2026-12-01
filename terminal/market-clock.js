// Session and event clock for the Radar cockpit: exchange sessions in their own time zones (DST from the runtime's IANA data)
// and the next scheduled official releases. Pure functions; the cockpit renders them once a second.
//
// Only New York uses a holiday and early-close calendar (NYSE, 2026-2027). London, Tokyo and Sydney show regular weekday
// hours and say that holidays are not checked: an exchange holiday there would show OPEN, so the label carries that limit.
import { SESSION_CALENDAR } from '../radar/equity-session.js';
import { FOMC_SCHEDULE } from './fomc-schedule.js';

export const EXCHANGES = Object.freeze([
  Object.freeze({ id: 'NYSE', label: 'New York', tz: 'America/New_York', open: 9 * 60 + 30, close: 16 * 60, holidays: 'NYSE' }),
  Object.freeze({ id: 'LSE', label: 'London', tz: 'Europe/London', open: 8 * 60, close: 16 * 60 + 30, holidays: null }),
  Object.freeze({ id: 'TSE', label: 'Tokyo', tz: 'Asia/Tokyo', open: 9 * 60, close: 15 * 60 + 30, lunch: Object.freeze([11 * 60 + 30, 12 * 60 + 30]), holidays: null }),
  Object.freeze({ id: 'ASX', label: 'Sydney', tz: 'Australia/Sydney', open: 10 * 60, close: 16 * 60, holidays: null }),
]);
const DAY = 86_400_000;

const formatters = new Map();
export function zoneParts(tz, ms) {
  let formatter = formatters.get(tz);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
    formatters.set(tz, formatter);
  }
  const p = Object.fromEntries(formatter.formatToParts(new Date(ms)).map(part => [part.type, part.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, weekday: p.weekday, minutes: Number(p.hour) * 60 + Number(p.minute), seconds: Number(p.second) };
}

const dayNumber = date => { const [y, m, d] = date.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
const addDays = (date, days) => new Date((dayNumber(date) + days) * DAY).toISOString().slice(0, 10);

// Epoch milliseconds of a wall-clock time on a calendar date in a zone (guess, then correct by the observed offset).
export function zonedToUtc(tz, date, minutes) {
  let guess = dayNumber(date) * DAY + minutes * 60_000;
  for (let i = 0; i < 4; i += 1) {
    const p = zoneParts(tz, guess);
    const delta = ((dayNumber(p.date) - dayNumber(date)) * 1440 + p.minutes - minutes) * 60_000;
    if (delta === 0) return guess;
    guess -= delta;
  }
  return guess;
}

function tradingDay(exchange, date, weekday) {
  if (weekday === 'Sat' || weekday === 'Sun') return { trading: false, reason: 'WEEKEND' };
  if (exchange.holidays === 'NYSE') {
    const year = Number(date.slice(0, 4));
    if (!SESSION_CALENDAR.years.has(year)) return { trading: true, close: exchange.close, checked: false };
    if (SESSION_CALENDAR.holidays.has(date)) return { trading: false, reason: 'HOLIDAY' };
    return { trading: true, close: SESSION_CALENDAR.earlyCloses.get(date) ?? exchange.close, checked: true, earlyClose: SESSION_CALENDAR.earlyCloses.has(date) };
  }
  return { trading: true, close: exchange.close, checked: false };
}
const weekdayOf = date => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(dayNumber(date) * DAY).getUTCDay()];

// State now and the time of the next change: OPEN (closesAtMs), LUNCH (reopensAtMs) or CLOSED (opensAtMs).
export function exchangeState(exchange, nowMs) {
  const now = zoneParts(exchange.tz, nowMs);
  const today = tradingDay(exchange, now.date, now.weekday);
  const base = { id: exchange.id, label: exchange.label, tz: exchange.tz, holidaysChecked: exchange.holidays === 'NYSE' && today.checked !== false };
  if (today.trading && now.minutes >= exchange.open && now.minutes < today.close) {
    if (exchange.lunch && now.minutes >= exchange.lunch[0] && now.minutes < exchange.lunch[1]) {
      return { ...base, state: 'LUNCH', atMs: zonedToUtc(exchange.tz, now.date, exchange.lunch[1]) };
    }
    const closesAt = exchange.lunch && now.minutes < exchange.lunch[0] ? exchange.lunch[0] : today.close;
    return { ...base, state: 'OPEN', atMs: zonedToUtc(exchange.tz, now.date, closesAt), earlyClose: Boolean(today.earlyClose), closesFor: closesAt === today.close ? 'CLOSE' : 'LUNCH' };
  }
  for (let offset = today.trading && now.minutes < exchange.open ? 0 : 1; offset <= 10; offset += 1) {
    const date = addDays(now.date, offset);
    const day = tradingDay(exchange, date, weekdayOf(date));
    if (day.trading) return { ...base, state: 'CLOSED', reason: today.trading ? 'OUTSIDE_HOURS' : today.reason, atMs: zonedToUtc(exchange.tz, date, exchange.open) };
  }
  return { ...base, state: 'UNKNOWN', atMs: null };
}

// Scheduled official releases after nowMs: the BLS schedule Genesis already stores plus FOMC statements.
export function nextReleases(calendar, nowMs, { limit = 3 } = {}) {
  const bls = (calendar?.events ?? []).filter(event => event.status === 'SCHEDULED' && Number.isFinite(Date.parse(event.scheduledAt)))
    .map(event => ({ title: event.title, atMs: Date.parse(event.scheduledAt), source: calendar.publisher ?? 'BLS', sourceUrl: calendar.sourceUrl ?? null, timeBasis: 'OFFICIAL_SCHEDULE' }));
  const fomc = FOMC_SCHEDULE.meetings.map(([, decision, notes]) => ({
    title: `FOMC statement${notes.sep ? ' + projections' : ''}${notes.label ? ` (${notes.label})` : ''}`,
    atMs: zonedToUtc('America/New_York', decision, FOMC_SCHEDULE.statementMinutesEastern), source: 'Federal Reserve', sourceUrl: FOMC_SCHEDULE.source,
    timeBasis: FOMC_SCHEDULE.statementTimeBasis }));
  return [...bls, ...fomc].filter(item => item.atMs > nowMs).sort((a, b) => a.atMs - b.atMs).slice(0, limit);
}

const pad = value => String(value).padStart(2, '0');
export function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86_400), h = Math.floor((total % 86_400) / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return `${days ? `${days}d ` : ''}${pad(h)}:${pad(m)}:${pad(s)}`;
}
export function formatIn(ms) {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes >= 2 * 1440) return `${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h`;
  if (minutes >= 60) return `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}m`;
  return `${minutes}m`;
}

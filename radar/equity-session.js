// US equity session state for provider-neutral labels (issue #105). Source: NYSE "Holidays & Trading Hours"
// (https://www.nyse.com/markets/hours-calendars) and the NYSE Group 2026-2028 holiday and early-closings notice
// (ICE press release, December 2025). Years outside the table, or a runtime without IANA time-zone data, give
// UNKNOWN rather than a guess. Extended hours are labelled but venue coverage there is never assumed.
export const SESSION_CALENDAR = Object.freeze({
  version: 'nyse-calendar/2026-2027',
  source: 'https://www.nyse.com/markets/hours-calendars',
  holidays: new Set([
    '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25',
    '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
  ]),
  earlyCloses: new Map([['2026-11-27', 13 * 60], ['2026-12-24', 13 * 60], ['2027-11-26', 13 * 60]]),
  years: new Set([2026, 2027]),
  regularOpen: 9 * 60 + 30, regularClose: 16 * 60, extendedOpen: 4 * 60, extendedClose: 20 * 60,
});
const C = SESSION_CALENDAR;
let formatter = null;
try {
  formatter = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'short' });
} catch { formatter = null; }

// Eastern-time calendar parts for an epoch instant; null when the runtime cannot resolve the zone.
// The parts have minute resolution and UTC offsets change only on whole minutes, so results are memoised per UTC
// minute (exact, not an approximation). Intl formatting dominated the bar engine's cost on the founder's ARMv7 TV.
const partsCache = new Map();
export function easternParts(ms) {
  if (!formatter || !Number.isFinite(ms)) return null;
  const minuteKey = Math.floor(ms / 60_000);
  const cached = partsCache.get(minuteKey);
  if (cached !== undefined) return cached;
  const parts = Object.fromEntries(formatter.formatToParts(new Date(minuteKey * 60_000)).map(p => [p.type, p.value]));
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  const value = !parts.year || !Number.isFinite(minutes) ? null
    : Object.freeze({ date: `${parts.year}-${parts.month}-${parts.day}`, year: Number(parts.year), minutes, weekday: parts.weekday });
  if (partsCache.size >= 4096) partsCache.clear();
  partsCache.set(minuteKey, value);
  return value;
}

// Self-check: a known winter and summer instant must map to EST (UTC-5) and EDT (UTC-4).
export const timeZoneVerified = (() => {
  const winter = easternParts(Date.UTC(2026, 0, 5, 14, 30)), summer = easternParts(Date.UTC(2026, 6, 6, 13, 30));
  return Boolean(winter && summer && winter.minutes === 9 * 60 + 30 && summer.minutes === 9 * 60 + 30);
})();

// Epoch milliseconds for an Eastern wall-clock time on an Eastern date (handles DST by checking the offset).
// Memoised per (date, minutes): the result is a pure function of the calendar inputs.
const utcCache = new Map();
export function easternToUtc(date, minutes) {
  const cacheKey = `${date}|${minutes}`;
  if (utcCache.has(cacheKey)) return utcCache.get(cacheKey);
  const value = easternToUtcUncached(date, minutes);
  if (utcCache.size >= 4096) utcCache.clear();
  utcCache.set(cacheKey, value);
  return value;
}
function easternToUtcUncached(date, minutes) {
  const [y, m, d] = date.split('-').map(Number);
  let guess = Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60) + 5 * 3_600_000;
  for (let i = 0; i < 3; i += 1) {
    const parts = easternParts(guess);
    if (!parts) return null;
    const dayShift = parts.date === date ? 0 : parts.date < date ? 1440 : -1440;
    const delta = (minutes - parts.minutes + dayShift) * 60_000;
    if (delta === 0) return guess;
    guess += delta;
  }
  return guess;
}

export function sessionAt(ms) {
  const parts = timeZoneVerified ? easternParts(ms) : null;
  if (!parts) return { state: 'UNKNOWN', reason: 'TIME_ZONE_DATA_UNAVAILABLE', calendar: C.version };
  const base = { tradingDate: parts.date, calendar: C.version };
  if (!C.years.has(parts.year)) return { ...base, state: 'UNKNOWN', reason: 'YEAR_NOT_IN_CALENDAR' };
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return { ...base, state: 'CLOSED', reason: 'WEEKEND' };
  if (C.holidays.has(parts.date)) return { ...base, state: 'CLOSED', reason: 'HOLIDAY' };
  const close = C.earlyCloses.get(parts.date) ?? C.regularClose;
  const bounds = { regularOpenMs: easternToUtc(parts.date, C.regularOpen), regularCloseMs: easternToUtc(parts.date, close), earlyClose: close !== C.regularClose };
  if (parts.minutes >= C.regularOpen && parts.minutes < close) return { ...base, ...bounds, state: 'REGULAR', reason: bounds.earlyClose ? 'EARLY_CLOSE_DAY' : null };
  if (parts.minutes >= C.extendedOpen && parts.minutes < C.extendedClose) return { ...base, ...bounds, state: 'EXTENDED', reason: 'OUTSIDE_REGULAR_HOURS' };
  return { ...base, ...bounds, state: 'CLOSED', reason: 'OVERNIGHT' };
}

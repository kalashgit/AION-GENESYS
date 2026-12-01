// FOMC meeting schedule as published by the Board of Governors (official calendar page), for the release countdown.
// Copied, not inferred: retrieved 1 December 2026 from the page last updated 18 November 2026. The calendar page does not
// state the statement time; the countdown uses the Fed's usual 2:00 p.m. Eastern statement time and labels it as such.
// The Fed notes that each date is tentative until confirmed at the preceding meeting. Update this file from the page,
// never from memory; past meetings are kept for audit.
export const FOMC_SCHEDULE = Object.freeze({
  version: 'fomc-calendar/2026-11-18',
  source: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
  retrievedAt: '2026-12-01',
  pageLastUpdate: '2026-11-18',
  statementMinutesEastern: 14 * 60,
  statementTimeBasis: 'USUAL_TIME_NOT_ON_CALENDAR_PAGE',
  note: 'Each meeting date is tentative until confirmed at the meeting immediately preceding it (Federal Reserve).',
  // [first day, decision day, notes]; sep = meeting associated with a Summary of Economic Projections.
  meetings: Object.freeze([
    ['2026-01-27', '2026-01-28', {}], ['2026-03-17', '2026-03-18', { sep: true }], ['2026-04-28', '2026-04-29', {}],
    ['2026-06-16', '2026-06-17', { sep: true }], ['2026-07-28', '2026-07-29', {}], ['2026-09-15', '2026-09-16', { sep: true }],
    ['2026-10-27', '2026-10-28', {}], ['2026-12-08', '2026-12-09', { sep: true }],
    ['2027-01-26', '2027-01-27', {}], ['2027-03-16', '2027-03-17', {}], ['2027-04-27', '2027-04-28', {}],
    ['2027-06-08', '2027-06-09', {}], ['2027-07-27', '2027-07-28', {}], ['2027-09-14', '2027-09-15', {}],
    ['2027-10-26', '2027-10-27', { label: 'Monetary Policy Strategy Meeting' }], ['2027-11-16', '2027-11-17', {}],
  ].map(row => Object.freeze(row))),
});

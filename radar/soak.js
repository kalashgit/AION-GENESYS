// S09.07 / S08.04 / I07.08 groundwork: continuity analysis for a prospective, version-pinned soak. It measures and never passes anything:
// 'QUALIFYING_UNINTERRUPTED' only says the observed window met the duration, pinning and continuity rules; the gate also needs independent
// review, the replay and fault suites and the comparisons. An interrupted run is never spliced: any restart or commit change disqualifies it.
export const SOAK = Object.freeze({ version: 'genesis-soak/1', minHours: 72, maxPollGapMs: 120_000, minOkShare: 0.98 });
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = (value, digits = 3) => (finite(value) ? Number(value.toFixed(digits)) : null);

// polls: [{ source, status, atMs }] inside the window; restartsAtMs: process start times from the Genesis log; gaps: stored coverage gaps.
export function analyzeSoak({ pinned, nowMs, currentCommit, polls = [], restartsAtMs = [], coverageGaps = 0, dbBytesNow = null, rules = SOAK }) {
  const hours = (nowMs - pinned.startedAtMs) / 3_600_000;
  const bySource = new Map();
  for (const poll of [...polls].filter(p => p.atMs >= pinned.startedAtMs && p.atMs <= nowMs).sort((a, b) => a.atMs - b.atMs)) {
    if (!bySource.has(poll.source)) bySource.set(poll.source, []);
    bySource.get(poll.source).push(poll);
  }
  const sources = [...bySource.entries()].map(([source, list]) => {
    let maxGap = Math.max(list[0].atMs - pinned.startedAtMs, nowMs - list.at(-1).atMs), worstRun = 0, run = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (i) maxGap = Math.max(maxGap, list[i].atMs - list[i - 1].atMs);
      run = list[i].status === 'ok' ? 0 : run + 1; worstRun = Math.max(worstRun, run);
    }
    return { source, polls: list.length, okShare: round(list.filter(p => p.status === 'ok').length / list.length), maxGapMs: maxGap, longestNotOkRun: worstRun };
  }).sort((a, b) => a.source.localeCompare(b.source));
  const restarts = restartsAtMs.filter(ms => ms > pinned.startedAtMs && ms <= nowMs).length;
  const reasons = [];
  if (hours < rules.minHours) reasons.push(`DURATION_${round(hours, 1)}H_OF_${rules.minHours}H`);
  if (restarts) reasons.push(`PROCESS_RESTARTED_${restarts}X`);
  if (currentCommit !== pinned.commit) reasons.push('COMMIT_CHANGED');
  if (!sources.length) reasons.push('NO_SOURCE_POLLS');
  for (const s of sources) {
    if (s.maxGapMs > rules.maxPollGapMs) reasons.push(`GAP_${s.source}_${Math.round(s.maxGapMs / 1000)}S`);
    if (s.okShare < rules.minOkShare) reasons.push(`OK_SHARE_${s.source}_${s.okShare}`);
  }
  const growth = finite(dbBytesNow) && finite(pinned.dbBytes) && hours > 0 ? (dbBytesNow - pinned.dbBytes) / 1_048_576 / hours : null;
  return { model: rules.version, pinnedCommit: pinned.commit, startedAt: new Date(pinned.startedAtMs).toISOString(), observedHours: round(hours, 2),
    restarts, commitUnchanged: currentCommit === pinned.commit, coverageGaps, sources, databaseGrowthMiBPerHour: round(growth, 2),
    projectedHoursTo256MiB: finite(growth) && growth > 0.01 && finite(dbBytesNow) ? round((256 - dbBytesNow / 1_048_576) / growth, 1) : null,
    verdict: reasons.length ? 'NOT_QUALIFYING' : 'QUALIFYING_UNINTERRUPTED', reasons,
    note: 'Measures continuity only. Not a pass: independent review, the replay and fault suites and the labelled comparisons are separate requirements, and an interrupted run is never spliced.' };
}

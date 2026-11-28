// S07.08 / S09.05 / S09.09 / I07: the evaluation harness for alert quality, ready for an independent reviewer's labels.
//
// This computes metrics; it decides nothing. The label rules, matching windows, burden policy, margin and primary metric are
// PROPOSED in docs/omega/EVALUATION-PROTOCOL.md and only the founder or the designated independent reviewer can freeze them. The
// harness refuses labels that do not name an independent reviewer and a freeze time, and stamps every report with the protocol it
// used, so a result can never be retuned silently. Denominators and uncertainty are always reported; a missing or thin sample is
// reported as such, never rounded into a pass.
import { wilson } from './pattern-outcomes.js';

export const PROTOCOL_DEFAULTS = Object.freeze({
  version: 'genesis-evaluation-protocol/1-PROPOSED',
  matchBeforeMs: 5 * 60_000,       // an alert up to 5 min before the labelled onset still counts (labels are approximate)
  matchAfterMs: 30 * 60_000,       // an alert up to 30 min after onset counts as a detection
  burdenCapPerInstrumentDay: 6,    // matched alert burden: at most this many alerts per instrument per UTC day
  nonInferiorityMarginPoints: 10,  // recall may be at most 10 percentage points below the comparator (proposal)
  primaryMetric: 'EVENT_RECALL_AT_MATCHED_BURDEN',
  minEvents: 30,                   // below this the result is reported as inconclusive
});
const P = PROTOCOL_DEFAULTS;
const AGENT_NAMES = /^(claude|codex|gpt|agent|assistant|ai|bot|genesis|unknown)$/i;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = (value, digits = 4) => (finite(value) ? Number(value.toFixed(digits)) : null);
const dayOf = ms => new Date(ms).toISOString().slice(0, 10);

// Labels: { protocol, reviewer, frozenAt, window: { fromMs, toMs }, events: [{ id, instrument, onsetMs, kind?, direction? }] }
export function validateLabels(labels) {
  const problems = [];
  if (!labels || typeof labels !== 'object') return { ok: false, problems: ['LABELS_MISSING'] };
  if (typeof labels.reviewer !== 'string' || !labels.reviewer.trim() || AGENT_NAMES.test(labels.reviewer.trim())) problems.push('REVIEWER_NOT_INDEPENDENT_HUMAN');
  if (!finite(Date.parse(labels.frozenAt))) problems.push('FROZEN_AT_MISSING');
  const from = labels.window?.fromMs, to = labels.window?.toMs;
  if (!finite(from) || !finite(to) || to <= from) problems.push('WINDOW_INVALID');
  if (finite(Date.parse(labels.frozenAt)) && finite(from) && Date.parse(labels.frozenAt) > from) problems.push('LABELS_FROZEN_AFTER_WINDOW_START');
  const ids = new Set();
  for (const event of labels.events ?? []) {
    if (typeof event.id !== 'string' || ids.has(event.id)) problems.push(`EVENT_ID_INVALID:${event.id}`);
    ids.add(event.id);
    if (typeof event.instrument !== 'string' || !finite(event.onsetMs)) problems.push(`EVENT_FIELDS_INVALID:${event.id}`);
    else if (finite(from) && (event.onsetMs < from || event.onsetMs > to)) problems.push(`EVENT_OUTSIDE_WINDOW:${event.id}`);
  }
  if (!Array.isArray(labels.events) || !labels.events.length) problems.push('NO_EVENTS');
  return { ok: problems.length === 0, problems };
}

// Matched burden: keep the first `cap` alerts per instrument per UTC day in arrival order (a fixed, outcome-blind rule).
export function capBurden(alerts, cap = P.burdenCapPerInstrumentDay) {
  const seen = new Map(), kept = [], dropped = [];
  for (const alert of [...alerts].sort((a, b) => a.timeMs - b.timeMs)) {
    const key = `${alert.instrument}|${dayOf(alert.timeMs)}`;
    const n = seen.get(key) ?? 0;
    if (n < cap) { kept.push(alert); seen.set(key, n + 1); } else dropped.push(alert);
  }
  return { kept, dropped };
}

// Each alert is attributed to at most one event (the nearest onset it can match); later alerts for an already-detected event are duplicates.
export function evaluate(labels, alerts, protocol = P) {
  const check = validateLabels(labels);
  const base = { protocol: protocol.version, labelsReviewer: labels?.reviewer ?? null, labelsFrozenAt: labels?.frozenAt ?? null };
  if (!check.ok) return { ...base, status: 'LABELS_REJECTED', problems: check.problems };
  const { fromMs, toMs } = labels.window;
  const inWindow = alerts.filter(alert => finite(alert.timeMs) && alert.timeMs >= fromMs && alert.timeMs <= toMs + protocol.matchAfterMs);
  const events = labels.events.map(event => ({ ...event, detections: [] }));
  const unmatched = [];
  for (const alert of [...inWindow].sort((a, b) => a.timeMs - b.timeMs)) {
    const candidates = events.filter(event => event.instrument === alert.instrument &&
      alert.timeMs >= event.onsetMs - protocol.matchBeforeMs && alert.timeMs <= event.onsetMs + protocol.matchAfterMs)
      .sort((a, b) => Math.abs(alert.timeMs - a.onsetMs) - Math.abs(alert.timeMs - b.onsetMs));
    if (candidates.length) candidates[0].detections.push(alert); else unmatched.push(alert);
  }
  const detected = events.filter(event => event.detections.length);
  const delays = detected.map(event => event.detections[0].timeMs - event.onsetMs).sort((a, b) => a - b);
  const duplicates = events.reduce((n, event) => n + Math.max(0, event.detections.length - 1), 0);
  const total = inWindow.length;
  const recallInterval = wilson(detected.length, events.length);
  const falseAttention = total ? unmatched.length / total : null;
  const falseInterval = total ? wilson(unmatched.length, total) : null;
  return { ...base, status: events.length < protocol.minEvents ? 'INCONCLUSIVE_SAMPLE' : 'COMPUTED', window: labels.window,
    events: events.length, detected: detected.length, missed: events.length - detected.length,
    recall: round(detected.length / events.length), recallCi95: recallInterval?.map(v => round(v)) ?? null,
    alerts: total, unmatchedAlerts: unmatched.length, falseAttentionFraction: round(falseAttention), falseAttentionCi95: falseInterval?.map(v => round(v)) ?? null,
    duplicateAlerts: duplicates, duplicateFraction: total ? round(duplicates / total) : null,
    medianDetectionDelayMs: delays.length ? delays[Math.floor(delays.length / 2)] : null,
    note: `Reported with denominators; fewer than ${protocol.minEvents} events is inconclusive. Not a pass: independent review of the labels and protocol freeze are required.` };
}

// Newcombe hybrid-score interval for the difference of two proportions (conservative: treats the arms as independent although they share events).
export function differenceInterval(a, nA, b, nB) {
  if (!nA || !nB) return null;
  const [lA, uA] = wilson(a, nA), [lB, uB] = wilson(b, nB), pA = a / nA, pB = b / nB;
  return [pA - pB - Math.sqrt((pA - lA) ** 2 + (uB - pB) ** 2), pA - pB + Math.sqrt((uA - pA) ** 2 + (pB - lB) ** 2)].map(v => round(v));
}

// Genesis (arm A) against a comparator such as frozen PR #89 (arm B) on the same labels, both capped to the same burden.
export function compareArms(labels, armA, armB, protocol = P) {
  const capA = capBurden(armA, protocol.burdenCapPerInstrumentDay), capB = capBurden(armB, protocol.burdenCapPerInstrumentDay);
  const a = evaluate(labels, capA.kept, protocol), b = evaluate(labels, capB.kept, protocol);
  if (a.status === 'LABELS_REJECTED') return { status: 'LABELS_REJECTED', problems: a.problems };
  const diff = differenceInterval(a.detected, a.events, b.detected, b.events);
  const margin = protocol.nonInferiorityMarginPoints / 100;
  return { protocol: protocol.version, primaryMetric: protocol.primaryMetric, burdenCapPerInstrumentDay: protocol.burdenCapPerInstrumentDay,
    droppedByBurdenCap: { A: capA.dropped.length, B: capB.dropped.length }, A: a, B: b,
    recallDifference: round(a.recall - b.recall), recallDifferenceCi95: diff,
    nonInferior: diff ? diff[0] >= -margin : null, marginPoints: protocol.nonInferiorityMarginPoints,
    falseAttentionDifference: round((a.falseAttentionFraction ?? 0) - (b.falseAttentionFraction ?? 0)),
    verdict: a.status !== 'COMPUTED' || b.status !== 'COMPUTED' ? 'INCONCLUSIVE_SAMPLE' : diff[0] >= -margin ? 'NON_INFERIOR_ON_RECALL (not a pass: review and freeze required)' : 'NOT_SHOWN_NON_INFERIOR' };
}

// Alerts from the evidence store: episode first detections (revision 1) and urgent attention interruptions, at their first-known time.
export function alertsFromEvidence(db, { fromMs, toMs, kinds = ['EPISODE_FIRST_DETECTION', 'URGENT_ATTENTION'] }) {
  const out = [];
  const from = new Date(fromMs).toISOString(), to = new Date(toMs + P.matchAfterMs).toISOString();
  if (kinds.includes('EPISODE_FIRST_DETECTION')) {
    // The earliest stored revision of each episode is its immutable first detection; later revisions are updates, never new alerts.
    const first = new Map();
    for (const row of db.prepare(`SELECT instrument, first_known_at, body FROM evidence WHERE kind='EPISODE_REVISION' ORDER BY first_known_at, rowid`).all()) {
      const body = JSON.parse(row.body);
      const id = body.episodeId ?? `${row.instrument}|${row.first_known_at}`;
      if (!first.has(id)) first.set(id, { instrument: row.instrument, timeMs: Date.parse(row.first_known_at), kind: 'EPISODE_FIRST_DETECTION', episodeId: body.episodeId ?? null });
    }
    for (const alert of first.values()) if (alert.timeMs >= Date.parse(from) && alert.timeMs <= Date.parse(to)) out.push(alert);
  }
  if (kinds.includes('URGENT_ATTENTION')) {
    for (const row of db.prepare(`SELECT instrument, first_known_at FROM evidence WHERE kind='ATTENTION_STATE' AND json_extract(body,'$.interrupt')=1 AND first_known_at>=? AND first_known_at<=? ORDER BY first_known_at`).all(from, to)) {
      out.push({ instrument: row.instrument, timeMs: Date.parse(row.first_known_at), kind: 'URGENT_ATTENTION' });
    }
  }
  return out;
}

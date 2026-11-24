// S07 attention history: append-only state revisions per instrument with immutable first detection,
// explicit deterioration, and a per-instrument cap on repeat urgent interruptions. Read-only toward brokers.
import { appendEvidence } from './evidence.js';
import { transaction } from './store.js';

export const ATTENTION_HISTORY = Object.freeze({
  version: 'sentinel-attention-history/1',
  source: 'sentinel-attention',
  kind: 'ATTENTION_STATE',
  rightsProfile: 'coinbase-founder-private-deterministic/1',
  interruptionCapMs: 30 * 60_000,
});
const tierRank = { INELIGIBLE: 0, OBSERVE: 1, ATTENTION: 2 };


const signature = item => JSON.stringify([item.tier, item.phase ?? null, item.direction ?? null, Boolean(item.urgentCandidate),
  item.eligible ? [] : [...(item.reasons ?? [])].sort()]);

function latestState(db, instrument, cutoff) {
  const row = db.prepare(`SELECT id,body FROM evidence WHERE kind=? AND source_id=? AND instrument=? AND first_known_at<=?
    ORDER BY first_known_at DESC,rowid DESC LIMIT 1`).get(ATTENTION_HISTORY.kind, ATTENTION_HISTORY.source, instrument, cutoff);
  return row ? { id: row.id, ...JSON.parse(row.body) } : null;
}

function lastInterruptionMs(db, instrument, cutoff) {
  const row = db.prepare(`SELECT first_known_at FROM evidence WHERE kind=? AND source_id=? AND instrument=? AND first_known_at<=?
    AND json_extract(body,'$.interrupt')=1 ORDER BY first_known_at DESC,rowid DESC LIMIT 1`)
    .get(ATTENTION_HISTORY.kind, ATTENTION_HISTORY.source, instrument, cutoff);
  return row ? Date.parse(row.first_known_at) : null;
}

function classify(previous, item) {
  const wasAttention = previous?.tier === 'ATTENTION';
  if (item.tier === 'ATTENTION') return wasAttention ? 'STATE_CHANGE' : previous?.lastDetectionAt ? 'RE_DETECTION' : 'FIRST_DETECTION';
  if (wasAttention) return item.tier === 'INELIGIBLE' ? 'INELIGIBLE_AFTER_DETECTION' : 'DETERIORATION';
  if (!previous) return 'INITIAL_STATE';
  const before = tierRank[previous.tier], after = tierRank[item.tier];
  return after > before ? 'UPGRADE' : after < before ? 'INELIGIBLE' : 'STATE_CHANGE';
}

// Appends a revision only when an instrument's state signature changes. Returns the appended revisions.
export function recordAttention(db, board, recordedAt, policy = ATTENTION_HISTORY) {
  const items = [...board.ranked, ...board.ineligible.map(item => ({ ...item, tier: 'INELIGIBLE' }))];
  return transaction(db, () => items.flatMap(item => {
    const previous = latestState(db, item.instrument, recordedAt);
    if (previous && previous.signature === signature(item)) return [];
    const change = classify(previous, item);
    const lastInterrupt = lastInterruptionMs(db, item.instrument, recordedAt);
    const capped = Boolean(item.urgentCandidate) && lastInterrupt !== null && Date.parse(recordedAt) - lastInterrupt < policy.interruptionCapMs;
    const interrupt = Boolean(item.urgentCandidate) && !capped && (!previous || !previous.urgentCandidate);
    // First detection is immutable within one attention run; a later run never rewrites an earlier one.
    const firstDetectedAt = item.tier === 'ATTENTION' ? (previous?.tier === 'ATTENTION' ? previous.firstDetectedAt : recordedAt) : null;
    const lastDetectionAt = previous?.tier === 'ATTENTION' ? previous.firstDetectedAt : previous?.lastDetectionAt ?? null;
    const revision = (previous?.revision ?? 0) + 1;
    const at = [recordedAt, previous?.recordedAt ?? ''].sort().at(-1);
    const body = {
      instrument: item.instrument, revision, model: board.model, historyVersion: policy.version, recordedAt: at,
      signature: signature(item), change, tier: item.tier, phase: item.phase ?? null, direction: item.direction ?? null,
      score: item.score ?? null, eligible: Boolean(item.eligible), reasons: item.reasons ?? [], urgentCandidate: Boolean(item.urgentCandidate),
      interrupt, suppressed: [...(item.suppressed ?? []), ...(capped ? ['REPEAT_INTERRUPTION_CAP'] : [])],
      firstDetectedAt, lastDetectionAt, previous: previous ? { revision: previous.revision, tier: previous.tier, phase: previous.phase } : null,
      invalidation: item.invalidation ?? null, lastClosedBarAt: item.lastClosedBarAt ?? null,
    };
    appendEvidence(db, { kind: policy.kind, source: policy.source, key: [item.instrument, revision], instrument: item.instrument,
      receivedAt: at, processedAt: at, producerVersion: policy.version, rightsProfile: policy.rightsProfile,
      lineage: previous ? [previous.id] : [], body });
    return [body];
  }));
}

export function attentionHistory(db, instrument, cutoff, limit = 8) {
  return db.prepare(`SELECT body FROM evidence WHERE kind=? AND source_id=? AND instrument=? AND first_known_at<=?
    ORDER BY first_known_at DESC,rowid DESC LIMIT ?`).all(ATTENTION_HISTORY.kind, ATTENTION_HISTORY.source, instrument, cutoff, limit)
    .map(row => JSON.parse(row.body));
}

export async function runAttentionRecorder(db, buildBoard, signal, { intervalMs = 60_000, clock = Date.now } = {}) {
  while (!signal.aborted) {
    try {
      const now = clock();
      recordAttention(db, buildBoard(now), new Date(now).toISOString());
    } catch (error) {
      if (signal.aborted) return;
      console.error('Attention history update failed:', error.message);
    }
    await new Promise(resolve => {
      const timer = setTimeout(resolve, intervalMs);
      signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
  }
}

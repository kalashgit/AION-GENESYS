// Evidence-grounding gate for anything Genesis Intelligence states (I02.05, I03.04, I07.04).
// Native equivalent of the T08 typed-output check, made stricter: every statement must cite evidence that
// exists, was first known at or before the cutoff, and carries a display-permitted rights profile; every
// number in the text must occur in the cited evidence; times go in `at`, not in prose; forecast language
// is rejected. Rejected statements are never shown, only counted with their reason.
import { revokedPurposes } from './provider-rights.js';

export const GROUNDING = Object.freeze({ version: 'evidence-grounding/1', maxStatements: 20, maxCitations: 8, maxLength: 400 });

// Profiles whose provider policy allows private display (see radar/provider-rights.js). Unknown fails closed.
const DISPLAY_PROFILES = new Set(['coinbase-founder-private-deterministic/1', 'fed-board-release-metadata/1', 'sec-public-press-metadata/1',
  'ecb-institutional-release-metadata/1', 'bea-public-release-facts/2', 'bls-public-major-indicator-snapshot/1', 'sec-public-submissions-metadata/1']);
const FORECAST = /\b(probab\w*|confidence|likely|guarantee\w*|will (rise|fall|go|reach|break)|expected return|price target)\b/i;
const TIME = /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}\b/;
const NUMBER = /-?\d+(?:[.,]\d+)*(?:\.\d+)?/g;
const asNumber = token => Number(token.replaceAll(',', ''));

function leaves(value, out = { numbers: [], text: [] }) {
  if (typeof value === 'number' && Number.isFinite(value)) out.numbers.push(value);
  else if (typeof value === 'string') out.text.push(value);
  else if (Array.isArray(value)) value.forEach(item => leaves(item, out));
  else if (value && typeof value === 'object') Object.values(value).forEach(item => leaves(item, out));
  return out;
}

function grounded(token, evidence) {
  const value = asNumber(token);
  const decimals = token.includes('.') ? token.split('.').at(-1).length : 0;
  const factor = 10 ** decimals;
  for (const { numbers, text } of evidence) {
    if (numbers.some(n => Math.round(n * factor) / factor === value)) return true;
    if (text.some(s => (s.match(NUMBER) ?? []).some(t => asNumber(t) === value))) return true;
  }
  return false;
}

export function validateGroundedNote(db, statements, cutoff) {
  const accepted = [], rejected = [];
  const lookup = db.prepare('SELECT id, source_id, first_known_at, rights_profile, body FROM evidence WHERE id = ?');
  for (const [index, statement] of (Array.isArray(statements) ? statements : []).slice(0, GROUNDING.maxStatements).entries()) {
    const reject = reason => rejected.push({ index, reason });
    const { text, evidenceIds } = statement ?? {};
    if (typeof text !== 'string' || !text.trim() || text.length > GROUNDING.maxLength) { reject('INVALID_TEXT'); continue; }
    if (!Array.isArray(evidenceIds) || !evidenceIds.length || evidenceIds.length > GROUNDING.maxCitations ||
        !evidenceIds.every(id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id))) { reject('MISSING_OR_MALFORMED_CITATION'); continue; }
    if (FORECAST.test(text)) { reject('FORECAST_LANGUAGE'); continue; }
    if (TIME.test(text)) { reject('TIME_IN_PROSE'); continue; }
    const rows = evidenceIds.map(id => lookup.get(id));
    if (rows.some(row => !row)) { reject('UNKNOWN_EVIDENCE'); continue; }
    if (rows.some(row => row.first_known_at > cutoff)) { reject('EVIDENCE_AFTER_CUTOFF'); continue; }
    if (rows.some(row => !DISPLAY_PROFILES.has(row.rights_profile) || revokedPurposes(String(row.source_id).split(':')[0]).includes('private_display'))) { reject('DISPLAY_NOT_PERMITTED'); continue; }
    const evidence = rows.map(row => leaves(JSON.parse(row.body)));
    const ungrounded = (text.match(NUMBER) ?? []).filter(token => !grounded(token, evidence));
    if (ungrounded.length) { reject('UNGROUNDED_NUMBER'); continue; }
    accepted.push({ text, evidenceIds, at: rows.map(row => row.first_known_at).sort().at(-1) });
  }
  return { validator: GROUNDING.version, accepted, rejected };
}

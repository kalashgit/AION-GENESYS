// Audits docs/omega/MVP-CROSSWALK.json against the frozen 47-gate baseline and reports P/X/remaining honestly.
// Usage: node scripts/mvp-crosswalk.mjs [crosswalk.json] [baseline.json]
import { readFileSync } from 'node:fs';
/* global process, console */
import { fileURLToPath } from 'node:url';

const STATUSES = ['OPEN', 'IN_PROGRESS', 'IMPLEMENTED_UNVERIFIED', 'TESTED_CONTROLLED', 'VERIFIED_LIVE', 'VERIFIED_REQUIRED', 'BLOCKED', 'FAILED'];
const TIERS = ['controlled', 'live', 'physical_device', 'comparative_prospective', 'role_specific', 'founder_disposition'];
const PASSING = { controlled: ['TESTED_CONTROLLED', 'VERIFIED_LIVE', 'VERIFIED_REQUIRED'], live: ['VERIFIED_LIVE', 'VERIFIED_REQUIRED'] };
const AGENT_REVIEWERS = /claude|codex|agent|assistant|copilot|gemini/i;

// A subrequirement passes only at its strongest required tier, with a non-agent independent review recorded.
function rowPasses(row) {
  const strict = row.required_evidence.some(tier => tier !== 'controlled');
  const accepted = strict ? ['VERIFIED_REQUIRED', ...(row.required_evidence.every(t => t === 'live' || t === 'controlled') ? ['VERIFIED_LIVE'] : [])]
    : PASSING.controlled;
  const reviewed = typeof row.review === 'object' && row.review !== null && typeof row.review.reviewer === 'string' &&
    row.review.reviewer.trim() && !AGENT_REVIEWERS.test(row.review.reviewer) && row.review.decision === 'ACCEPTED';
  return accepted.includes(row.status) && Boolean(row.evidence?.pointer) && reviewed;
}

export function auditCrosswalk(crosswalk, baseline) {
  const errors = [];
  const gates = baseline.gates.map(gate => gate.id);
  if (gates.length !== baseline.gate_count || baseline.gate_count !== 47) errors.push('Baseline must freeze exactly 47 gates');
  const ids = new Set();
  for (const row of crosswalk.rows) {
    if (ids.has(row.id)) errors.push(`Duplicate subrequirement ${row.id}`);
    ids.add(row.id);
    if (!gates.includes(row.gate)) errors.push(`${row.id} references unknown gate ${row.gate}`);
    if (!row.id.startsWith(`${row.gate}.`)) errors.push(`${row.id} is not numbered under ${row.gate}`);
    if (!STATUSES.includes(row.status)) errors.push(`${row.id} has invalid status ${row.status}`);
    if (!Array.isArray(row.required_evidence) || !row.required_evidence.length || row.required_evidence.some(t => !TIERS.includes(t))) {
      errors.push(`${row.id} needs valid required evidence tiers`);
    }
    if (row.status.startsWith('VERIFIED') && !row.evidence?.pointer) errors.push(`${row.id} is verified without an evidence pointer`);
    if (row.status === 'VERIFIED_LIVE' && row.evidence?.basis !== 'OBSERVED_LIVE_THIS_SESSION' && row.evidence?.basis !== 'OBSERVED_LIVE') {
      errors.push(`${row.id} claims live verification from non-live evidence`);
    }
    if (row.required_evidence.includes('live') && !row.required_evidence.includes('controlled') && row.status === 'TESTED_CONTROLLED') {
      errors.push(`${row.id} is live-only but scored from controlled evidence`);
    }
    if (row.status === 'BLOCKED' && !row.blocker) errors.push(`${row.id} is blocked without a named blocker`);
    if (typeof row.review === 'object' && row.review?.reviewer && AGENT_REVIEWERS.test(row.review.reviewer)) {
      errors.push(`${row.id} records an agent as its independent reviewer`);
    }
    if (!row.source?.constitution) errors.push(`${row.id} lacks a source locator`);
  }
  const perGate = Object.fromEntries(gates.map(id => [id, crosswalk.rows.filter(row => row.gate === id)]));
  for (const [id, rows] of Object.entries(perGate)) if (!rows.length) errors.push(`Gate ${id} has no subrequirements`);
  const approvedNa = new Set((crosswalk.founder_dispositions ?? []).filter(item => item.approved_by && !AGENT_REVIEWERS.test(item.approved_by)).map(item => item.gate));
  const passed = gates.filter(id => perGate[id].length && perGate[id].every(rowPasses));
  const conditional = gates.filter(id => !passed.includes(id) && approvedNa.has(id));
  const objective = Object.fromEntries(['1', '2', '3'].map(key => {
    const members = baseline.gates.filter(gate => String(gate.objective) === key).map(gate => gate.id);
    return [key, { gates: members.length, passed: members.filter(id => passed.includes(id)).length,
      conditional: members.filter(id => conditional.includes(id)).length }];
  }));
  const statusCounts = Object.fromEntries(STATUSES.map(status => [status, crosswalk.rows.filter(row => row.status === status).length]));
  const unresolvedSections = crosswalk.rows.filter(row => !row.source?.original_section).length;
  return {
    ok: errors.length === 0, errors, rows: crosswalk.rows.length, gates: gates.length,
    P: passed.length, X: conditional.length, remaining: gates.length - passed.length - conditional.length,
    objective, statusCounts, unresolvedOriginalSections: unresolvedSections, rosterState: crosswalk.roster_state,
    blockers: [...new Set(crosswalk.rows.filter(row => row.status === 'BLOCKED').map(row => row.blocker))],
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const crosswalk = JSON.parse(readFileSync(process.argv[2] ?? 'docs/omega/MVP-CROSSWALK.json', 'utf8'));
  const baseline = JSON.parse(readFileSync(process.argv[3] ?? 'docs/omega/MVP-GATE-BASELINE.json', 'utf8'));
  const report = auditCrosswalk(crosswalk, baseline);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.ok ? 0 : 1;
}

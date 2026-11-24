// Historical research records for the Strategies page. Read-only; FEAT02 forbids new runs.
import { readFileSync } from 'node:fs';

const STATUSES = new Set(['NEGATIVE_RESULT', 'NO_IMPROVEMENT', 'BLOCKED', 'FROZEN', 'SYNTHETIC_ONLY', 'DIAGNOSTIC', 'DESIGN_RECORD']);
let cached;

export function researchLibrary(path = new URL('../docs/omega/research-library.json', import.meta.url)) {
  if (cached) return cached;
  const library = JSON.parse(readFileSync(path, 'utf8'));
  for (const record of library.records) {
    if (!STATUSES.has(record.status)) throw new Error(`Unsupported research status ${record.status}`);
    if (record.metrics.length && !record.metricSource) throw new Error(`Metrics without a source in ${record.id}`);
  }
  const counts = {};
  for (const record of library.records) counts[record.status] = (counts[record.status] ?? 0) + 1;
  cached = { ...library, counts };
  return cached;
}

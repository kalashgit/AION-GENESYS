import responseSchema from './genesys-review.schema.json' with { type: 'json' };

// Identity v2: tagged JSON, ASCII object keys sorted, finite IEEE-754 binary64
// numbers encoded big-endian. Normalize -0 to +0 before JSON transport.
function projection(value) {
  if (value === null) return ['null'];
  if (typeof value === 'boolean') return ['bool', value];
  if (typeof value === 'string') return ['str', value];
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Non-finite evidence');
    const bytes = new ArrayBuffer(8); new DataView(bytes).setFloat64(0, value === 0 ? 0 : value);
    return ['f64', [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, '0')).join('')];
  }
  if (Array.isArray(value)) return ['list', value.map(projection)];
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return ['obj', Object.keys(value).sort().map(key => [key, projection(value[key])])];
  }
  throw new Error('Unsupported evidence value');
}
export const canonicalIdentity = value => JSON.stringify(projection(value));
export function evidenceOf(snapshot) {
  const { as_of_ms, ...evidence } = snapshot;
  return evidence;
}
export async function identityHash(value) {
  const data = new TextEncoder().encode(canonicalIdentity(value));
  const bytes = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
export async function createReviewRequest(snapshot, revision, requestId = crypto.randomUUID()) {
  const immutable = freeze(structuredClone(snapshot));
  return freeze({ schema: 'OracleGenesysRequest/2', request_id: requestId,
    snapshot_revision: revision, research_cutoff_ms: immutable.as_of_ms,
    evidence_hash: await identityHash(evidenceOf(immutable)), snapshot_hash: await identityHash(immutable), snapshot: immutable });
}
function valid(value, schema) {
  if ('const' in schema && value !== schema.const) return false;
  if (schema.enum && !schema.enum.includes(value)) return false;
  if (schema.type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    schema.required.every(k => Object.hasOwn(value, k)) &&
    Object.keys(value).every(k => Object.hasOwn(schema.properties, k) && valid(value[k], schema.properties[k]));
  if (schema.type === 'array') return Array.isArray(value) && value.length >= (schema.minItems ?? 0) &&
    value.length <= (schema.maxItems ?? Infinity) && value.every(x => valid(x, schema.items));
  if (schema.type === 'string') return typeof value === 'string' && value.length <= (schema.maxLength ?? Infinity) &&
    (!schema.pattern || new RegExp(schema.pattern).test(value));
  if (schema.type === 'integer') return Number.isSafeInteger(value) && value >= schema.minimum && value <= schema.maximum;
  if (schema.type === 'boolean') return typeof value === 'boolean';
  return false;
}
export function validateReviewResponse(result, request) {
  if (!valid(result, responseSchema)) throw new Error('Invalid versioned research response.');
  for (const key of ['request_id', 'snapshot_revision', 'research_cutoff_ms', 'evidence_hash', 'snapshot_hash']) {
    if (result[key] !== request[key]) throw new Error('Research snapshot identity mismatch.');
  }
  for (const key of ['provider', 'basis', 'symbol', 'data_class', 'timeframe_seconds']) {
    if (result[key] !== request.snapshot[key]) throw new Error('Research evidence context mismatch.');
  }
  if (result.as_of_ms !== request.research_cutoff_ms) throw new Error('Research cutoff mismatch.');
  const bars = request.snapshot.candles;
  const missing = bars.reduce((n, c, i) => n + (i ? (c.open_time_ms - bars[i - 1].open_time_ms) / (request.snapshot.timeframe_seconds * 1000) - 1 : 0), 0);
  if (result.candles_reviewed !== bars.length || result.missing_buckets !== missing ||
      result.source_refs.length !== 1 || result.source_refs[0] !== `snapshot/${request.snapshot_hash}`) throw new Error('Research evidence summary mismatch.');
  return result;
}

// T03: local investigation trace reconstructed from append-only evidence lineage. Redacted by design:
// identifiers, kinds, sources, times, producer versions and lineage edges only; no bodies, prices or text.
// A Langfuse-format batch is produced locally and never transmitted (no permitted instance exists).
const MAX_NODES = 200;
const MAX_DEPTH = 8;
const SAFE_FIELDS = ['state', 'direction', 'revision', 'status', 'attribution', 'mode', 'confirmed'];

export function investigationTrace(db, rootId, cutoff) {
  if (typeof rootId !== 'string' || !/^[a-f0-9]{64}$/.test(rootId)) throw new TypeError('Invalid evidence identity');
  const read = db.prepare(`SELECT id, kind, source_id, instrument, first_known_at, processed_at, producer_version, rights_profile, lineage, body
    FROM evidence WHERE id = ? AND first_known_at <= ?`);
  const nodes = new Map();
  const queue = [[rootId, 0, null]];
  let truncated = false;
  while (queue.length) {
    const [id, depth, parent] = queue.shift();
    if (nodes.has(id)) { if (parent) nodes.get(id).parents.add(parent); continue; }
    if (nodes.size >= MAX_NODES) { truncated = true; break; }
    const row = read.get(id, cutoff);
    if (!row) { nodes.set(id, { id, missing: true, depth, parents: new Set(parent ? [parent] : []) }); continue; }
    const body = JSON.parse(row.body);
    const lineage = JSON.parse(row.lineage);
    nodes.set(id, { id, kind: row.kind, source: row.source_id, instrument: row.instrument, knownAt: row.first_known_at, processedAt: row.processed_at,
      producer: row.producer_version, rightsProfile: row.rights_profile, depth, parents: new Set(parent ? [parent] : []), inputs: lineage.length,
      attributes: Object.fromEntries(SAFE_FIELDS.filter(field => ['string', 'number', 'boolean'].includes(typeof body[field])).map(field => [field, body[field]])) });
    if (depth >= MAX_DEPTH) { if (lineage.length) truncated = true; continue; }
    for (const input of lineage) queue.push([input, depth + 1, id]);
  }
  const spans = [...nodes.values()].map(node => ({ ...node, parents: [...node.parents] }))
    .sort((a, b) => a.depth - b.depth || String(a.knownAt).localeCompare(String(b.knownAt)) || a.id.localeCompare(b.id));
  const root = spans.find(span => span.id === rootId);
  return {
    schema: 'GenesisInvestigationTrace/1', rootId, cutoff, truncated, limits: { maxNodes: MAX_NODES, maxDepth: MAX_DEPTH },
    redaction: 'Bodies, prices, sizes, text and URLs are excluded; only identifiers, kinds, times, producers and safe state fields are kept.',
    spans,
    langfuse: { transmitted: false, reason: 'No permitted local or existing zero-cost Langfuse instance; batch generated for a future authorized receipt test',
      batch: root?.missing === false || root?.kind ? [
        { type: 'trace-create', body: { id: rootId, name: `genesis:${root.kind}`, timestamp: root.knownAt, metadata: { source: root.source, instrument: root.instrument } } },
        ...spans.filter(span => span.id !== rootId && !span.missing).map(span => ({ type: 'span-create', body: { id: span.id, traceId: rootId,
          parentObservationId: span.parents[0] === rootId ? null : span.parents[0] ?? null, name: span.kind, startTime: span.knownAt, endTime: span.processedAt,
          metadata: { source: span.source, producer: span.producer, ...span.attributes } } })),
      ] : [] },
  };
}

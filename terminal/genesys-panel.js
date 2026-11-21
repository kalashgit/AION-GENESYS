import { canonicalIdentity, evidenceOf, createReviewRequest, validateReviewResponse } from './genesys-contract.js';

export function attachGenesysPanel(getSnapshot) {
  const button = document.getElementById('genesysReview');
  const label = document.getElementById('genesysStatus');
  const detail = document.getElementById('genesysDetail');
  let signature = null, revision = 0, sequence = 0, active = null, accepted = null;
  function superseded() {
    label.textContent = 'GENESYS / SUPERSEDED';
    detail.textContent = 'Candle evidence changed. Request a new review. No financial strategy has been evaluated.';
    delete detail.dataset.evidenceHash;
    button.disabled = false;
  }
  function observe() {
    const snapshot = structuredClone(getSnapshot());
    const current = canonicalIdentity(evidenceOf(snapshot));
    if (current !== signature) {
      signature = current; revision++;
      if (active && active.signature !== undefined && active.signature !== current) { active.superseded = true; superseded(); }
      if (accepted && accepted.signature !== current) { accepted = null; superseded(); }
    }
    return { snapshot, signature: current, revision };
  }
  button.addEventListener('click', async () => {
    if (active) active.controller.abort();
    const job = { sequence: ++sequence, controller: new AbortController(), superseded: false };
    active = job; accepted = null;
    button.disabled = true;
    label.textContent = 'GENESYS / UNVERIFIED REVIEW';
    detail.textContent = 'Checking immutable candle evidence. No financial strategy is being evaluated.';
    delete detail.dataset.evidenceHash;
    let timer;
    try {
      const current = observe();
      job.signature = current.signature;
      // observe may have invalidated a previous request, not this new request.
      job.superseded = false;
      if (!current.snapshot.candles.length) throw new Error('No completed candles available.');
      const request = await createReviewRequest(current.snapshot, current.revision);
      observe();
      if (active !== job || job.superseded) return;
      timer = setTimeout(() => job.controller.abort(), 6500);
      const response = await fetch('/api/genesys/review', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request), signal: job.controller.signal,
      });
      if (!response.ok) throw new Error('Local research adapter unavailable or snapshot rejected.');
      const result = validateReviewResponse(await response.json(), request);
      observe();
      if (active !== job || job.superseded || signature !== job.signature || revision !== request.snapshot_revision) return;
      accepted = job;
      label.textContent = 'GENESYS / UNVERIFIED · RESEARCH ONLY';
      detail.textContent = `${result.symbol} · ${result.candles_reviewed} completed bars · ${result.missing_buckets} missing buckets · unverified evidence. No financial strategy evaluated; no model inference.`;
      detail.dataset.evidenceHash = result.evidence_hash;
      detail.dataset.requestId = result.request_id;
      detail.dataset.snapshotRevision = String(result.snapshot_revision);
      detail.dataset.researchCutoff = String(result.research_cutoff_ms);
    } catch (err) {
      if (active !== job || job.superseded) return;
      label.textContent = 'GENESYS / OFFLINE OR REJECTED';
      detail.textContent = `${err.message} No financial strategy evaluated. Chart remains independent.`;
    } finally {
      clearTimeout(timer);
      if (active === job) { active = null; button.disabled = false; }
    }
  });
  return { observe };
}

export function attachGenesysPanel(getSnapshot) {
  const button = document.getElementById('genesysReview');
  const label = document.getElementById('genesysStatus');
  const detail = document.getElementById('genesysDetail');
  button.addEventListener('click', async () => {
    button.disabled = true;
    label.textContent = 'GENESYS / REVIEWING';
    detail.textContent = 'Checking completed candle evidence…';
    try {
      const snapshot = getSnapshot();
      if (!snapshot.candles.length) throw new Error('No completed candles available.');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      let response;
      try {
        response = await fetch('/api/genesys/review', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(snapshot), signal: controller.signal,
        });
      } finally { clearTimeout(timer); }
      if (!response.ok) throw new Error('Local research adapter unavailable or snapshot rejected.');
      const result = await response.json();
      if (result.schema !== 'OracleGenesysReview/1' || result.action !== 'NO_TRADE' || result.model_inference !== false) throw new Error('Invalid research response.');
      const current = getSnapshot();
      if (current.symbol !== snapshot.symbol || current.timeframe_seconds !== snapshot.timeframe_seconds) throw new Error('Chart selection changed; request a new review.');
      label.textContent = 'GENESYS / RESEARCH ONLY';
      detail.textContent = `${result.symbol} · ${result.candles_reviewed} completed bars · ${result.missing_buckets} missing buckets · ${result.evidence_state} browser evidence · NO TRADE. No model inference.`;
    } catch (err) {
      label.textContent = 'GENESYS / OFFLINE';
      detail.textContent = `${err.message} Chart remains independent.`;
    } finally { button.disabled = false; }
  });
}

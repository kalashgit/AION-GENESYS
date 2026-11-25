// Founder chart drawings: tool selection, zoom/pan controls and durable persistence per instrument and price basis.
const $ = id => document.getElementById(id);
let chart;
let current = null;   // { instrument, basis }
let loadSequence = 0;
let saveSequence = 0;

const sameKey = (a, b) => a && b && a.instrument === b.instrument && a.basis === b.basis;
const status = text => { $('drawing-status').textContent = text; };

async function save(key, drawings) {
  const sequence = ++saveSequence;
  status('Saving…');
  try {
    const response = await fetch('/api/chart/drawings', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Radar-Action': 'chart-drawings' },
      body: JSON.stringify({ ...key, drawings }), signal: AbortSignal.timeout(5000),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? `HTTP ${response.status}`);
    if (sequence === saveSequence && sameKey(key, current)) status(`${result.drawings.length} drawing(s) saved · revision ${result.revision} · ${key.basis}`);
  } catch (error) {
    if (sequence === saveSequence) status(`Not saved (${error.message}); drawings kept on this screen only`);
  }
}

export async function syncDrawingKey(instrument, basis) {
  const key = { instrument, basis };
  if (sameKey(key, current)) return;
  current = key;
  chart.pendingFib = null; chart.pendingTrend = null;
  chart.setDrawings([], false);
  const sequence = ++loadSequence;
  try {
    const response = await fetch(`/api/chart/drawings?${new URLSearchParams(key)}`, { signal: AbortSignal.timeout(5000) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? `HTTP ${response.status}`);
    if (sequence !== loadSequence || !sameKey(key, current)) return;
    chart.setDrawings(result.drawings, false);
    status(result.drawings.length ? `${result.drawings.length} saved drawing(s) · revision ${result.revision}` : 'No saved drawings for this instrument');
  } catch (error) {
    if (sequence === loadSequence) status(`Saved drawings unavailable (${error.message})`);
  }
}

export function attachDrawings(target) {
  chart = target;
  chart.onDrawingsChange = drawings => { if (current) void save(current, drawings); };
  for (const button of $('drawing-tools').querySelectorAll('button')) {
    button.addEventListener('click', () => {
      for (const sibling of button.parentElement.children) {
        sibling.classList.toggle('active', sibling === button);
        sibling.setAttribute('aria-pressed', String(sibling === button));
      }
      chart.tool = button.dataset.tool;
      chart.pendingFib = null; chart.pendingTrend = null; chart.pendingTrend = null;
      chart.canvas.style.cursor = chart.tool === 'none' ? 'grab' : 'crosshair';
      status(chart.tool === 'level' ? 'Select a price to add a support/resistance level'
        : chart.tool === 'fib' ? 'Select the swing start, then the swing end'
          : chart.tool === 'trend' ? 'Select two points to draw a trendline (extended dashed to the right)' : 'Drag or use arrow keys to pan; wheel or +/− to zoom');
      chart.draw();
    });
  }
  $('zoom-in').addEventListener('click', () => chart.zoom(-1));
  $('zoom-out').addEventListener('click', () => chart.zoom(1));
  $('reset-view').addEventListener('click', () => chart.resetView());
  $('undo-drawing').addEventListener('click', () => { if (chart.drawings.length) chart.setDrawings(chart.drawings.slice(0, -1)); });
  $('clear-drawings').addEventListener('click', () => { if (chart.drawings.length) chart.setDrawings([]); });
  chart.canvas.style.cursor = 'grab';
}

// One shared selected-asset state for leaderboard, pressure matrix, chart, dossier, intelligence and shell.
// Every selection goes through selectAsset: it updates the chart picker once and emits genesis:select once.
// The remembered asset is a per-viewer convenience (localStorage), never evidence.
const KEY = 'genesis-selected-asset';
let current = null;
try { current = localStorage.getItem(KEY); } catch { current = null; }

export const selectedAsset = () => current;

export function selectAsset(instrument) {
  if (typeof instrument !== 'string' || !instrument || instrument === current) return false;
  current = instrument;
  try { localStorage.setItem(KEY, instrument); } catch { /* storage unavailable */ }
  const picker = document.getElementById('exchange-instrument');
  if (picker && [...picker.options].some(option => option.value === instrument) && picker.value !== instrument) {
    picker.value = instrument;
    picker.dispatchEvent(new Event('change'));
  }
  document.dispatchEvent(new CustomEvent('genesis:select', { detail: instrument }));
  return true;
}

// The chart picker is itself a selector: changing it moves every other view.
export function bindPicker() {
  const picker = document.getElementById('exchange-instrument');
  if (!picker || picker.dataset.selectionBound) return;
  picker.dataset.selectionBound = '1';
  picker.addEventListener('change', () => selectAsset(picker.value));
  if (current && [...picker.options].some(option => option.value === current) && picker.value !== current) {
    picker.value = current;
    picker.dispatchEvent(new Event('change'));
  } else if (!current && picker.value) selectAsset(picker.value);
}

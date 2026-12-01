// Peripheral alert zones: four fixed corners so an urgent state is caught without scanning the screen.
//   market (top left)  · catalyst (top right) · risk (bottom left) · system (bottom right)
// An alert is keyed: raising the same key again updates it without a new flash, so a persistent state never strobes.
// A new alert flashes at 2 per second for 1.5 s (WCAG 2.3.1 allows at most 3), never with reduced motion, and can play a
// short tone once the founder has switched sound on (browsers only allow audio after a press on the page).
export const ZONES = Object.freeze({ market: 'Market', catalyst: 'Catalysts', risk: 'Risk', system: 'System' });
const LEVELS = new Set(['info', 'warn', 'critical']);
const MAX_PER_ZONE = 2;
const state = new Map(Object.keys(ZONES).map(zone => [zone, new Map()]));
let sound = false, audio = null;

const storage = {
  get(key) { try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; } },
  set(key, value) { try { globalThis.localStorage?.setItem(key, value); } catch { /* preference only */ } },
};

function container(zone) { return globalThis.document?.getElementById(`alert-zone-${zone}`) ?? null; }

function render(zone) {
  const box = container(zone);
  if (!box) return;
  const items = [...state.get(zone).values()].sort((a, b) => b.raisedAt - a.raisedAt).slice(0, MAX_PER_ZONE);
  box.hidden = items.length === 0;
  box.replaceChildren(...items.map(item => {
    const el = document.createElement('div');
    el.className = `alert-pill ${item.level}${item.fresh ? ' flash' : ''}`;
    el.setAttribute('role', item.level === 'critical' ? 'alert' : 'status');
    el.dataset.key = item.key;
    const label = document.createElement('b'); label.textContent = ZONES[zone];
    const text = document.createElement('span'); text.textContent = item.text;
    el.append(label, ' ', text);
    if (item.title) el.title = item.title;
    return el;
  }));
}

function tone(level) {
  if (!sound || level === 'info') return;
  try {
    audio ??= new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
    if (audio.state === 'suspended') void audio.resume();
    const oscillator = audio.createOscillator(), gain = audio.createGain();
    oscillator.frequency.value = level === 'critical' ? 880 : 660;
    gain.gain.setValueAtTime(0.0001, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, audio.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.35);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(); oscillator.stop(audio.currentTime + 0.4);
  } catch { /* no audio on this device: the visual cue remains */ }
}

// Raise or update an alert. Returns true when it is new (flashes and may sound).
export function raiseAlert(zone, { key, text, level = 'warn', title = '' }, nowMs = Date.now()) {
  if (!state.has(zone) || typeof key !== 'string' || !key || typeof text !== 'string') return false;
  const items = state.get(zone);
  const existing = items.get(key);
  const lvl = LEVELS.has(level) ? level : 'warn';
  const escalated = existing && existing.level !== 'critical' && lvl === 'critical';
  const fresh = !existing || escalated;
  items.set(key, { key, text, level: lvl, title, raisedAt: fresh ? nowMs : existing.raisedAt, fresh });
  render(zone);
  if (fresh) {
    tone(lvl);
    // The TV (loopback) forwards new warnings to the iPhone; the server decides what, if anything, is sent.
    if (lvl !== 'info' && ['127.0.0.1', 'localhost'].includes(globalThis.location?.hostname)) {
      void globalThis.fetch?.('/api/notify', { method: 'POST', headers: { 'content-type': 'application/json', 'x-radar-action': 'notify' },
        body: JSON.stringify({ zone, key, level: lvl }) }).catch(() => {});
    }
    setTimeout(() => { const item = items.get(key); if (item) { item.fresh = false; render(zone); } }, 1600);
  }
  return fresh;
}

export function clearAlert(zone, key) {
  if (state.get(zone)?.delete(key)) render(zone);
}

export function clearAllAlerts() { for (const [zone, items] of state) { items.clear(); render(zone); } }

export function activeAlerts(zone) { return [...(state.get(zone)?.values() ?? [])].map(({ key, text, level }) => ({ key, text, level })); }

export function soundEnabled() { return sound; }
export function setSound(on) {
  sound = Boolean(on);
  storage.set('genesis-alert-sound', sound ? 'on' : 'off');
  if (sound) tone('warn');
  return sound;
}
export function initAlertZones() {
  sound = storage.get('genesis-alert-sound') === 'on';
  // Browsers suspend audio until a press on the page: resume on the first one so a saved "sound on" works after reload.
  const wake = () => { if (sound && audio?.state === 'suspended') void audio.resume(); };
  globalThis.document?.addEventListener('pointerdown', wake, { once: true });
  globalThis.document?.addEventListener('keydown', wake, { once: true });
  for (const zone of Object.keys(ZONES)) render(zone);
}

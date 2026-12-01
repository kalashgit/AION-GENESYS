// U02.01 TV / phone pairing UI. The TV (loopback) starts single-use two-minute pairing links, lists and revokes
// devices and applies view commands; a paired phone sends only view commands. No credentials in the browser:
// the device session is an HttpOnly cookie the page cannot read.
import { selectAsset, selectedAsset } from './selection.js';
import { applyWorkspace } from './radar-cockpit.js';
import { clearAllAlerts, setSound } from './alert-zones.js';
const $ = id => document.getElementById(id);
const headers = { 'Content-Type': 'application/json', 'X-Radar-Action': 'pairing' };
const post = (path, body) => fetch(`/api/pairing/${path}`, { method: 'POST', headers, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(5000) });
let countdown = null, poller = null, local = false;

function node(tag, className, text) { const e = document.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; }

async function refreshDevices() {
  if (!local) return;
  try {
    const { devices } = await (await fetch('/api/pairing/devices', { signal: AbortSignal.timeout(5000) })).json();
    $('pair-devices').replaceChildren(...(devices.length ? devices : [null]).map(device => {
      const li = node('li');
      if (!device) { li.textContent = 'No paired devices.'; return li; }
      li.append(`${device.deviceId} · ${device.state.toLowerCase()} · paired ${device.pairedAt.slice(11, 16)} UTC · expires ${device.expiresAt.slice(11, 16)} UTC `);
      if (device.state === 'ACTIVE') {
        const revoke = node('button', 'button', 'Revoke'); revoke.type = 'button';
        revoke.addEventListener('click', async () => { await post('revoke', { deviceId: device.deviceId }); void refreshDevices(); });
        li.append(revoke);
      }
      return li;
    }));
    // Paired phones and voice devices share one queue; the TV keeps polling while it runs (cheap, loopback).
    if (!poller) poller = setInterval(applyCommands, 1500);
  } catch { $('pair-status').textContent = 'Pairing service unavailable.'; }
}

async function applyCommands() {
  try {
    // The poll also tells the server what the TV shows, so a voice status names the market on screen.
    const { commands } = await (await fetch(`/api/pairing/commands?selected=${encodeURIComponent(selectedAsset() ?? '')}`, { signal: AbortSignal.timeout(3000) })).json();
    for (const command of commands) {
      if (command.type === 'SELECT_WORKSPACE') { if (location.hash && location.hash !== '#radar') location.hash = 'radar'; applyWorkspace(command.value); }
      else if (command.type === 'ACK_ALERTS') clearAllAlerts();
      else if (command.type === 'SOUND') { setSound(command.value === 'on'); const b = $('alert-sound'); if (b) { b.textContent = command.value === 'on' ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', String(command.value === 'on')); } }
      else if (command.type === 'SNAPSHOT') document.dispatchEvent(new CustomEvent('genesis:take-snapshot'));
      else if (command.type === 'SELECT_ASSET') selectAsset(command.value);
      else if (command.type === 'SELECT_ROUTE') location.hash = command.value;
      else if (command.type === 'SELECT_FRAME') { const picker = $('exchange-interval'); if ([...picker.options].some(o => Number(o.value) === command.value)) { picker.value = String(command.value); picker.dispatchEvent(new Event('change')); } }
      $('pair-status').textContent = `${String(command.deviceId).startsWith('voice:') ? 'Voice' : 'Phone'} ${command.deviceId}: ${command.type.toLowerCase().replaceAll('_', ' ')} ${command.value ?? ''}`;
    }
  } catch { /* the next poll retries */ }
}

async function startPairing() {
  const response = await post('start');
  if (!response.ok) { $('pair-status').textContent = 'Pairing could not start.'; return; }
  const started = await response.json();
  $('pair-pin').textContent = `${started.pin.slice(0, 3)} ${started.pin.slice(3)}`;
  $('pair-pin').hidden = false;
  $('pair-link').textContent = started.url;
  $('pair-link').hidden = false;
  $('pair-qr-note').textContent = started.lan
    ? `On the phone (same private network) open ${new URL(started.url).origin} and type the code, or open the link.`
    : 'Phone access is off: start the Terminal with GENESIS_LAN_HOST set to this computer\'s private address. Until then the code only works on this computer.';
  const expires = Date.parse(started.expiresAt);
  clearInterval(countdown);
  countdown = setInterval(() => {
    const left = Math.max(0, Math.round((expires - Date.now()) / 1000));
    $('pair-status').textContent = left ? `Link expires in ${left}s · single use` : 'Link expired. Start again.';
    if (!left) { clearInterval(countdown); $('pair-link').hidden = true; $('pair-pin').hidden = true; }
    void refreshDevices();
  }, 1000);
}

async function claimFromHash() {
  const code = /^#pair=([A-Za-z0-9_-]{43})$/.exec(location.hash)?.[1];
  if (!code) return;
  history.replaceState(null, '', `${location.pathname}#settings`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  clearInterval(countdown);
  const response = await post('claim', { code });
  $('pair-status').textContent = response.ok ? 'This phone is paired. Use “Show on TV” below.' : 'Pairing link invalid, used or expired. Start again on the TV.';
}

async function renderSession() {
  try {
    const state = await (await fetch('/api/pairing/session', { signal: AbortSignal.timeout(5000) })).json();
    local = state.local;
    $('pair-tv').hidden = !local;
    $('pair-remote').hidden = local || !state.paired;
    $('pair-enter').hidden = local || state.paired;
    if (!local && !state.paired && location.hash !== '#settings') location.hash = 'settings';
    if (!local) $('pair-status').textContent = state.paired ? `Paired as ${state.deviceId} until ${state.expiresAt.slice(11, 16)} UTC` : 'Not paired. Open a pairing link from the TV.';
    if (local) void refreshDevices();
    // The TV always polls (loopback, every 1.5 s): voice devices may send commands without a paired phone.
    if (local && !poller) poller = setInterval(applyCommands, 1500);
  } catch { $('pair-status').textContent = 'Pairing service unavailable.'; }
}

export async function initPairing() {
  if (!$('pair-panel')) return;
  $('pair-start').addEventListener('click', () => void startPairing());
  $('pair-enter').addEventListener('submit', async event => {
    event.preventDefault();
    const response = await post('claim', { pin: $('pair-code').value.trim() });
    $('pair-code').value = '';
    $('pair-status').textContent = response.ok ? 'This phone is paired. Use “Show on TV” below.' : 'Code not accepted: wrong, used or expired. Check the TV.';
    void renderSession();
  });
  $('pair-send').addEventListener('click', async () => {
    const sends = [['SELECT_ASSET', $('pair-asset').value], ['SELECT_ROUTE', $('pair-route').value]];
    const results = await Promise.all(sends.map(([type, value]) => post('command', { type, value })));
    $('pair-status').textContent = results.every(r => r.status === 202) ? 'Sent to the TV.' : 'Not sent: this phone is no longer paired.';
    if (results.some(r => r.status === 401)) void renderSession();
  });
  window.addEventListener('hashchange', () => { if (location.hash.startsWith('#pair=')) void claimFromHash().then(renderSession); });
  await claimFromHash();
  await renderSession();
}

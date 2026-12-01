import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Founder rule (1 Dec 2026): true black OLED theme; bright green/red only for direction, bright magenta/cyan only for alerts.
const css = readFileSync(new URL('../../terminal/radar-style.css', import.meta.url), 'utf8');
const RESERVED = ['--positive', '--negative', '--pos-tint', '--neg-tint', '--chart-up', '--chart-down', '--alert', '--alert-2', '--alert-tint'];
// Selectors that carry direction (up/down, bull/bear pressure, scenarios) or an alert state.
const ALLOWED = /(\.up\b|\.down\b|\.positive\b|\.negative\b|strong_up|strong_down|\.direction-call|\.scenario|up-item|down-item|\.context-bar|\.spark circle|#regime-badge\.(up|down|alert)|\.alert\b|\.alert-pill|alert-flash|\.imminent|\.regime-flag\.alert|\.tilt-(amber|red)|\.tape-(buy|sell))/;

function rules(text) {
  const out = [];
  // Alert keyframes (alert-*) are alert styling by name; every other block is checked selector by selector.
  const stripped = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes\s+alert-[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(stripped))) out.push({ selector: m[1].trim(), body: m[2] });
  return out;
}

test('the dark theme is true black and both dark blocks define identical tokens', () => {
  const media = css.slice(css.indexOf('@media (prefers-color-scheme: dark)'), css.indexOf(':root[data-theme="dark"]'));
  const attr = css.slice(css.indexOf(':root[data-theme="dark"]'), css.indexOf('}', css.indexOf(':root[data-theme="dark"]')));
  const tokens = block => Object.fromEntries([...block.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
  const a = tokens(media), b = tokens(attr);
  assert.equal(a['--canvas'], '#000000');
  assert.equal(a['--panel'], '#000000');
  assert.deepEqual(a, b, 'the system-dark and explicit-dark blocks must stay identical');
  for (const name of ['--ok', '--alert', '--alert-2', '--alert-tint', '--ok-tint']) {
    assert.ok(a[name], `${name} defined for dark`);
    assert.match(css.slice(0, css.indexOf('@media (prefers-color-scheme: dark)')), new RegExp(`${name}:`), `${name} defined for light`);
  }
});

test('reserved bright colours are used only by direction and alert selectors', () => {
  const offenders = [];
  for (const { selector, body } of rules(css)) {
    if (selector.startsWith(':root') || selector.startsWith('@')) continue;
    for (const token of RESERVED) {
      if (new RegExp(`var\\(${token}\\)`).test(body) && !ALLOWED.test(selector)) offenders.push(`${selector} uses ${token}`);
    }
  }
  assert.deepEqual(offenders, []);
});

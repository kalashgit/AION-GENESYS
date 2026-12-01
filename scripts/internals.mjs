#!/usr/bin/env node
// genesis.sh internals: grow the IEX symbol list along the resource probe's predeclared steps (5 -> 10 -> 20 -> 30).
// Growing needs the latest probe to have passed (EXPAND_OK) at the current symbol count; --force is the founder's override.
// Prints the new GENESIS_ALPACA_SYMBOLS on stdout only when it may be applied; every message goes to stderr.
/* global process, console */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { INTERNALS_TIERS, PROXIES } from '../terminal/market-proxies.js';

export const PROBE_STEPS = Object.freeze([5, 10, 20, 30]); // must equal PROBE_ENVELOPE.steps in alpaca-resource-probe.mjs (tested)
const DEFAULT = 'NVDA,AAPL,TSLA,SPY,QQQ';

export function plan(tier, currentText, latestProbe, { force = false } = {}) {
  const current = [...new Set(String(currentText || DEFAULT).split(',').map(s => s.trim().toUpperCase()).filter(Boolean))];
  const base = current.filter(symbol => !PROXIES[symbol]);
  if (tier === 'status') return { ok: true, current, tier: INTERNALS_TIERS.sectors.every(s => current.includes(s)) ? 'sectors' : INTERNALS_TIERS.macro.every(s => current.includes(s)) ? 'macro' : 'off' };
  if (!['macro', 'sectors', 'off'].includes(tier)) return { ok: false, message: 'Usage: genesis.sh internals status|macro|sectors|off [--force]' };
  const target = tier === 'off' ? base : [...base, ...INTERNALS_TIERS[tier]];
  if (target.length > 30) return { ok: false, message: `That would be ${target.length} symbols; the Alpaca Basic stream allows 30.` };
  if (target.length <= current.length) return { ok: true, target, message: `Going to ${target.length} symbols (no probe needed to shrink).` };
  const nextStep = PROBE_STEPS.find(step => step > current.length) ?? null;
  const passed = latestProbe?.verdict === 'EXPAND_OK' && latestProbe?.measured?.symbols === current.length;
  if ((passed && nextStep !== null && target.length <= nextStep) || force) {
    return { ok: true, target, message: force && !(passed && target.length <= nextStep)
      ? `Forced by you to ${target.length} symbols without a passing probe at ${current.length}; run genesis.sh probe 10 during US hours to measure it.`
      : `Probe passed at ${current.length} symbols: going to ${target.length} (step limit ${nextStep}).` };
  }
  const why = !latestProbe ? 'no resource probe has been run yet'
    : latestProbe.measured?.symbols !== current.length ? `the latest probe measured ${latestProbe.measured?.symbols ?? '?'} symbols, not the current ${current.length}`
      : latestProbe.verdict !== 'EXPAND_OK' ? `the latest probe said ${latestProbe.verdict}` : `${target.length} symbols is beyond the next step (${nextStep})`;
  return { ok: false, target, message: `Not changed (would be ${target.length} symbols): ${why}. Run genesis.sh probe 10 during US regular hours (14:30-21:00 UTC in winter), then try again. ${tier === 'sectors' && current.length < 10 ? 'Go to macro first.' : ''}`.trim() };
}

export function latestProbe(dir = join(homedir(), '.local', 'share', 'genesis', 'probes')) {
  try {
    const files = readdirSync(dir).filter(f => /^alpaca-probe-\d+sym-.*\.json$/.test(f)).map(f => join(dir, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
    return files.length ? JSON.parse(readFileSync(files[0], 'utf8')) : null;
  } catch { return null; }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [tier = 'status', flag] = process.argv.slice(2);
  const result = plan(tier, process.env.GENESIS_ALPACA_SYMBOLS, latestProbe(), { force: flag === '--force' });
  if (tier === 'status') {
    const probe = latestProbe();
    console.error(`IEX symbols (${result.current.length}): ${result.current.join(',')}\nInternals tier: ${result.tier}\nLatest probe: ${probe ? `${probe.verdict} at ${probe.measured?.symbols} symbols (${probe.endedAt ?? 'time unknown'})` : 'none'}`);
    process.exit(0);
  }
  console.error(result.message);
  if (!result.ok) process.exit(2);
  console.log(result.target.join(','));
}

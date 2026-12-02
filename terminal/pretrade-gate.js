// Sweep 6: the founder's pre-trade gate (source: Personal Pre-Trade Terminal Checklist, "30-second rule"), evaluated live for
// the selected market. Every threshold is the founder's own; a missing threshold or input makes the row UNKNOWN, never a pass.
// The only prefilled value is the standing +5% net target of the constitution (U04). The gate lists what is open; it never
// says "trade now", sets a size or a leverage, and Genesis has no order path.
export const GATE = Object.freeze({ version: 'genesis-pretrade-gate/1' });
const finite = value => typeof value === 'number' && Number.isFinite(value);
const num = value => (value === '' || value === null || value === undefined ? null : Number(value));
const pct = v => `${(v * 100).toFixed(2)}%`;
const when = m => (m >= 2880 ? `${Math.round(m / 1440)} days` : m >= 120 ? `${Math.round(m / 60)} h` : `${m} min`);

// ctx: { plan: {entry, stop, target}, spread: {bps, source}, market: {state, session}, nextRelease: {title, inMinutes},
//        eventRisk, tilt: {consecutiveLosses, level}, positions: [{symbol, side}] | null, symbol, nowMs }
// rules: { netTargetPct, leverage, costsPct, maxSpreadShare, minRR, releaseWindowMin, maxLossStreak }
export function pretradeGate(ctx = {}, rules = {}) {
  const r = { netTargetPct: num(rules.netTargetPct), leverage: num(rules.leverage), costsPct: num(rules.costsPct), maxSpreadShare: num(rules.maxSpreadShare),
    minRR: num(rules.minRR), releaseWindowMin: num(rules.releaseWindowMin), maxLossStreak: num(rules.maxLossStreak), minRvol: num(rules.minRvol) };
  const entry = num(ctx.plan?.entry), stop = num(ctx.plan?.stop), target = num(ctx.plan?.target);
  const planOk = [entry, stop, target].every(v => finite(v) && v > 0) && stop !== entry;
  const long = planOk && stop < entry;
  const coherent = planOk && (long ? target > entry : target < entry);
  const stopDist = planOk ? Math.abs(entry - stop) / entry : null, targetMove = coherent ? Math.abs(target - entry) / entry : null;
  const rows = [];
  const row = (id, label, state, detail) => rows.push({ id, label, state, detail });

  // 1. Stop and target set, R:R at or above the founder's minimum.
  if (!planOk || !coherent) row('plan', 'Stop and target set', 'FAIL', !planOk ? 'Enter entry, invalidation and target.' : 'Target is on the wrong side of the entry.');
  else if (!finite(r.minRR)) row('plan', 'Stop and target set', 'UNKNOWN', `R:R ${(targetMove / stopDist).toFixed(2)}; set your minimum R:R.`);
  else row('plan', 'Stop and target set', targetMove / stopDist >= r.minRR ? 'PASS' : 'FAIL', `R:R ${(targetMove / stopDist).toFixed(2)} vs your ${r.minRR}`);

  // 2. The target clears the net target after your stated costs, at your planned leverage.
  if (!coherent) row('hurdle', 'Target clears your net target', 'UNKNOWN', 'Needs a complete plan.');
  else if (![r.netTargetPct, r.leverage, r.costsPct].every(finite) || r.leverage <= 0) row('hurdle', 'Target clears your net target', 'UNKNOWN', 'Set net target, leverage and round-trip costs %.');
  else {
    const net = (targetMove - r.costsPct / 100) * r.leverage;
    row('hurdle', 'Target clears your net target', net >= r.netTargetPct / 100 ? 'PASS' : 'FAIL',
      `gross ${pct(targetMove)} − costs ${r.costsPct}% at X${r.leverage} = ${pct(net)} net on cash vs ${r.netTargetPct}% (your cost assumption, not eToro's)`);
  }

  // 3. Spread small against the stop.
  const spreadBps = num(ctx.spread?.bps);
  if (!planOk) row('spread', 'Spread small against the stop', 'UNKNOWN', 'Needs entry and invalidation.');
  else if (!finite(spreadBps)) row('spread', 'Spread small against the stop', 'UNKNOWN', 'No live spread for this market.');
  else if (!finite(r.maxSpreadShare)) row('spread', 'Spread small against the stop', 'UNKNOWN', `spread is ${((spreadBps / 1e4) / stopDist * 100).toFixed(0)}% of the stop; set your maximum share.`);
  else {
    const share = (spreadBps / 1e4) / stopDist;
    row('spread', 'Spread small against the stop', share <= r.maxSpreadShare ? 'PASS' : 'FAIL', `${ctx.spread.source ?? 'venue'} spread ${spreadBps.toFixed(1)} bps = ${(share * 100).toFixed(0)}% of the stop vs your ${(r.maxSpreadShare * 100).toFixed(0)}%`);
  }

  // 4. Market open and the feed live.
  const state = ctx.market?.state;
  if (!state) row('session', 'Market open, feed live', 'UNKNOWN', 'No market state.');
  else if (state === 'LIVE') row('session', 'Market open, feed live', 'PASS', ctx.market.session ? `session ${String(ctx.market.session).toLowerCase()}` : 'live');
  else if (state === 'SIMULATED') row('session', 'Market open, feed live', 'UNKNOWN', 'Synthetic development market, not live.');
  else row('session', 'Market open, feed live', 'FAIL', state.toLowerCase().replaceAll('_', ' '));

  // 4b. Enough participation: relative volume at or above the founder's floor (sweep 7).
  const rvol = num(ctx.rvol);
  if (!finite(rvol)) row('volume', 'Volume at or above your floor', 'UNKNOWN', 'No relative volume yet (needs the last 5 minutes and a baseline).');
  else if (!finite(r.minRvol)) row('volume', 'Volume at or above your floor', 'UNKNOWN', `RVOL ${rvol}×; set your minimum.`);
  else row('volume', 'Volume at or above your floor', rvol >= r.minRvol ? 'PASS' : 'FAIL', `RVOL ${rvol}× vs your ${r.minRvol}×`);

  // 5. No scheduled release inside the founder's window (earnings are not tracked yet).
  const release = ctx.nextRelease;
  const risk = ctx.eventRisk && ctx.eventRisk.state && !['NONE_WITHIN_WINDOW', 'NOT_ASSESSED'].includes(ctx.eventRisk.state) ? ctx.eventRisk : null;
  if (!finite(r.releaseWindowMin)) row('events', 'No release inside your window', 'UNKNOWN', `${release ? `${release.title} in ${when(release.inMinutes)}; ` : ''}set your window in minutes.`);
  else if (risk && risk.state === 'RELEASE_JUST_PUBLISHED') row('events', 'No release inside your window', 'FAIL', `${risk.title} ${risk.minutes} min ago`);
  else if (release && release.inMinutes <= r.releaseWindowMin) row('events', 'No release inside your window', 'FAIL', `${release.title} in ${when(release.inMinutes)}`);
  else row('events', 'No release inside your window', 'PASS', release ? `next: ${release.title} in ${when(release.inMinutes)} (earnings not tracked)` : 'none scheduled (earnings not tracked)');

  // 6. Within the losing-streak limit (from the private journal).
  if (!ctx.tilt) row('streak', 'Within your losing-streak limit', 'UNKNOWN', 'Journal not available on this screen.');
  else if (!finite(r.maxLossStreak)) row('streak', 'Within your losing-streak limit', 'UNKNOWN', `${ctx.tilt.consecutiveLosses} in a row; set your limit.`);
  else row('streak', 'Within your losing-streak limit', ctx.tilt.consecutiveLosses < r.maxLossStreak ? 'PASS' : 'FAIL', `${ctx.tilt.consecutiveLosses} in a row vs your ${r.maxLossStreak}`);

  // 7. No overlapping open position on eToro in this market.
  if (!Array.isArray(ctx.positions)) row('overlap', 'No open position here already', 'UNKNOWN', 'eToro positions not available (keys not added).');
  else {
    const mine = ctx.positions.filter(p => String(p.symbol ?? '').toUpperCase() === String(ctx.symbol ?? '').toUpperCase());
    row('overlap', 'No open position here already', mine.length ? 'FAIL' : 'PASS', mine.length ? `${mine.length} open on eToro` : 'none on eToro');
  }

  // 8. Overnight financing: needs eToro's fee data.
  row('overnight', 'Overnight cost known', 'UNKNOWN', 'eToro financing not available yet: decide whether you will close before rollover.');

  const count = s => rows.filter(x => x.state === s).length;
  return { model: GATE.version, rows, pass: count('PASS'), fail: count('FAIL'), unknown: count('UNKNOWN'),
    summary: count('FAIL') ? `${count('FAIL')} check${count('FAIL') === 1 ? '' : 's'} failed` : count('UNKNOWN') ? `${count('UNKNOWN')} open` : 'All your checks pass',
    note: 'Your own checklist and thresholds; not advice and not a signal. A pass means your rules are met, not that the trade will work.' };
}

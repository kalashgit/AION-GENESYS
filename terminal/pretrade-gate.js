// Sweep 6: the founder's pre-trade gate (source: Personal Pre-Trade Terminal Checklist, "30-second rule"), evaluated live for
// the selected market. Every threshold is the founder's own; a missing threshold or input makes the row UNKNOWN, never a pass.
// The only prefilled value is the standing +5% net target of the constitution (U04). The gate lists what is open; it never
// says "trade now", sets a size or a leverage, and Genesis has no order path.
export const GATE = Object.freeze({ version: 'genesis-pretrade-gate/1' });
const finite = value => typeof value === 'number' && Number.isFinite(value);
const num = value => (value === '' || value === null || value === undefined ? null : Number(value));
const pct = v => `${(v * 100).toFixed(2)}%`;
const when = m => (m >= 2880 ? `${Math.round(m / 1440)} days` : m >= 120 ? `${Math.round(m / 60)} h` : `${m} min`);
// Co-movement at or above this |ρ| counts as related (the synthesis's own "moves together" floor).
export const RELATED_RHO = 0.5;
const sym = value => String(value ?? '').toUpperCase().replace(/(\.IEX|\.SIM)$/, '').replace(/-USD$/, '');
const sideOf = value => ({ LONG: 'LONG', BUY: 'LONG', SHORT: 'SHORT', SELL: 'SHORT' })[String(value ?? '').toUpperCase()] ?? null;
// Open positions from eToro and from the founder's journal (the same market and side counted once), or null when neither
// is available on this screen.
function openExposure(ctx) {
  const etoro = Array.isArray(ctx.positions), journal = Array.isArray(ctx.journalOpen);
  if (!etoro && !journal) return null;
  const list = [], seen = new Set();
  const add = (symbol, side, from) => { const k = `${symbol}:${side}:${from}`; if (symbol && !seen.has(k)) { seen.add(k); list.push({ symbol, side, from }); } };
  for (const p of etoro ? ctx.positions : []) add(sym(p.symbol), sideOf(p.side), 'eToro');
  const onEtoro = new Set(list.map(p => `${p.symbol}:${p.side}`));
  for (const t of journal ? ctx.journalOpen : []) if (!onEtoro.has(`${sym(t.instrument)}:${sideOf(t.side)}`)) add(sym(t.instrument), sideOf(t.side), 'journal');
  return { list, checked: [etoro ? 'eToro' : 'eToro not connected', journal ? 'journal' : 'journal not on this screen'].join(', ') };
}

// Guardian v2 (Critical Review of Original Guardian Concept), folded in rather than built as a separate project: the stop
// must sit outside the bid/ask, open exposure in markets that move together is counted, and gap risk (earnings, the
// overnight and weekend close) is shown, because a stop is not a guaranteed fill. Same rule: the founder's thresholds only.
//
// ctx: { plan: {entry, stop, target}, spread: {bps, source}, quote: {bid, ask, source}, market: {state, session},
//        nextRelease: {title, inMinutes}, eventRisk, tilt: {consecutiveLosses, level}, positions: [{symbol, side}] | null,
//        journalOpen: [{instrument, side}] | null, coMovement: [{symbol, rho}], assetClass: 'crypto' | 'equity' | null,
//        earnings: earningsOutlook view | null, equityClock: {closesInMin, gapHours} | null, symbol, nowMs }
// rules: { netTargetPct, leverage, costsPct, maxSpreadShare, minRR, releaseWindowMin, maxLossStreak, minRvol, maxRelated, earningsDays }
export function pretradeGate(ctx = {}, rules = {}) {
  const r = { netTargetPct: num(rules.netTargetPct), leverage: num(rules.leverage), costsPct: num(rules.costsPct), maxSpreadShare: num(rules.maxSpreadShare),
    minRR: num(rules.minRR), releaseWindowMin: num(rules.releaseWindowMin), maxLossStreak: num(rules.maxLossStreak), minRvol: num(rules.minRvol),
    maxRelated: num(rules.maxRelated), earningsDays: num(rules.earningsDays) };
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
  else row('events', 'No release inside your window', 'PASS', release ? `next: ${release.title} in ${when(release.inMinutes)} (earnings: see gap risk)` : 'none scheduled (earnings: see gap risk)');

  // 6. Within the losing-streak limit (from the private journal).
  if (!ctx.tilt) row('streak', 'Within your losing-streak limit', 'UNKNOWN', 'Journal not available on this screen.');
  else if (!finite(r.maxLossStreak)) row('streak', 'Within your losing-streak limit', 'UNKNOWN', `${ctx.tilt.consecutiveLosses} in a row; set your limit.`);
  else row('streak', 'Within your losing-streak limit', ctx.tilt.consecutiveLosses < r.maxLossStreak ? 'PASS' : 'FAIL', `${ctx.tilt.consecutiveLosses} in a row vs your ${r.maxLossStreak}`);

  // 7. No overlapping open position in this market: on eToro, or open in the founder's own journal.
  const open = openExposure(ctx);
  const symbol = sym(ctx.symbol);
  if (!open) row('overlap', 'No open position here already', 'UNKNOWN', 'eToro positions not available (keys not added).');
  else {
    const mine = open.list.filter(p => p.symbol === symbol);
    const where = [...new Set(mine.map(p => p.from))].join(' and ');
    row('overlap', 'No open position here already', mine.length ? 'FAIL' : 'PASS', mine.length ? `${mine.length} open (${where})` : `none (${open.checked})`);
  }

  // 7b. Guardian: the invalidation sits outside the current bid/ask, or it would fill the moment it is placed.
  const bid = num(ctx.quote?.bid), ask = num(ctx.quote?.ask);
  if (!planOk) row('stopside', 'Invalidation outside the bid/ask', 'UNKNOWN', 'Needs entry and invalidation.');
  else if (!finite(bid) || !finite(ask) || bid <= 0 || ask < bid) row('stopside', 'Invalidation outside the bid/ask', 'UNKNOWN', 'No live bid/ask for this market.');
  else {
    const spread = ask - bid, room = long ? bid - stop : stop - ask;
    const side = long ? `bid ${bid}` : `ask ${ask}`;
    if (room <= 0) row('stopside', 'Invalidation outside the bid/ask', 'FAIL', `${stop} is ${long ? 'at or above' : 'at or below'} the ${ctx.quote.source ?? 'venue'} ${side}: it would trigger at once`);
    else row('stopside', 'Invalidation outside the bid/ask', 'PASS', `${(room / entry * 100).toFixed(2)}% beyond the ${ctx.quote.source ?? 'venue'} ${side}${spread > 0 ? ` (${(room / spread).toFixed(1)} spreads)` : ''}`);
  }

  // 7c. Guardian: open exposure in markets that move with this trade (measured co-movement, same direction), within the
  // founder's limit. A position without a measured co-movement is listed as unmeasured, never assumed unrelated.
  const related = 'Related open exposure within your limit';
  if (!open) row('related', related, 'UNKNOWN', 'No open positions to check (the journal is on the TV; eToro keys not added).');
  else {
    const others = open.list.filter(p => p.symbol !== symbol);
    const rhoOf = s2 => num((ctx.coMovement ?? []).find(c => sym(c.symbol) === s2)?.rho);
    const planned = planOk ? (long ? 'LONG' : 'SHORT') : null;
    const moving = [], unmeasured = [];
    for (const p of others) {
      const rho = rhoOf(p.symbol);
      if (!finite(rho)) { unmeasured.push(p.symbol); continue; }
      if (Math.abs(rho) < RELATED_RHO) continue;
      // Same direction: positive co-movement and the same side, or negative co-movement and the opposite side.
      if (!planned || p.side === null || (rho > 0) === (p.side === planned)) moving.push(`${p.symbol} ${p.side ? p.side.toLowerCase() : '?'} ρ ${rho >= 0 ? '+' : ''}${rho.toFixed(2)}`);
    }
    const listed = moving.length ? moving.join(', ') : others.length ? `none of ${others.length} other open position${others.length === 1 ? '' : 's'} moves with it` : 'no other open position';
    const gaps = unmeasured.length ? `; no measured co-movement for ${[...new Set(unmeasured)].join(', ')}` : '';
    if (!finite(r.maxRelated)) row('related', related, 'UNKNOWN', `${listed}${gaps}; set your limit.`);
    else if (moving.length > r.maxRelated) row('related', related, 'FAIL', `${listed} vs your limit ${r.maxRelated}`);
    else if (unmeasured.length) row('related', related, 'UNKNOWN', `${listed}${gaps}`);
    else row('related', related, 'PASS', `${listed} (limit ${r.maxRelated}; |ρ| ≥ ${RELATED_RHO} counts)`);
  }

  // 7d. Guardian: gap risk. Crypto trades around the clock; a share can open far from the last price after the close, a
  // weekend or earnings, and a stop then fills at the open, not at its level.
  const gap = 'Gap risk before your stop';
  const e = ctx.earnings, clock = ctx.equityClock;
  if (ctx.assetClass === 'crypto') row('gap', gap, 'PASS', '24/7 market: no session gap (a fast move can still fill past a stop)');
  else if (ctx.assetClass !== 'equity') row('gap', gap, 'UNKNOWN', 'Market type not known.');
  else {
    const close = clock && finite(clock.closesInMin) ? `close in ${when(clock.closesInMin)}${finite(clock.gapHours) && clock.gapHours > 24 ? `, then ${Math.round(clock.gapHours)} h shut (weekend or holiday)` : ''}`
      : 'market shut now: it reopens at its own price';
    const est = !e || ['NOT_KNOWN', 'IRREGULAR'].includes(e.state) ? null : e;
    const earnings = !est ? 'earnings date not known' : est.state === 'IN_WINDOW' ? `earnings estimated now (window to ${est.window.latestAt.slice(0, 10)})`
      : est.state === 'OVERDUE' ? `earnings window passed ${Math.round(-est.daysToLatest)} days ago with no filing: a release may be close`
        : `earnings estimated in ${Math.round(est.daysToEarliest)}–${Math.round(est.daysToLatest)} days`;
    const facts = `${close}; ${earnings}${est ? ' (estimate from SEC filings, not a calendar)' : ''}`;
    if (!finite(r.earningsDays)) row('gap', gap, 'UNKNOWN', `${facts}; set your earnings window in days.`);
    else if (!est) row('gap', gap, 'UNKNOWN', facts);
    else if (est.state !== 'UPCOMING' || est.daysToEarliest <= r.earningsDays) row('gap', gap, 'FAIL', `${facts} vs your ${r.earningsDays} days`);
    else row('gap', gap, 'PASS', `${facts}: a stop does not protect against an overnight gap`);
  }

  // 8. Overnight financing: needs eToro's fee data.
  row('overnight', 'Overnight cost known', 'UNKNOWN', 'eToro financing not available yet: decide whether you will close before rollover.');

  const count = s => rows.filter(x => x.state === s).length;
  return { model: GATE.version, rows, pass: count('PASS'), fail: count('FAIL'), unknown: count('UNKNOWN'),
    summary: count('FAIL') ? `${count('FAIL')} check${count('FAIL') === 1 ? '' : 's'} failed` : count('UNKNOWN') ? `${count('UNKNOWN')} open` : 'All your checks pass',
    note: 'Your own checklist and thresholds; not advice and not a signal. A pass means your rules are met, not that the trade will work.' };
}

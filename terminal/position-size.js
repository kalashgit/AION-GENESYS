// Position size and R:R arithmetic from the founder's OWN inputs (equity, risk %, entry, invalidation, target).
// It shows what those inputs imply; it never chooses a risk %, a size or a leverage (constitution U04: no advice that
// forces sizing), and it never fills a missing input. Gross figures only: spreads, fees, financing and slippage are not in
// these numbers, and a stop is not a guaranteed fill (a gap can lose more than the risk amount).
export const LEVERAGES = Object.freeze([1, 2, 5, 10]);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const num = value => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value);

export function positionSize(input = {}) {
  const equity = num(input.equity), riskPct = num(input.riskPct), entry = num(input.entry), stop = num(input.stop);
  const target = input.target === '' || input.target === null || input.target === undefined ? null : num(input.target);
  const missing = [['equity', equity], ['riskPct', riskPct], ['entry', entry], ['stop', stop]].filter(([, v]) => !finite(v)).map(([k]) => k);
  if (missing.length) return { status: 'INCOMPLETE', missing };
  if (equity <= 0 || entry <= 0 || stop <= 0) return { status: 'INVALID', reason: 'Equity, entry and invalidation must be positive.' };
  if (riskPct <= 0 || riskPct > 100) return { status: 'INVALID', reason: 'Risk must be above 0% and at most 100% of equity.' };
  if (stop === entry) return { status: 'INVALID', reason: 'Invalidation equals entry: the stop distance is zero.' };
  const side = stop < entry ? 'LONG' : 'SHORT';
  if (target !== null && (!finite(target) || target <= 0 || (side === 'LONG' ? target <= entry : target >= entry))) {
    return { status: 'INVALID', reason: `A ${side.toLowerCase()} target must be ${side === 'LONG' ? 'above' : 'below'} the entry.` };
  }
  const riskAmount = equity * riskPct / 100;
  const stopDistance = Math.abs(entry - stop) / entry;
  const exposure = riskAmount / stopDistance;
  const out = { status: 'OK', side, riskAmount, stopDistance, exposure, units: exposure / entry, exposureToEquity: exposure / equity,
    cashAtLeverage: LEVERAGES.map(leverage => ({ leverage, cash: exposure / leverage, exceedsEquity: exposure / leverage > equity })) };
  if (target !== null) {
    const targetMove = Math.abs(target - entry) / entry;
    Object.assign(out, { targetMove, rewardAtTarget: exposure * targetMove, rr: targetMove / stopDistance,
      // Gross return on the cash put in at each leverage if price reaches the target (before every cost).
      grossReturnOnCash: LEVERAGES.map(leverage => ({ leverage, value: targetMove * leverage })) });
  }
  return out;
}

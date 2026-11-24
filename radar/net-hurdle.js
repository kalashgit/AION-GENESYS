// U04 net-return hurdle: the exit bid needed for a declared net return on allocated capital.
// Exact rational arithmetic over decimal strings (no floating point in the solved values).
// Read-only decision support: it never sizes a position, forces an exit or places an order.

export const HURDLE_MODEL = Object.freeze({
  version: 'u04-net-hurdle/1',
  conventions: Object.freeze({
    ALL_IN_BUDGET: 'A is the all-in entry cash budget including entry fees; R_net = (E - A) / A, where E is exit proceeds after exit fees and remaining costs.',
    PRE_FEE_NOTIONAL: 'N is the pre-fee entry notional at the ask; R_net = (exit proceeds - N - all applicable costs) / N.',
  }),
  spreadPolicy: 'Entry fills at the executable ask and exit at the executable bid; the spread is therefore counted once and never subtracted again.',
  fillPolicy: 'Quotes are indicative. A required exit price or invalidation level is not a guaranteed fill.',
});

const SCALE = 12;
const decimalPattern = /^-?(?:\d+)(?:\.\d+)?$/;

// Rational numbers as normalized BigInt pairs [numerator, denominator>0].
function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; }
function rat(n, d = 1n) {
  if (d === 0n) throw new RangeError('Division by zero');
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d) || 1n;
  return [n / g, d / g];
}
const add = (a, b) => rat(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const sub = (a, b) => rat(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const mul = (a, b) => rat(a[0] * b[0], a[1] * b[1]);
const div = (a, b) => rat(a[0] * b[1], a[1] * b[0]);
const cmp = (a, b) => { const x = a[0] * b[1] - b[0] * a[1]; return x > 0n ? 1 : x < 0n ? -1 : 0; };
const ONE = rat(1n), ZERO = rat(0n);

export function parseDecimal(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Non-finite number');
    value = value.toString();
    if (/e/i.test(value)) throw new TypeError('Exponent notation is not accepted; pass a decimal string');
  }
  if (typeof value !== 'string' || value.length > 40 || !decimalPattern.test(value)) throw new TypeError('Invalid decimal value');
  const negative = value.startsWith('-');
  const [whole, fraction = ''] = (negative ? value.slice(1) : value).split('.');
  const n = BigInt(whole + fraction) * (negative ? -1n : 1n);
  return rat(n, 10n ** BigInt(fraction.length));
}

// Directed rounding to a fixed decimal scale: 'ceil' for prices the founder must reach, 'floor' for returns.
export function formatDecimal([n, d], scale = SCALE, mode = 'floor') {
  const factor = 10n ** BigInt(scale);
  let q = (n * factor) / d;
  const exact = q * d === n * factor;
  if (!exact) {
    if (mode === 'ceil' && n > 0n) q += 1n;
    if (mode === 'floor' && n < 0n) q -= 1n;
  }
  const negative = q < 0n;
  const digits = (negative ? -q : q).toString().padStart(scale + 1, '0');
  const text = scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits;
  return (negative ? '-' : '') + text.replace(/\.?0+$/, '');
}

function ceilToTick(price, tick) {
  const steps = div(price, tick);
  let whole = steps[0] / steps[1];
  if (whole * steps[1] !== steps[0] && steps[0] > 0n) whole += 1n;
  return mul(rat(whole), tick);
}

const required = ['capital', 'entryAsk', 'exitBid', 'entryFeeRate', 'exitFeeRate'];
const optional = ['entryFeeFixed', 'exitFeeFixed', 'otherCosts', 'priceTick', 'invalidationBid', 'targetNet'];

// Returns either { status: 'ABSTAIN', missing, invalid } or the solved hurdle.
export function solveNetHurdle(input = {}) {
  const convention = input.convention ?? 'ALL_IN_BUDGET';
  if (!Object.hasOwn(HURDLE_MODEL.conventions, convention)) throw new TypeError('Unknown capital convention');
  const missing = required.filter(key => input[key] === undefined || input[key] === null || input[key] === '');
  const unknownCosts = Array.isArray(input.unknownCosts) ? input.unknownCosts.filter(item => typeof item === 'string').slice(0, 10) : [];
  const base = { model: HURDLE_MODEL.version, convention, definition: HURDLE_MODEL.conventions[convention],
    spreadPolicy: HURDLE_MODEL.spreadPolicy, fillPolicy: HURDLE_MODEL.fillPolicy, quoteBasis: input.quoteBasis ?? 'UNSPECIFIED' };
  if (missing.length || unknownCosts.length) {
    return { ...base, status: 'ABSTAIN', reason: missing.length ? 'REQUIRED_INPUT_UNKNOWN' : 'COST_COMPONENT_UNKNOWN', missing, unknownCosts };
  }
  const v = {};
  for (const key of [...required, ...optional]) {
    if (input[key] === undefined || input[key] === null || input[key] === '') continue;
    try { v[key] = parseDecimal(input[key]); } catch { throw new TypeError(`Invalid ${key}`); }
  }
  const target = v.targetNet ?? rat(5n, 100n);
  const fe = v.entryFeeRate, fx = v.exitFeeRate;
  const Fe = v.entryFeeFixed ?? ZERO, Fx = v.exitFeeFixed ?? ZERO, C = v.otherCosts ?? ZERO;
  const invalid = [];
  if (cmp(v.capital, ZERO) <= 0) invalid.push('capital must be positive');
  if (cmp(v.exitBid, ZERO) <= 0) invalid.push('exitBid must be positive');
  if (cmp(v.entryAsk, v.exitBid) < 0) invalid.push('entryAsk below exitBid: crossed or inconsistent quote');
  for (const [name, rate] of [['entryFeeRate', fe], ['exitFeeRate', fx]]) {
    if (cmp(rate, ZERO) < 0 || cmp(rate, ONE) >= 0) invalid.push(`${name} must be in [0, 1)`);
  }
  for (const [name, value] of [['entryFeeFixed', Fe], ['exitFeeFixed', Fx], ['otherCosts', C]]) {
    if (cmp(value, ZERO) < 0) invalid.push(`${name} must not be negative`);
  }
  if (cmp(target, rat(-1n)) <= 0) invalid.push('targetNet must exceed -100%');
  if (v.priceTick && cmp(v.priceTick, ZERO) <= 0) invalid.push('priceTick must be positive');
  if (convention === 'ALL_IN_BUDGET' && cmp(v.capital, Fe) <= 0) invalid.push('capital does not cover the fixed entry fee');
  if (invalid.length) return { ...base, status: 'ABSTAIN', reason: 'INVALID_INPUT', missing: [], unknownCosts: [], invalid };

  const ask = v.entryAsk, bid = v.exitBid, capital = v.capital;
  const allIn = convention === 'ALL_IN_BUDGET';
  // Units bought: all-in budget pays (1 + fe) per unit of notional plus the fixed fee once.
  const units = allIn ? div(sub(capital, Fe), mul(ask, add(ONE, fe))) : div(capital, ask);
  const entryFees = allIn ? add(mul(mul(units, ask), fe), Fe) : add(mul(capital, fe), Fe);
  // Costs that remain to be paid from exit proceeds for each convention (entry fee counted exactly once).
  const deducted = allIn ? add(Fx, C) : add(add(Fx, C), entryFees);
  const exitFactor = mul(units, sub(ONE, fx));
  const netReturn = price => div(sub(sub(mul(exitFactor, price), deducted), capital), capital);
  const priceFor = r => div(add(mul(capital, add(ONE, r)), deducted), exitFactor);
  const solved = priceFor(target);
  const breakEven = priceFor(ZERO);
  const tickPrice = v.priceTick ? ceilToTick(solved, v.priceTick) : null;
  const currentNet = netReturn(bid);
  const result = {
    ...base, status: 'SOLVED',
    targetNet: formatDecimal(target, 6),
    units: formatDecimal(units, SCALE, 'floor'),
    entryFees: formatDecimal(entryFees, 8, 'ceil'),
    requiredExitBid: formatDecimal(solved, 8, 'ceil'),
    requiredExitBidAtTick: tickPrice ? formatDecimal(tickPrice, 12, 'ceil') : null,
    breakEvenExitBid: formatDecimal(breakEven, 8, 'ceil'),
    requiredMoveFromBid: formatDecimal(sub(div(solved, bid), ONE), 8, 'ceil'),
    requiredMoveFromAsk: formatDecimal(sub(div(solved, ask), ONE), 8, 'ceil'),
    roundTripSpread: formatDecimal(div(sub(ask, bid), ask), 8, 'ceil'),
    immediateExitNet: formatDecimal(currentNet, 8, 'floor'),
    netAtTick: tickPrice ? formatDecimal(netReturn(tickPrice), 8, 'floor') : null,
    invalidation: null,
  };
  if (v.invalidationBid) {
    result.invalidation = cmp(v.invalidationBid, ZERO) > 0 ? {
      exitBid: formatDecimal(v.invalidationBid, 12),
      netAtInvalidation: formatDecimal(netReturn(v.invalidationBid), 8, 'floor'),
      note: 'Estimated loss if exited at the invalidation bid; gaps and slippage can make the realized loss larger.',
    } : { status: 'INVALID', note: 'invalidationBid must be positive' };
  }
  return result;
}

// Exposed for reconciliation tests only.
export const _exact = Object.freeze({ parseDecimal, rat, add, sub, mul, div, cmp });

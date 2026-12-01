// Tilt guard: the founder's own daily limits checked against the private trade journal. Amber at 75% of a limit, red at
// the limit. A warning on the screen only: it never blocks anything, and Genesis has no order path to block.
// Days are the TV's local calendar day. Closed trades whose costs are not confirmed still count (an unknown cost can only
// make a loss larger), and the panel says how many there are.
export const TILT = Object.freeze({ amber: 0.75, red: 1 });
const finite = value => typeof value === 'number' && Number.isFinite(value);
const LEVEL = { ok: 0, amber: 1, red: 2 };

export const localDay = (ms, timeZone) => new Date(ms).toLocaleDateString('en-CA', timeZone ? { timeZone } : undefined);

function level(value, limit) {
  if (!finite(limit) || limit <= 0) return null;
  const ratio = value / limit;
  return { value, limit, ratio, level: ratio >= TILT.red ? 'red' : ratio >= TILT.amber ? 'amber' : 'ok' };
}

// trades: journal summary rows (scored). limits: { dailyLoss, currency, maxTrades, maxConsecutiveLosses }.
export function tiltState(trades, limits = {}, nowMs = Date.now(), timeZone = undefined) {
  const today = localDay(nowMs, timeZone);
  const live = (trades ?? []).filter(t => t.status !== 'VOID');
  const openedToday = live.filter(t => t.openedAt && localDay(Date.parse(t.openedAt), timeZone) === today);
  const closed = live.filter(t => t.status === 'CLOSED' && t.closedAt).sort((a, b) => Date.parse(b.closedAt) - Date.parse(a.closedAt));
  const closedToday = closed.filter(t => localDay(Date.parse(t.closedAt), timeZone) === today);
  const currency = limits.currency || 'USD';
  const pnlToday = closedToday.filter(t => t.currency === currency && finite(t.pnl)).reduce((sum, t) => sum + t.pnl, 0);
  let streak = 0;
  for (const t of closed) { if (finite(t.rNet) && t.rNet < 0) streak += 1; else break; }
  const checks = {
    dailyLoss: level(Math.max(0, -pnlToday), Number(limits.dailyLoss)),
    trades: level(openedToday.length, Number(limits.maxTrades)),
    consecutiveLosses: level(streak, Number(limits.maxConsecutiveLosses)),
  };
  const worst = Object.values(checks).filter(Boolean).reduce((w, c) => (LEVEL[c.level] > LEVEL[w] ? c.level : w), 'ok');
  return { day: today, currency, pnlToday: Math.round(pnlToday * 100) / 100, tradesToday: openedToday.length, closedToday: closedToday.length,
    consecutiveLosses: streak, costIncompleteToday: closedToday.filter(t => !t.costsComplete).length,
    otherCurrenciesToday: [...new Set(closedToday.filter(t => t.currency !== currency).map(t => t.currency))],
    checks, level: Object.values(checks).some(Boolean) ? worst : 'NO_LIMITS_SET' };
}

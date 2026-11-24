// T01-T21 technology roles for the Sources page, projected from the audited requirement crosswalk.
import { readFileSync } from 'node:fs';

const NAMES = { T01: 'TA-Lib', T02: 'talipp', T03: 'Langfuse', T04: 'FinanceToolkit', T05: 'Polars', T06: 'CCXT', T07: 'Lightweight Charts',
  T08: 'Pydantic AI', T09: 'Backtrader MCP', T10: 'LangGraph', T11: 'hftbacktest', T12: 'Wickra', T13: 'QuantConnect LEAN', T14: 'TraderWAI Charts',
  T15: 'Repo Radar', T16: 'Market Data MCP', T17: 'NautilusTrader', T18: 'Freqtrade', T19: 'Backtesting.py', T20: 'VectorBT' };
let cached;

export function technologyStatus(path = new URL('../docs/omega/MVP-CROSSWALK.json', import.meta.url)) {
  if (cached && cached.path === String(path)) return cached.value;
  const crosswalk = JSON.parse(readFileSync(path, 'utf8'));
  const row = id => crosswalk.rows.find(item => item.id === id);
  const technologies = Object.entries(NAMES).map(([gate, name]) => {
    const role = row(`${gate}.01`), record = row(`${gate}.02`);
    return { gate, name, role: role?.requirement ?? null, status: role?.status ?? 'OPEN', recordStatus: record?.status ?? 'OPEN',
      blocker: role?.blocker ?? null, evidence: role?.evidence?.basis ?? null, code: role?.code ?? [] };
  });
  const counts = {};
  for (const item of technologies) counts[item.status] = (counts[item.status] ?? 0) + 1;
  const value = { source: 'docs/omega/MVP-CROSSWALK.json', candidate: crosswalk.candidate_commit, technologies, counts,
    note: 'Role statuses are evidence snapshots from the crosswalk; none is independently reviewed. A reference or held role is not an active package.' };
  cached = { path: String(path), value };
  return value;
}

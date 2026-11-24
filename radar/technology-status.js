// T01-T21 technology roles for the Sources page: crosswalk gate status joined with the T21 technology register.
import { readFileSync } from 'node:fs';

const NAMES = { T01: 'TA-Lib', T02: 'talipp', T03: 'Langfuse', T04: 'FinanceToolkit', T05: 'Polars', T06: 'CCXT', T07: 'Lightweight Charts',
  T08: 'Pydantic AI', T09: 'Backtrader MCP', T10: 'LangGraph', T11: 'hftbacktest', T12: 'Wickra', T13: 'QuantConnect LEAN', T14: 'TraderWAI Charts',
  T15: 'Repo Radar', T16: 'Market Data MCP', T17: 'NautilusTrader', T18: 'Freqtrade', T19: 'Backtesting.py', T20: 'VectorBT' };
const CROSSWALK = new URL('../docs/omega/MVP-CROSSWALK.json', import.meta.url);
const REGISTER = new URL('../docs/omega/technology-register.json', import.meta.url);
let cached;

export function technologyStatus(path = CROSSWALK, registerPath = REGISTER) {
  const key = `${path}|${registerPath}`;
  if (cached && cached.key === key) return cached.value;
  const crosswalk = JSON.parse(readFileSync(path, 'utf8'));
  const register = JSON.parse(readFileSync(registerPath, 'utf8'));
  const row = id => crosswalk.rows.find(item => item.id === id);
  const entry = gate => register.technologies.find(item => item.gate === gate);
  const technologies = Object.entries(NAMES).map(([gate, name]) => {
    const role = row(`${gate}.01`), record = row(`${gate}.02`), reg = entry(gate);
    return { gate, name, role: role?.requirement ?? null, status: role?.status ?? 'OPEN', recordStatus: record?.status ?? 'OPEN',
      blocker: role?.blocker ?? null, evidence: role?.evidence?.basis ?? null, code: role?.code ?? [],
      registerStatus: reg?.status ?? null, category: reg?.category ?? null, decision: reg?.decision ?? null,
      founderApprovalRequired: reg?.founderApprovalRequired ?? true, nextAction: reg?.nextAction ?? null };
  });
  const counts = {};
  for (const item of technologies) counts[item.status] = (counts[item.status] ?? 0) + 1;
  const value = { source: 'docs/omega/MVP-CROSSWALK.json + docs/omega/technology-register.json', candidate: crosswalk.candidate_commit, technologies, counts,
    registerCounts: register.counts,
    note: 'Role statuses are evidence snapshots from the crosswalk; none is independently reviewed. A reference or held role is not an active package.' };
  cached = { key, value };
  return value;
}

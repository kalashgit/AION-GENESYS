# FEAT02 reproducible execution

Status: implemented paper research, no approved strategy or learned improvement.
Registry frozen before results at checkpoint 80a1579; SHA256
058dfa38f87fccb49e621ca12521609e0e9ddc03e0689570a2d9e13d9567768b.
Original PR84 fixtures/results and protected 5% objective remain unchanged.

## Run

Use Python 3.12 and the reviewed optional talipp pin (MIT):

```sh
python -m venv .venv
.venv/bin/pip install --no-deps 'git+https://github.com/nardew/talipp.git@f65d5460d61e32ea3e3ae265d3b8fc4c664b06b5'
.venv/bin/python -m unittest discover -s tests/research_math -v
.venv/bin/python -m scripts.run_feat02 --output-dir /tmp/feat02-unique-run
```

Commit tracked edits first. The runner records exact HEAD and refuses dirty tracked
files. Output directory must be new: files use exclusive creation to preserve prior
runs. `--native-only` runs 315 trials without optional talipp; full run executes 630:
15 new development worlds × 2 backends × (5 rules + cash + passive) × 3 costs.
No model, market-data, broker or other network calls occur during execution.
Dependency installation is separate; no new paid services are provisioned.

`campaign.json` retains all per-world trials, intents, decision/source hashes,
full 865-value equity paths, per-fill prices/quantities/times, closed PnLs, fee,
spread and slippage dollars, canonical metric truths and paired attribution.
`inspection.json` contains phone/TV display results and per-world scores;
`system2-local-trace.json` records deterministic review, not an LLM invocation.
Both native and talipp math are compared at every emitted 1m, 5m and 1h event;
economic equality is checked on intents, receipts and the full independent ledger.
Benchmarks use separate processes, 200 warmup + 10,000 measured events per backend,
report p50/p95/p99 wall update+5m-rule latency, CPU and process peak RSS.
RSS includes interpreter/import overhead; phone, TV and network latency are unmeasured.

## Inspection

```sh
cd terminal
npm ci
npm run dev
```

Open `http://127.0.0.1:5173/feat02.html`, choose generated `inspection.json`.
Local files remain in the browser; no upload or execution controls. Production
Vite build also includes this page. Phone/TV tests load the actual generated report:

```sh
FEAT02_INSPECTION=/tmp/feat02-unique-run/inspection.json npx playwright test tests/browser/feat02.spec.js --reporter=line
```

Other terminal suites use a small committed fixture derived from a genuine run,
with its original source SHA and report digest. It is not a current CI attestation.

## Local observed results (new development worlds)

Mean portfolio net percentages; not sealed confirmation or statistically established
market edge. Fixed $1000 initial cash, $100 all-in long budget, one position, no
leverage, next 5m-open fills; fees 10bps/side, slippage 5bps/side, full spread 10bps.
All components scale together at 2× and 5×.

| Rule | 1× net % | 2× net % | 5× net % | Round trips per cost level |
|---|---:|---:|---:|---:|
| Existing Genesis EMA breakout | -0.805462 | -1.566053 | -3.829681 | 287 |
| RSI entry filter | -0.620130 | -1.261700 | -3.171106 | 242 |
| ATR cost filter | 0 | 0 | 0 | 0 |
| Donchian confirmation | -0.552527 | -1.013396 | -2.385007 | 174 |
| Closed-bar ATR exit | -0.817454 | -1.580659 | -3.852065 | 288 |
| Cash | 0 | 0 | 0 | 0 |
| Capped passive | -0.095114 | -0.134654 | -0.252332 | 15 |

No world reaches +5% under any rule. Entry selectivity reduces losses but does
not beat cash on average. The ATR threshold abstains everywhere; it provides no
positive trading edge. ATR exit worsens mean net. No winner is auto-selected.
At 1× Donchian beats passive in only 3/15 worlds (Genesis 2/15, RSI 2/15).
PR84's -0.833314% EMA reference used DIFFERENT development seeds: do not attribute
the difference to code improvement. On the new matched worlds, RSI changes mean
net by +0.185332pp, Donchian +0.252935pp, ATR exit -0.011992pp versus Genesis.

Full artifacts give each world's expectancy, PF, average win/loss, win probability,
turnover, drawdown, exposure, no-entry ratio, omitted losing/winning baseline
trades and later entries. The latter are descriptive: filter effect and available
capacity can change later opportunities; delayed-entry causation is not identified.
Sharpe/Sortino/Calmar are N/A for 72 hours. No predictive decision accuracy is
invented for any timeframe; there is no registered model forecast/label endpoint.

## System 1 and System 2

System 1 applies the frozen registered paper rule to completed 5m observations.
The existing forecast router is actually invoked and continues to ABSTAIN without
a calibrated forecast. There is no inferred probability from RSI/ATR and no order
authority. New paper intents do not bypass live risk guards because no broker path
exists here. 1m/1h are causal observed features, not additional unregistered strategies.

System 2 is a deterministic after-outcome review of actual canonical T03 receipts,
not genuine deeper model inference. The immutable proposal cites a losing trade,
world/source/experiment/registry/receipt hashes and paired outcomes. A bounded
RSI-ceiling change (70→65) is proposed for human review and a NEW development
registration. It is not applied, tuned or evaluated on these observed worlds.
No genuine learning, prompt/model checkpoint, tokens or approved review receipt
is fabricated. Existing I03 contracts and metric-truth proposal guard are reused;
no new agent framework or changes to evaluation custody are required.

## External blockers and rights

- Backtrader MCP: `BLOCKED_MCP_UNAVAILABLE`. Local independent Decimal reviewer
  verifies entries/exits, equity, MDD, turnover and costs; not Backtrader or an
  independent evaluator owner. Concurrent PR87 supplies an installer/doctor,
  not connected-host tools or a source-matched FEAT02 audit. Its four-file diff
  versus PR84 was reviewed; no FEAT02 implementation was recovered there and
  the branch remains untouched. No host restart/config change is assumed.
- Langfuse: `NOT_CONNECTED`. Only guidance skill exposed; no project trace CRUD,
  endpoint, credentials or confirmed privacy config. Local JSON only; model calls 0.
- Source is explicitly owned synthetic OHLCV, not exchange-authenticated market
  evidence. SHA256 binds contents/lineage, not external provider authenticity.
  Talipp code's MIT license grants no financial-data training rights.
- No L2/L3 queue data, Polars, hftbacktest, CCXT, PydanticAI, screenshot-repo code,
  FinanceToolkit, TraderWAI or other optional framework is introduced. Negative
  fixtures reject full-sample scaler and target-as-predictor leakage.
- Protected evaluation, vendor source hashes, original strategy baselines and
  risk controls remain untouched. No paid API, real feed, inference, training,
  live trading, deployment or merge. Runtime use is CPU-only local/Actions work;
  no external metered API calls, Actions usage depends on repository plan.

Rollback: close draft PR86 or revert its additive commits; no data migration,
service configuration or vendor modifications. Next decision: review negative
results and MCP connection separately; independent confirmation requires its
own preregistration and evaluator custody, never reusing this development partition.

## Preserved verification failures

The first local check failed on a test comparing Decimal text `0.000000000` to
`0`; fixed by comparing numeric zero. No strategy/result change. At 541c5bf,
Actions runs 45141314931 and 45141325430 retained the complete 630 trials but
failed the 390px viewer overflow check. Fixed paragraph hash wrapping, then all
three local artifact browser checks passed. An actual derived fixture now runs
these checks in generic terminal suites too, without adding optional skips.
No failing experiment or prior CI history was rewritten or deleted.

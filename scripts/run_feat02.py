"""Reproducible no-network FEAT02 runner; optional pinned talipp comparison."""
import argparse
from dataclasses import asdict
import json
from pathlib import Path
import platform
import resource
import subprocess
import sys
from time import perf_counter_ns, process_time_ns

from genesis_knowledge.market_replay.indicator_families import FamilyFeatureStream
from genesis_knowledge.market_replay.upstream_indicators import ClosedMinute
from research_math.feat02.protocol import REGISTRY_HASH, digest
from research_math.feat02.campaign import campaign
from research_math.feat02.decisions import fast_decision


def benchmark(backend):
    stream = FamilyFeatureStream(backend=backend)
    samples = []
    frames = {60000:0,300000:0,3600000:0}
    cpu_start = process_time_ns()
    for i in range(10200):
        close = 100+(i*31 % 350)/1000+i/100000
        candle = ClosedMinute(1800000000000+i*60000,str(close),str(close+.1),str(close-.1),str(close),"2.5",1800000000000+(i+1)*60000)
        begin = perf_counter_ns()
        emitted = stream.append(candle)
        for row in emitted:
            frames[row["frame_ms"]] += 1
            if row["frame_ms"] == 300000:
                fast_decision(row,"genesis_ema")
        elapsed = perf_counter_ns()-begin
        if i >= 200:
            samples.append(elapsed/1e6)
    samples.sort()
    return {"backend": backend, "events": len(samples), "warmup_events":200,
            "p50_ms":samples[int((len(samples)-1)*.50)],
            "p95_ms":samples[int((len(samples)-1)*.95)],
            "p99_ms":samples[int((len(samples)-1)*.99)],
            "process_cpu_ms":(process_time_ns()-cpu_start)/1e6,
            "process_peak_rss_kib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
            "frames":frames,"scope":"FEATURE_UPDATE_PLUS_5M_PAPER_DECISION_CPU_NOT_DEVICE_OR_NETWORK"}


def write_new(path, value):
    """Immutable run outputs: fail instead of overwriting old evidence."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x",encoding="utf8") as out:
        json.dump(value,out,sort_keys=True,indent=2,allow_nan=False)
        out.write("\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-dir", type=Path)
    parser.add_argument("--native-only", action="store_true")
    parser.add_argument("--benchmark", choices=("stdlib","talipp"))
    args = parser.parse_args()
    if args.benchmark:
        print(json.dumps(benchmark(args.benchmark)))
        return
    if args.output_dir is None:
        parser.error("--output-dir required")
    backends = ("stdlib",) if args.native_only else ("stdlib","talipp")
    sha = subprocess.check_output(["git","rev-parse","HEAD"],text=True).strip()
    if subprocess.check_output(["git","status","--porcelain","--untracked-files=no"],text=True).strip():
        raise SystemExit("Commit implementation before research execution")
    benchmarks = [json.loads(subprocess.check_output([sys.executable,"-m","scripts.run_feat02","--benchmark",b],text=True)) for b in backends]
    results = campaign(backends)
    results["source_commit"] = sha
    results["python_version"] = platform.python_version()
    results["benchmark"] = benchmarks
    results["content_sha256"] = digest(results)
    write_new(args.output_dir/"campaign.json",results)
    view = {k:results[k] for k in ("schema","experiment_id","source_commit","registry_sha256","summary","regime_summary","trial_count","benchmark","system2_proposal","backtrader_mcp","langfuse","holdout_access","live_orders","model_calls","training_runs","can_promote","decision_accuracy","limitations")}
    view["full_report_sha256"] = results["content_sha256"]
    view["worlds"] = [{"world_id":w["world_id"],"regime":w["regime"],"source_sha256":w["source_sha256"],
                       "parity_max_abs_error":w["parity_max_abs_error"],"feature_count_by_frame":w["feature_count_by_frame"],
                       "cases":[{"strategy":c["strategy"],"backend":c["backend"],"cost_multiplier":c["cost_multiplier"],"score":c["score"],"receipt_sha256":c["receipt_sha256"],"attribution":c.get("attribution")} for c in w["cases"]]} for w in results["worlds"]]
    write_new(args.output_dir/"inspection.json",view)
    write_new(args.output_dir/"system2-local-trace.json",{
        "schema":"GenesisLocalReviewTrace/1","network_calls":0,"langfuse":"NOT_CONNECTED",
        "kind":"DETERMINISTIC_REVIEW_NOT_MODEL_INFERENCE","experiment_id":results["experiment_id"],
        "source_commit":sha,"registry_sha256":REGISTRY_HASH,"proposal":results["system2_proposal"],
        "tokens":None,"model_checkpoint":None,"prompt_version":None,"review_receipt":None})
    print(json.dumps({"source_commit":sha,"trials":results["trial_count"],"summary":results["summary"],"benchmark":results["benchmark"]},indent=2))


if __name__ == "__main__":
    main()

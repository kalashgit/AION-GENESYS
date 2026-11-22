"""Owned, offline I04 tests and bounded 10-events/s WAL commit measurement."""
import argparse
import hashlib
import json
import os
import platform
import resource
import socket
import statistics
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from research_store.store import EvidenceStore
from research_store.custody import deployment_readiness


def persist(dest, report):
    (dest / 'receipt.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, sort_keys=True))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', required=True)
    parser.add_argument('--legacy')
    args = parser.parse_args()
    dest = Path(args.out)
    dest.mkdir(parents=True, exist_ok=False, mode=0o700)
    start = time.monotonic()
    report = {
        'schema': 'EvidenceStoreAcceptance/1',
        'source_sha': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip(),
        'working_tree_dirty': bool(subprocess.check_output(['git', 'status', '--porcelain'], cwd=ROOT, text=True).strip()),
        'deployment': deployment_readiness(),
        'model_inference_calls': 0,
        'paid_endpoints_called': 0,
    }
    network_guard = 'NOT_ENABLED'
    if getattr(socket, '_aion_offline_guard', False):
        try:
            socket.create_connection(('127.0.0.1', 9))
        except RuntimeError as error:
            if str(error) != 'OFFLINE_NETWORK_DENIED':
                raise
            network_guard = 'PROCESS_SOCKET_GUARD_PROBED'
        else:
            raise SystemExit('Offline guard did not deny')
    if os.environ.get('GITHUB_ACTIONS') == 'true' and network_guard == 'NOT_ENABLED':
        raise SystemExit('CI requires active socket guard')
    suite = unittest.defaultTestLoader.discover(str(ROOT / 'tests/store'))
    with (dest / 'tests.log').open('w') as stream:
        result = unittest.TextTestRunner(stream=stream, verbosity=2).run(suite)
    report.update({
        'software_tests': 'PASS' if result.wasSuccessful() else 'FAIL',
        'tests_run': result.testsRun,
        'skips': [{'test': str(test), 'reason': why} for test, why in result.skipped],
    })
    if not result.wasSuccessful() or (os.environ.get('GITHUB_ACTIONS') == 'true' and result.skipped):
        report['status'] = 'SOFTWARE_TESTS_FAILED_OR_REQUIRED_CHECK_SKIPPED'
        persist(dest, report)
        print((dest / 'tests.log').read_text(), file=sys.stderr)
        return 1
    from test_store import StoreTests
    report['restart_trials'] = StoreTests.restart_receipt
    report['recovery_fixture_ms'] = StoreTests.recovery_elapsed_ms
    with tempfile.TemporaryDirectory(prefix='aion-owned-store-') as tmp:
        with EvidenceStore(Path(tmp) / 'store') as store:
            h = store.put_artifact(b'owned synthetic benchmark payload')
            times = []
            clock = time.monotonic()
            for i in range(100):
                remaining = clock + i / 10 - time.monotonic()
                if remaining > 0:
                    time.sleep(remaining)
                before = time.perf_counter()
                store.append_event('benchmark', f'benchmark-{i}', i, h, outbox_key=f'benchmark-effect-{i}')
                times.append((time.perf_counter() - before) * 1000)
            p95 = sorted(times)[94]
            report['benchmark'] = {
                'samples': len(times),
                'target_events_per_second': 10,
                'commit_p95_ms': p95,
                'commit_median_ms': statistics.median(times),
                'sample_ms': times,
                'journal_mode': store.db.execute('PRAGMA journal_mode').fetchone()[0],
                'synchronous': store.db.execute('PRAGMA synchronous').fetchone()[0],
                'head_sha256': store._head('benchmark')[1],
                'slo_passed': p95 <= 100,
            }
            legacy = None
            if args.legacy:
                raw = Path(args.legacy).read_bytes()
                imported = store.import_legacy(raw, event_id='pinned-lab-import')
                if store.get_artifact(imported['original_sha256']) != raw:
                    raise SystemExit('Legacy byte mismatch')
                legacy = {'sha256': hashlib.sha256(raw).hexdigest(), 'trust': 'UNVERIFIED_SOURCE_REPORTED', 'original_bytes_preserved': True}
            report.update({
                'receipt_verification': 'EPHEMERAL_TEST_KEY_ONLY_NOT_INDEPENDENT',
                'complete_chain_rewrite': 'REJECTED_BY_PINNED_TEST_ANCHOR',
                'legacy_lab_import': legacy,
            })
    own = resource.getrusage(resource.RUSAGE_SELF)
    children = resource.getrusage(resource.RUSAGE_CHILDREN)
    report['runtime'] = {
        'python': platform.python_version(),
        'platform': platform.platform(),
        'cpu_count': os.cpu_count(),
        'network_guard': network_guard,
        'self_user_cpu_seconds': own.ru_utime,
        'self_system_cpu_seconds': own.ru_stime,
        'children_user_cpu_seconds': children.ru_utime,
        'children_system_cpu_seconds': children.ru_stime,
        'self_maxrss_kib': own.ru_maxrss,
        'children_max_single_process_rss_kib': children.ru_maxrss,
    }
    report['elapsed_seconds'] = time.monotonic() - start
    report['status'] = 'SOFTWARE_VERIFIED_EXTERNAL_CUSTODY_BLOCKED' if p95 <= 100 else 'COMMIT_LATENCY_SLO_FAILED'
    # Preserve measurements even if the SLO fails. A green software check is
    # never an independent custody approval or permission to advance I05.
    persist(dest, report)
    return 0 if p95 <= 100 else 1


if __name__ == '__main__':
    raise SystemExit(main())

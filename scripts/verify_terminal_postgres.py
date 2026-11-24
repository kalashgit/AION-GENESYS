"""Compare the Terminal's storage invariants on a disposable local PostgreSQL server."""

import argparse
import concurrent.futures
import json
from pathlib import Path
import shlex
import subprocess
from tempfile import TemporaryDirectory
from time import monotonic


SCHEMA = """
CREATE TABLE receipt (id text PRIMARY KEY, payload text NOT NULL);
CREATE TABLE outbox (receipt_id text PRIMARY KEY REFERENCES receipt(id));
CREATE TABLE queue (id integer PRIMARY KEY);
INSERT INTO queue VALUES (1),(2);
"""
RETRY = """
WITH inserted AS (
    INSERT INTO receipt VALUES ('owned-retry', 'sample') ON CONFLICT DO NOTHING RETURNING id
)
INSERT INTO outbox SELECT id FROM inserted ON CONFLICT DO NOTHING;
"""
COUNTS = "SELECT (SELECT count(*) FROM receipt), (SELECT count(*) FROM outbox);"


def verify(bin_dir: Path, share: Path, library: Path | None) -> dict:
    with TemporaryDirectory(prefix="oracle-pg-storage-") as scratch:
        root = Path(scratch)
        data, socket = root / "data", root / "socket"
        socket.mkdir(mode=0o700)
        env = {"LC_ALL": "C.UTF-8", "PATH": "/usr/bin:/bin", "PGOPTIONS": "-c statement_timeout=5000"}
        if library:
            env["LD_LIBRARY_PATH"] = str(library)

        def command(program, *args, **options):
            return subprocess.run([str(bin_dir / program), *args], env=env, timeout=20,
                                  text=True, capture_output=True, check=True, **options).stdout

        sql = [str(bin_dir / "psql"), "-XqAt", "-v", "ON_ERROR_STOP=1", "-h", str(socket), "-d", "postgres"]

        def query(statement):
            return subprocess.run(sql, input=statement, env=env, timeout=10, text=True,
                                  capture_output=True, check=True).stdout.strip()

        def start():
            settings = shlex.join(["-c", "listen_addresses=", "-c", f"unix_socket_directories={socket}",
                                   "-c", "fsync=on", "-c", "synchronous_commit=on", "-c", "full_page_writes=on"])
            command("pg_ctl", "-D", str(data), "-l", str(root / "server.log"), "-o", settings, "-w", "-t", "12", "start")

        def stop(mode):
            command("pg_ctl", "-D", str(data), "-w", "-t", "12", "-m", mode, "stop")

        def expect(actual, expected):
            if actual != expected:
                raise RuntimeError(f"Storage invariant failed. Expected {expected!r}, got {actual!r}")

        command("initdb", "-D", str(data), "-L", str(share), "-A", "trust", "--no-instructions")
        writer = None
        try:
            start()
            version = query("SHOW server_version;")
            expect(query("SHOW fsync; SHOW synchronous_commit; SHOW full_page_writes;"), "on\non\non")
            query(SCHEMA + "BEGIN; INSERT INTO receipt VALUES ('owned-seed','sample'); "
                  "INSERT INTO outbox VALUES ('owned-seed'); COMMIT;")
            writer = subprocess.Popen(sql, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                      env=env, text=True)
            writer.stdin.write("BEGIN; INSERT INTO receipt VALUES ('owned-interrupted','sample'); "
                               "INSERT INTO outbox VALUES ('owned-interrupted'); "
                               "SELECT id FROM queue WHERE id=1 FOR UPDATE;\n")
            writer.stdin.flush()
            expect(writer.stdout.readline().strip(), "1")
            expect(query(COUNTS), "1|1")
            expect(query("SELECT id FROM queue ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED;"), "2")
            stop("immediate")
            writer.stdin.close()
            writer.wait(timeout=10)
            started = monotonic()
            start()
            restart_ms = round((monotonic() - started) * 1000)
            expect(query(COUNTS), "1|1")
            with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
                list(executor.map(query, [RETRY] * 8))
            expect(query(COUNTS), "2|2")
            return {
                "postgresql": version,
                "evidence": "OWNED_SYNTHETIC",
                "reader_saw_only_committed_rows": True,
                "independent_lease_row_skipped_locked": True,
                "atomic_outbox_survived_immediate_restart": True,
                "interrupted_transaction_rolled_back": True,
                "concurrent_idempotent_retries": 8,
                "restart_ms": restart_ms,
            }
        finally:
            if writer:
                if writer.poll() is None:
                    writer.terminate()
                    writer.wait(timeout=10)
                for stream in (writer.stdin, writer.stdout, writer.stderr):
                    stream.close()
            if (data / "postmaster.pid").exists():
                stop("fast")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bin", type=Path, required=True)
    parser.add_argument("--share", type=Path, required=True)
    parser.add_argument("--library", type=Path)
    arguments = parser.parse_args()
    print(json.dumps(verify(arguments.bin.resolve(), arguments.share.resolve(),
                            arguments.library.resolve() if arguments.library else None), indent=2))

#!/usr/bin/env python3
"""Builds the site and runs every test, one group after another. Exit code 0 only if everything passed.

Usage:
    python scripts/test_all.py              # all groups
    python scripts/test_all.py browser fun  # only these browser groups

Groups run one at a time on purpose: several Chrome windows at once starve the timing of real-time games.
"""
from __future__ import annotations

import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
E2E = ["pages", "browser", "kit-games", "rush-arena", "wayblocker", "party", "replay", "share", "fun", "account"]
PORTS = {"site": 8781, "login": 8782}


def run(name: str, cmd: list[str], env: dict | None = None, limit: int = 1500) -> bool:
    began = time.time()
    try:
        p = subprocess.run(cmd, cwd=ROOT, env={**os.environ, **(env or {})}, capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=limit)
        out, code = p.stdout + p.stderr, p.returncode
    except subprocess.TimeoutExpired as ex:
        out, code = f"no answer after {limit} s\n{ex.stdout or ''}", 1
    count = re.findall(r"^\S? ?(?:pass|tests?) (\d+)|^Ran (\d+)", out, re.M)
    print(f"{'PASS' if code == 0 else 'FAIL'}  {name:12} {max([int(a or b) for a, b in count] or [0]):4} tests  {time.time() - began:5.0f} s", flush=True)
    if code:
        print(re.sub(r"(?m)^(✔|ℹ).*\n", "", out)[-6000:], flush=True)
    return code == 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    wanted, py, ok, servers = sys.argv[1:], sys.executable, True, []
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        for name, port in PORTS.items():
            cmd = [py, "scripts/build_static_site.py", "--base-url", f"http://127.0.0.1:{port}", "--base-path", "/", "--mp-server=", "--out", f"{tmp}/{name}"]
            ok &= run(f"build {name}", cmd + (["--demo-login"] if name == "login" else []))
            ok &= run(f"links {name}", [py, "scripts/check_site.py", f"{tmp}/{name}", "/"])
        if not wanted:
            ok &= run("python", [py, "-m", "unittest", "discover", "-s", "tests"])
            ok &= run("rules", ["node", "--test", *map(str, sorted((ROOT / "tests/js").glob("*.test.js")))])
        try:
            for name, port in PORTS.items():
                servers.append(subprocess.Popen([py, "scripts/serve.py", str(port), f"{tmp}/{name}"], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
                for _ in range(100):
                    try:
                        urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=2)
                        break
                    except OSError:
                        time.sleep(0.2)
            for t in wanted or E2E:
                port = PORTS["login" if t == "account" else "site"]
                ok &= run(t, ["node", "--test", "--test-force-exit", f"tests/e2e/{t}.e2e.js"], {"BASE_URL": f"http://127.0.0.1:{port}/"})
        finally:
            for s in servers:
                s.terminate()
                s.wait()
    print("ALL PASSED" if ok else "SOMETHING FAILED")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

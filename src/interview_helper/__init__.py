"""The one command: serve the app and open it in the browser.

    ./run                       # or: uv run interview-helper
    ./run --port 9000 --no-open

The app is a static folder (index.html and friends at the repository root). It has to be served rather than
opened as a file, because the in-page Python runs in a worker that browsers refuse to start from file://.
Standard library only, so it needs nothing installed.

It also runs the languages the browser cannot (Go, Java, C++, Rust, Ruby, TypeScript) with the toolchains you
have installed, as listed in runners.json. Only the page this server serves can ask: requests need a token that
other sites cannot read, and a Host header naming this machine. It is switched off when serving to the network.
"""
from __future__ import annotations

import argparse
import functools
import http.server
import json
import os
import pathlib
import re
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import webbrowser

ROOT = pathlib.Path(__file__).resolve().parents[2]
TOKEN = secrets.token_urlsafe(24)
RUN_LOCK = threading.Lock()                 # one program at a time
COMPILE_SECONDS, RUN_SECONDS, OUTPUT_LIMIT = 90, 10, 2_000_000
FILE_NAME = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.-]{0,60}$")


def version_at_least(cmd: str, minimum: str) -> bool:
    try:
        out = subprocess.run([cmd, "--version"], capture_output=True, text=True, timeout=10).stdout
    except (OSError, subprocess.SubprocessError):
        return False
    found = re.search(r"(\d+)\.(\d+)", out)
    return bool(found) and tuple(map(int, found.groups())) >= tuple(map(int, minimum.split(".")))


def available_runners() -> dict[str, dict]:
    """Each language's first way of running that is installed on this machine."""
    table = json.loads((ROOT / "runners.json").read_text())
    found = {}
    for lang, ways in table.items():
        if lang.startswith("_"):
            continue
        for way in ways:
            if shutil.which(way["needs"]) and (not way.get("min") or version_at_least(way["needs"], way["min"])):
                found[lang] = way
                break
    return found


def run_program(way: dict, files: dict[str, str]) -> dict:
    """Write the files to a fresh folder and run the steps; the last step's output is the program's."""
    with tempfile.TemporaryDirectory(prefix="interview-run-") as tmp:
        for name, text in files.items():
            (pathlib.Path(tmp) / name).write_text(text)
        start = time.monotonic()
        for i, step in enumerate(way["steps"]):
            last = i == len(way["steps"]) - 1
            with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
                proc = subprocess.Popen(step, cwd=tmp, stdout=out, stderr=err, stdin=subprocess.DEVNULL, start_new_session=True)
                try:
                    code, timed_out = proc.wait(timeout=RUN_SECONDS if last else COMPILE_SECONDS), False
                except subprocess.TimeoutExpired:
                    os.killpg(proc.pid, signal.SIGKILL)
                    code, timed_out = proc.wait(), True
                out.seek(0)
                err.seek(0)
                stdout = out.read(OUTPUT_LIMIT).decode(errors="replace")
                stderr = err.read(OUTPUT_LIMIT).decode(errors="replace")
            if not last and code != 0:
                return {"phase": "compile", "code": code, "stdout": stdout, "stderr": stderr, "timedOut": timed_out}
        return {"phase": "run", "code": code, "stdout": stdout, "stderr": stderr, "timedOut": timed_out,
                "ms": round((time.monotonic() - start) * 1000)}


class Handler(http.server.SimpleHTTPRequestHandler):
    runners: dict[str, dict] = {}
    hosts: set[str] = set()                 # the Host headers that name this server; empty: running is off

    def send_json(self, status: int, body: dict) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def trusted(self) -> bool:
        # A Host check stops DNS rebinding (another site's name pointed at 127.0.0.1); without CORS headers, other
        # sites cannot read the token either.
        return self.headers.get("Host", "") in self.hosts

    def do_GET(self) -> None:
        if self.path == "/api/langs":
            if not self.trusted():
                return self.send_json(403, {"error": "running code is only available on this machine"})
            return self.send_json(200, {"token": TOKEN, "langs": {k: v["needs"] for k, v in self.runners.items()}})
        super().do_GET()

    def do_POST(self) -> None:
        if self.path != "/api/run":
            return self.send_json(404, {"error": "not found"})
        if not self.trusted() or not secrets.compare_digest(self.headers.get("X-Token", ""), TOKEN):
            return self.send_json(403, {"error": "not allowed"})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size > 5_000_000:
                raise ValueError("too large")
            req = json.loads(self.rfile.read(size))
            way = self.runners.get(req["lang"])
            files = req["files"]
            if not way:
                return self.send_json(400, {"error": f"no toolchain for {req['lang']} on this machine"})
            if not isinstance(files, dict) or not files or len(files) > 20 or not all(FILE_NAME.match(n) and isinstance(t, str) for n, t in files.items()):
                raise ValueError("bad files")
        except (ValueError, KeyError, TypeError) as e:
            return self.send_json(400, {"error": f"bad request: {e}"})
        with RUN_LOCK:
            self.send_json(200, {"tool": way["needs"], **run_program(way, files)})

    def end_headers(self) -> None:
        # Always revalidate: an edit to a lesson or a stylesheet shows on the next reload, never a stale copy.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, format: str, *args: object) -> None:
        if not str(args[1] if len(args) > 1 else "").startswith(("2", "3")):   # only what went wrong
            super().log_message(format, *args)


def port_free(host: str, port: int) -> bool:
    with socket.socket() as s:
        # So a restart right after Ctrl C gets the same port back; a port someone is listening on still fails.
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind((host, port))
            return True
        except OSError:
            return False


def already_serving(url: str) -> bool:
    """Is this app already running there (another ./run, say)?"""
    try:
        with urllib.request.urlopen(url, timeout=2) as r:
            return b"Interview prep, out loud" in r.read(4096)
    except OSError:
        return False


def open_browser(url: str) -> None:
    # Under WSL the browser lives on the Windows side.
    version = pathlib.Path("/proc/version")
    if version.exists() and "microsoft" in version.read_text().lower() and shutil.which("cmd.exe"):
        subprocess.run(["cmd.exe", "/c", "start", "", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    else:
        webbrowser.open(url)


def main() -> None:
    args = argparse.ArgumentParser(description="Serve the interview prep app and open it.")
    args.add_argument("--port", type=int, default=8777)
    args.add_argument("--host", default="127.0.0.1", help="0.0.0.0 to reach it from another device on your network")
    args.add_argument("--no-open", action="store_true", help="do not open a browser")
    opt = args.parse_args()
    if not (ROOT / "index.html").exists():
        sys.exit(f"Can't find index.html in {ROOT}. Run this from a checkout of the repository.")

    # Always the same port: the browser keeps your progress per address, so a different port would look like a
    # fresh start. If the port is taken by this app, open that; if by something else, say so instead of moving.
    port = opt.port
    url = f"http://{'localhost' if opt.host in ('127.0.0.1', '0.0.0.0') else opt.host}:{port}/"
    if not port_free(opt.host, port):
        if already_serving(url):
            print(f"Already running at {url}, opening it.", flush=True)
            if not opt.no_open:
                open_browser(url)
            return
        sys.exit(f"Port {port} is in use by another program. Stop it, or pass --port N "
                 f"(your progress is kept per address, so a new port starts with none; use Back up / Restore to move it).")
    if opt.host in ("127.0.0.1", "localhost", "::1"):
        Handler.runners = available_runners()
        Handler.hosts = {f"{name}:{port}" for name in ("localhost", "127.0.0.1", "[::1]")}
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    server = http.server.ThreadingHTTPServer((opt.host, port), functools.partial(Handler, directory=str(ROOT)))
    print(f"Interview prep, out loud: {url}   (Ctrl C stops it)", flush=True)
    if Handler.runners:
        print("Also runs, with your toolchains: " + ", ".join(sorted(set(Handler.runners) - {"python", "javascript"})), flush=True)
    elif opt.host not in ("127.0.0.1", "localhost", "::1"):
        print("Running other languages is off while serving to the network.", flush=True)
    if not opt.no_open:
        open_browser(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == "__main__":
    main()

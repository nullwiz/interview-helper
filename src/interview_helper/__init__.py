"""The one command: serve the app and open it in the browser.

    ./run                       # or: uv run interview-helper
    ./run --port 9000 --no-open

The app is a static folder (index.html and friends at the repository root). It has to be served rather than
opened as a file, because the in-page Python runs in a worker that browsers refuse to start from file://.
Standard library only, so it needs nothing installed.
"""
from __future__ import annotations

import argparse
import functools
import http.server
import pathlib
import shutil
import socket
import subprocess
import sys
import urllib.request
import webbrowser

ROOT = pathlib.Path(__file__).resolve().parents[2]


class Handler(http.server.SimpleHTTPRequestHandler):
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
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    server = http.server.ThreadingHTTPServer((opt.host, port), functools.partial(Handler, directory=str(ROOT)))
    print(f"Interview prep, out loud: {url}   (Ctrl C stops it)", flush=True)
    if not opt.no_open:
        open_browser(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == "__main__":
    main()

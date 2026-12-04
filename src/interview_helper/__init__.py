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


def free_port(host: str, wanted: int) -> int:
    """The wanted port, or the next one nobody is listening on."""
    for port in range(wanted, wanted + 20):
        with socket.socket() as s:
            # So a restart right after Ctrl C gets the same port back; a port someone is listening on still fails.
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind((host, port))
                return port
            except OSError:
                continue
    sys.exit(f"No free port between {wanted} and {wanted + 19}. Pass --port.")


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

    port = free_port(opt.host, opt.port)
    url = f"http://{'localhost' if opt.host in ('127.0.0.1', '0.0.0.0') else opt.host}:{port}/"
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    server = http.server.ThreadingHTTPServer((opt.host, port), functools.partial(Handler, directory=str(ROOT)))
    print(f"Interview prep, out loud: {url}   (Ctrl C stops it)", flush=True)
    if port != opt.port:
        print(f"Port {opt.port} was taken, so this is on {port}.", flush=True)
    if not opt.no_open:
        open_browser(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == "__main__":
    main()

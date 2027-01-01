"""Loopback-only Graphite viewer for a single validated personal snapshot."""
import argparse
import json
import subprocess
import sqlite3
import mimetypes
import re
from threading import Lock
from backend.gozi.update import refresh
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from backend.gozi.personal import outside_git
from backend.gozi import versions, archive, build_info, membership
from backend.gozi.production import load

APP = Path(__file__).resolve().parents[2]


def server(directory, port=8787, historical=False):
    root = outside_git(directory)
    lock = Lock()
    build = build_info.metadata()

    def update():
        if historical:
            return "Historical validation"
        try:
            return refresh(root)
        except Exception:
            return "Failed · retained"

    status = update()
    snapshot = versions.active(root).resolve(strict=True)
    data = snapshot / "data"
    if snapshot.parent != root or data.is_symlink() or not versions.private(root):
        raise ValueError("invalid private snapshot")
    if load(data / "screener_idx.json")["metadata"]["scope"] != "personal":
        raise ValueError("personal snapshot required")

    from functools import lru_cache

    regime_lock = Lock()

    @lru_cache(maxsize=1)
    def regime(folder):
        return subprocess.check_output(
            ["node", str(Path(__file__).with_name("regime.cjs")), str(folder)],
            timeout=30, stderr=subprocess.DEVNULL)

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            nonlocal data, status
            host = f"127.0.0.1:{self.server.server_port}"
            if self.path == "/study":
                if (self.headers.get("Host") != host or self.headers.get("Origin") != "http://" + host
                        or self.headers.get("X-Gozi-Study") != "1"
                        or self.headers.get_content_type() != "application/json"
                        or not re.fullmatch(r"[0-9]{1,5}",self.headers.get("Content-Length",""))
                        or int(self.headers["Content-Length"])>32768):
                    return self.send_error(403)
                if not lock.acquire(False):
                    return self.send_error(409)
                try:
                    from .workbench import research
                    self.connection.settimeout(10)
                    config = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                    report = research(root, config)
                    payload = json.dumps(report, allow_nan=False).encode()
                    self.send_response(200)
                    self.send_header("Content-Type","application/json")
                    self.send_header("Cache-Control","no-store")
                    self.send_header("Content-Length", str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                except (ValueError,TypeError,KeyError,IndexError,AttributeError,RecursionError):
                    self.send_error(400, "Invalid study or unavailable dataset")
                except (OSError,subprocess.SubprocessError):
                    self.send_error(422, "Check Node installation and historical fields")
                finally:
                    lock.release()
                return
            if (historical or self.path not in ("/refresh","/refresh-news") or self.headers.get("Host") != host
                    or self.headers.get("Origin") != "http://" + host
                    or self.headers.get("X-Gozi-Refresh") != "1"):
                return self.send_error(403)
            if not lock.acquire(False):
                return self.send_error(409)
            try:
                if self.path == "/refresh-news":
                    from . import news
                    try:
                        news.refresh(root)
                        self.send_response(204)
                        self.end_headers()
                    except (ValueError, OSError, sqlite3.Error, TypeError, AttributeError):
                        self.send_error(422)
                    return
                status = update()
                latest = versions.active(root).resolve(strict=True)
                candidate = latest / "data"
                if (latest.parent != root or candidate.is_symlink()
                        or load(candidate / "screener_idx.json")["metadata"]["scope"] != "personal"):
                    return self.send_error(409)
                data = candidate
                self.send_response(204)
                self.end_headers()
            finally:
                lock.release()

        def do_GET(self):
            if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
                return self.send_error(403)
            if self.headers.get("Sec-Fetch-Site") in ("cross-site", "same-site"):
                return self.send_error(403)
            if self.path == "/regime" and self.headers.get("X-Gozi-Health") == "1":
                try:
                    with regime_lock:
                        payload = regime(data)
                except (OSError, subprocess.SubprocessError):
                    return self.send_error(503)
                self.send_response(200)
                self.send_header("Content-Type","application/json")
                self.send_header("Cache-Control","no-store")
                self.send_header("Content-Length",str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            news_page = re.fullmatch(r"/news/([0-9]{1,6})",self.path)
            if (news_page or self.path in ("/health","/calendar","/pipeline")) and self.headers.get("X-Gozi-Health") == "1":
                from .enrichment import status as health
                if not lock.acquire(False):
                    return self.send_error(409)
                try:
                    from . import news
                    if news_page or self.path=="/pipeline":
                        result=news.read(root,int(news_page[1]) if news_page else None)
                    else:
                        result=health(root,calendar=self.path=="/calendar")
                    payload=json.dumps(result).encode()
                    self.send_response(200)
                    self.send_header("Content-Type","application/json")
                    self.send_header("Cache-Control","no-store")
                    self.send_header("Content-Length",str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                except (ValueError,OSError,sqlite3.Error):
                    self.send_error(422)
                finally:
                    lock.release()
                return
            name = self.path.partition("?")[0].removeprefix("/") or "index.html"
            if name in {"data/"+s+".json" for s in archive.SIDECARS} or re.fullmatch(r"data/(screener_idx|screener_multi_tf|coverage|charts/[A-Z0-9]{4})\.json", name):
                base, name = data, name[5:]
            elif name in ("index.html", "search-filter-ui.js") or re.fullmatch(
                    r"(src|vendor)/[A-Za-z0-9_/-]+\.(js|css|svg|woff2)", name):
                base = APP
            else:
                return self.send_error(404)
            path = base / name
            if path.resolve() != path or not path.is_file():
                return self.send_error(404)
            content = path.read_bytes()
            if name == "screener_idx.json":
                content = membership.attach(root, content)
            if name == "index.html":
                content = build_info.stamp(content.decode("utf-8"), build).encode()
                content = content.replace(b"<head>", b'<head><meta name="gozi-local" content="' + status.encode() + b'">', 1)
            self.send_response(200)
            self.send_header("Content-Type", mimetypes.guess_type(name)[0] or "application/octet-stream")
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; form-action 'none'")
            self.end_headers()
            self.wfile.write(content)

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    parser.add_argument("--historical",action="store_true")
    parser.add_argument("--open",action="store_true")
    args = parser.parse_args()
    with server(args.directory,historical=args.historical) as http:
        if args.open:
            import webbrowser
            webbrowser.open("http://127.0.0.1:8787/")
        print("http://127.0.0.1:8787/  Use Refresh Data after import.")
        http.serve_forever()

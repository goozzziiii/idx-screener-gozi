"""Personal-only RSS metadata. No network unless the owner verifies a listed source."""
from contextlib import closing
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
import json
import os
from pathlib import Path
import sqlite3
import sys
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from urllib.request import Request, build_opener, HTTPRedirectHandler
from xml.etree import ElementTree as ET

from . import versions
from .personal import outside_git

# Candidates, not permission grants. No caller-supplied URLs or redirects.
SOURCES = {
    "CNBC Indonesia Market": "https://www.cnbcindonesia.com/market/rss",
    "Kontan Investasi": "https://investasi.kontan.co.id/rss",
    "Bisnis Market": "https://market.bisnis.com/rss",
    "IDX Channel": "https://www.idxchannel.com/rss",
}
NAME = "headlines.sqlite3"


class Direct(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def download(url, tag):
    headers = {"User-Agent": "GOZI-Personal/1.6 RSS reader"}
    if tag:
        headers["If-None-Match"] = tag
    try:
        with build_opener(Direct).open(Request(url, headers=headers), timeout=10) as response:
            return response.read(2000001), response.headers.get("ETag")
    except HTTPError as exc:
        if exc.code == 304 and tag:
            return None, tag
        raise


def parse(raw, now):
    if len(raw)>2000000 or b"<!DOCTYPE" in raw.upper() or b"\0" in raw:
        raise ValueError("invalid RSS")
    rows = {}
    for item in ET.fromstring(raw).iter("item"):
        try:
            title = " ".join(item.findtext("title","").split())
            stamp = parsedate_to_datetime(item.findtext("pubDate",""))
            u = urlsplit(item.findtext("link","").strip())
            if (not title or len(title)>512 or not stamp.tzinfo or stamp>now or
                    u.scheme!="https" or not u.hostname or u.username is not None):
                continue
            params = [(k,v) for k,v in parse_qsl(u.query,keep_blank_values=True)
                      if not k.lower().startswith(("utm_", "fbclid", "gclid"))]
            url = urlunsplit(("https",u.netloc.lower(),u.path,urlencode(params),""))
            rows[url] = (title, stamp.astimezone(timezone.utc).isoformat())
        except (TypeError, ValueError, OverflowError):
            continue
    if not rows:
        raise ValueError("no valid metadata")
    return rows


def safe(root, name):
    path = outside_git(root)/name
    if path.is_symlink() or not versions.private(path.parent):
        raise ValueError("unsafe path")
    return path


def refresh(root, now=None, fetch=download):
    if os.getenv("GITHUB_ACTIONS") and fetch is download:
        raise PermissionError("Personal only")
    config = safe(root,"news-config.json")
    if not config.exists():
        return
    cfg = json.loads(config.read_text())
    days = max(1,min(365,int(cfg.get("days",90))))
    now = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    with closing(sqlite3.connect(safe(root,NAME))) as db:
        db.executescript("""
          CREATE TABLE IF NOT EXISTS article(url TEXT PRIMARY KEY,title TEXT,published_at TEXT,source TEXT);
          CREATE INDEX IF NOT EXISTS latest ON article(published_at DESC);
          CREATE TABLE IF NOT EXISTS health(source TEXT PRIMARY KEY,attempt TEXT,success TEXT,error TEXT,etag TEXT);
        """)
        for name,url in SOURCES.items():
            if cfg.get("authorized",{}).get(name) is not True:
                continue
            with db:
                db.execute("BEGIN IMMEDIATE")
                last, ok, _, tag = db.execute("SELECT attempt,success,error,etag FROM health WHERE source=?",(name,)).fetchone() or (None,)*4
                if last and now-datetime.fromisoformat(last)<timedelta(hours=1):
                    continue
                try:
                    raw, newtag = fetch(url,tag)
                    if raw is not None:
                        rows = parse(raw,now)
                        db.executemany("INSERT OR IGNORE INTO article VALUES(?,?,?,?)",
                                       ((key,title,stamp,name) for key,(title,stamp) in rows.items()))
                    ok, tag, error = now.isoformat(), newtag, None
                except (OSError, HTTPException, LookupError, ValueError, ET.ParseError) as exc:
                    error = type(exc).__name__ + " " + str(getattr(exc,"code",""))
                db.execute("INSERT OR REPLACE INTO health VALUES(?,?,?,?,?)",(name,now.isoformat(),ok,error,tag))
        with db:
            db.execute("DELETE FROM article WHERE published_at<?",((now-timedelta(days=days)).isoformat(),))


def read(root, offset=None):
    path = safe(root,NAME)
    report = dict(sources=[],count=0,articles=[])
    if offset is None:
        config = safe(root,"news-config.json")
        cfg = json.loads(config.read_text()) if config.exists() else {}
        if not isinstance(cfg, dict) or not isinstance(cfg.get("authorized", {}), dict):
            raise ValueError("invalid news configuration")
        report["enabled"] = [s for s in SOURCES if cfg.get("authorized",{}).get(s) is True]
        status = safe(root,"status.json")
        if status.exists():
            state = json.loads(status.read_text())
            report["market"] = {k:state.get(k) for k in ("at","status","error")}
    if path.is_file():
        with closing(sqlite3.connect(path.as_uri()+"?mode=ro",uri=True)) as db:
            db.row_factory = sqlite3.Row
            report["count"] = db.execute("SELECT count(*) FROM article").fetchone()[0]
            report["sources"] = [dict(r) for r in db.execute("SELECT source,attempt,success,error FROM health")]
            if offset is not None:
                report["articles"] = [dict(r,region="ID") for r in db.execute(
                    "SELECT * FROM article ORDER BY published_at DESC,url LIMIT 250 OFFSET ?",(offset,))]
    return report


if __name__=="__main__":
    refresh(Path(sys.argv[1]))

"""Assemble static Worker assets from the reviewed tracked public tree only."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

from . import build_info, production


def reject_membership(screen):
    # Personal reviews never establish redistribution rights on either public target.
    for frame in production.FRAMES:
        if any("membership" in row for row in screen.get(frame, {}).get("all_data", {}).values()):
            raise ValueError("no public membership grant")


def market_files(screen, coverage):
    reject_membership(screen)
    meta = screen["metadata"]
    rows = screen["1d"]["all_data"]
    day = rows["IHSG"]["last_date"]
    if (meta.get("scope") not in (None, "public") or meta.get("source") != "Yahoo Finance"
            or meta.get("basis") != production.BASIS or meta.get("as_of") != day
            or coverage["as_of"] != day or coverage["universe"] != len(rows)-1
            or not coverage["eligible"] or not set(coverage["eligible"]) <= set(rows)-{"IHSG"}
            or any(not re.fullmatch("[A-Z0-9]{4}", s) or s in ("DEMO","TEST") for s in rows)):
        raise ValueError("Expected validated public IDX snapshot")
    return ["data/screener_idx.json", "data/screener_multi_tf.json", "data/coverage.json",
            *[f"data/charts/{s}.json" for s in sorted(rows)]]


def assemble(out, approved_revision):
    repo = build_info.ROOT
    sha = subprocess.check_output(["git","rev-parse","HEAD"],cwd=repo,text=True).strip()
    if approved_revision != sha or out.exists():
        raise ValueError("Require approved source revision and an unused destination")
    paths = subprocess.check_output(["git","ls-tree","-r","--name-only",sha],cwd=repo,text=True).splitlines()
    code = [p for p in paths if p=="search-filter-ui.js" or
            (p.startswith(("src/","vendor/","docs/licenses/")) and Path(p).suffix in (".js",".css",".txt",".svg"))]
    def tracked(name):
        return subprocess.check_output(["git","show",sha+":"+name],cwd=repo)
    screen = json.loads(tracked("data/screener_idx.json"))
    coverage = json.loads(tracked("data/coverage.json"))
    files = market_files(screen, coverage)
    with TemporaryDirectory(dir=out.parent) as temp:
        stage = Path(temp)/"assets"
        digest = hashlib.sha256()
        for name in files+code:
            payload = tracked(name)
            if name in files:
                digest.update(hashlib.sha256(payload).digest())
            dest = stage/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(payload)
        screen["metadata"].update(scope="public",dataset=digest.hexdigest())
        production.write(stage/files[0],screen)
        html = tracked("index.html").decode().replace("<head>",'<head><meta name="gozi-public" content="idx">')
        tag = build_info.metadata()
        if f'data-sha="{sha}"' not in tag:
            raise ValueError("Clean checkout required")
        (stage/"index.html").write_text(build_info.stamp(html,tag))
        stage.rename(out)


if __name__=="__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output",type=Path)
    parser.add_argument("--approved-revision",required=True)
    args = parser.parse_args()
    assemble(args.output,args.approved_revision)

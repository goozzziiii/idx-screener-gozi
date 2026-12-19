"""Assemble a standalone synthetic Pages site without reading any market archive."""
from datetime import datetime
import math
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

import pandas as pd

from backend.gozi import daily, personal, production


def build(site):
    site.mkdir()
    now = datetime(2025, 12, 31, 17, tzinfo=daily.WIB)
    days = list(pd.bdate_range(end=now.date(), periods=480).strftime("%Y-%m-%d"))
    groups = {}
    for k, symbol in enumerate(("DEMO", "TEST", "IHSG")):
        anchors = ([145, 156, 124, 100, 200, 138.2, 172, 121.4, 158, 149, 163] if k == 0
                   else [100, 125, 110, 130, 112, 165, 125, 165, 118, 115, 114])
        rows = []
        for i, day in enumerate(days):
            close = 125+5*k+12*math.sin(i/5+k)+7*math.cos(i/17)
            offset = i-len(days)+101
            if offset >= 0:
                j, step = divmod(offset, 10)
                close = anchors[j] + (anchors[min(10,j+1)]-anchors[j])*step/10
            start = rows[-1]["close"] if rows else close
            rows.append(dict(time=day, open=start, high=max(start, close)+.3,
                             low=min(start, close)-.3,close=close,volume=10000+7919*i%17000))
        groups[symbol] = rows
    with TemporaryDirectory() as tmp:
        data = personal.build_snapshot(Path(tmp), groups, "Synthetic", {days[-1]}, days[-1], now, ())
        screen = production.load(data / "screener_idx.json")
        screen["metadata"]["scope"] = "demo"
        production.write(data / "screener_idx.json", screen)
        for name in ("screener_idx.json", "screener_multi_tf.json", "coverage.json",
                     *(f"charts/{symbol}.json" for symbol in groups)):
            dest = site / "data" / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(data / name, dest)
    for directory in ("src", "vendor", "docs/licenses"):
        for name in subprocess.check_output(
                ["git","ls-files",directory], text=True).splitlines():
            if Path(name).suffix in (".js",".css",".svg",".txt"):
                (site / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(name,site / name)
    shutil.copyfile("search-filter-ui.js",site / "search-filter-ui.js")
    html = Path("index.html").read_text().replace("<head>",'<head><meta name="gozi-demo" content="synthetic">')
    (site / "index.html").write_text(html)


if __name__ == "__main__":
    build(Path("site"))

"""Offline IDX exports. No network, Git writes or public fallback."""
import argparse
import csv
import fcntl
import re
from dataclasses import asdict
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory

import pandas as pd

from backend.gozi import daily, production as prod, store


def outside_git(path):
    path = path.expanduser().resolve()
    if any((p / ".git").is_file() or (p / ".git" / "HEAD").exists() for p in (path, *path.parents)):
        raise ValueError("keep personal files outside Git")
    return path


def read_export(path):
    groups = {}
    with outside_git(path).open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if reader.fieldnames != ["symbol", "time", *daily.FIELDS]:
            raise ValueError("expected symbol,time,open,high,low,close,volume")
        for row in reader:
            symbol = row["symbol"]
            if not re.fullmatch("[A-Z][A-Z0-9]{3}", symbol or "") or None in row:
                raise ValueError(f"invalid CSV line {reader.line_num}")
            groups.setdefault(symbol, []).append(dict(
                time=row["time"], **{k: float(row[k]) for k in daily.FIELDS}))
    if "IHSG" not in groups or len(groups) < 2:
        raise ValueError("include IHSG and at least one equity")
    return groups


def ingest(path, directory, source, sessions, now=None):
    now = now or datetime.now(daily.WIB)
    days = prod.completed_sessions(sessions, now)
    if not days or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", source):
        raise ValueError("verified completed sessions and source ID required")
    target = max(days)
    groups = read_export(path)
    return commit(directory, groups, source, days, target, now)


def commit(directory, groups, source, days, target, now, actions=()):
    root = outside_git(directory)
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    if root.stat().st_mode & 0o077:
        raise ValueError("use a dedicated private directory (mode 700)")
    with (root / ".import.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return build_snapshot(root, groups, source, days, target, now, actions)


def build_snapshot(root, groups, source, days, target, now, actions):
    from backend.gozi.coverage import breadth
    import harmonic_vwap
    import screener

    current = root / "current"
    prior = {}
    if current.is_symlink() or current.exists():
        if not current.is_symlink() or current.resolve(strict=True).parent != root:
            raise ValueError("invalid snapshot pointer")
        previous = store.read(current) if (current / store.NAME).exists() else prod.load(current / "history.json")
        prior = previous["bars"]
        if previous["source"] != source or prior.keys() != groups.keys():
            raise ValueError("use a new directory for a different series or universe")

    frames, history = {}, {}
    for symbol, rows in groups.items():
        old = prior.get(symbol, [])
        if prior and not old:
            raise ValueError("empty cached history")
        last = old[-1]["time"] if old else ""
        snap = daily.refresh(symbol, source=source, providers={source: lambda _: old + rows},
                             now=now, expected_day=target)
        bars = [asdict(b) for b in snap.bars]
        old_dates = {b["time"] for b in old}
        indexed = {b["time"]: b for b in bars}
        if (len(bars) < 40 or snap.data_as_of != target
                or any(indexed.get(b["time"]) != b for b in old)
                or any(b["time"] <= last and b["time"] not in days
                       for b in bars if b["time"] not in old_dates)
                or len({daily.session_date(r["time"]) for r in rows}) != len(rows)):
            raise ValueError(f"{symbol}: short, duplicate, revised or unexpected series")
        if max(daily.session_date(r["time"]) for r in rows) != target:
            raise ValueError("missing latest bar")
        dates = {b["time"] for b in bars}
        if prod.completed_sessions(" ".join(dates), now) != dates or not days <= dates:
            raise ValueError(f"{symbol}: missing or incomplete session")
        if old and {d for d in dates if d > last} - days:
            raise ValueError("unverified incremental dates")
        history[symbol] = bars
        frame = pd.DataFrame(bars).set_index("time")
        frame.index = pd.to_datetime(frame.index)
        frame.columns = prod.COLS
        frames[symbol] = frame
    if history == prior and (current / store.NAME).exists():
        return current / "data"

    bench = frames["IHSG"]
    returns = bench.Close.pct_change().dropna()
    change = round(float(returns.iloc[-1]) * 100, 2)
    results = {tf: {"all_data": {}} for tf in prod.FRAMES}
    results.update(last_updated=now.astimezone(daily.WIB).strftime("%Y-%m-%d %H:%M:%S WIB"),
                   ihsg_change_pct=change, metadata=dict(schema=1, source=source, as_of=target,
                   retrievedAt=int(now.timestamp()), scope="personal", current=len(groups)-1))
    with TemporaryDirectory(dir=root) as tmp:
        stage = Path(tmp)
        data = stage / "data"
        store.save(stage, current, source, history, int(now.timestamp()), actions)
        prod.write(stage / "history.json", dict(source=source, bars=history))
        for symbol, frame in frames.items():
            chart, summaries = screener.build_symbol(frame, symbol, returns, {}, change)
            chart["source"] = source
            prod.write(data / "charts" / (symbol + ".json"), chart)
            for tf, summary in summaries.items():
                if summary:
                    results[tf]["all_data"][symbol] = summary
        items = [r for s, r in results["1d"]["all_data"].items() if s != "IHSG"]
        screener.set_breadth(results, items, change, float(bench.Close.iloc[-1]))
        prod.write(data / "screener_idx.json", results)
        prod.write(data / "coverage.json", dict(schema=1, as_of=target, universe=len(items),
                   eligible=sorted(groups.keys() - {"IHSG"}), excluded=[], breadth=breadth(items),
                   sectors={}, counts={}, actions=0, news=0, capabilities=dict(ohlcv=True, live=False)))
        screener.build_multi_tf_screener(results, data)
        harmonic_vwap.enrich_all_charts(str(data / "charts"))
        for file in (data / "charts").glob("*.json"):
            chart = prod.load(file)["1d"]
            if "inst_vwap" not in chart or "auto_harmonics" not in chart:
                raise ValueError("incomplete enrichment")
        version = root / ("snapshot-" + stage.name)
        stage.rename(version)
        pointer = root / (version.name + ".link")
        pointer.symlink_to(version.name)
        pointer.replace(current)
    return current / "data"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path)
    parser.add_argument("--directory", type=Path, required=True)
    parser.add_argument("--source", required=True, help="stable provider and price basis ID")
    parser.add_argument("--sessions", required=True, help="verified completed dates, comma-separated")
    args = parser.parse_args()
    print(ingest(args.csv, args.directory, args.source, args.sessions))

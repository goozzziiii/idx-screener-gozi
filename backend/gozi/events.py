"""Private, resumable point-in-time event cache. Never served by the app."""
import argparse
from contextlib import closing
from datetime import date
import json
from pathlib import Path
import sqlite3
import subprocess

import pandas as pd

import indicators
from . import personal, quant, versions

WORKER = Path(__file__).with_name("event_stream.cjs")
ENGINE = "gozi.events/1+gozi.analysis/1.4.1"
DEFAULTS = dict(swing=4, volumeRatio=2, levels=True, legacy=True)


def segments(history, benchmark, frame):
    """Split on gaps. Higher periods become observable on next period's first close."""
    if frame not in ("1d", "1w", "1m"):
        raise ValueError("invalid frame")
    prices = {b["time"]: b for b in history.bars}
    result, segment, group = [], [], []
    key = first = None

    def append(rows, stamp):
        nonlocal segment
        if not all(rows):
            if segment:
                result.append(segment)
            segment = []
        else:
            volume = [r.get("volume") for r in rows]
            segment.append(dict(time=stamp, open=rows[0]["open"], close=rows[-1]["close"],
                                high=max(r["high"] for r in rows), low=min(r["low"] for r in rows),
                                volume=None if None in volume else sum(volume)))

    for day in benchmark.bars:
        stamp = day["time"]
        bar = prices.get(stamp)
        if frame == "1d":
            append([bar], stamp)
            continue
        dt = date.fromisoformat(stamp)
        period = dt.isocalendar()[:2] if frame == "1w" else (dt.year, dt.month)
        if period != key:
            if first is None:
                first = period
            if group and key != first:
                append(group, stamp)
            key, group = period, []
        group.append(bar)
    if segment:
        result.append(segment)
    return result


def legacy(bars, frame):
    """Run original closed-bar definitions on prefixes. Never read screener snapshots."""
    df = pd.DataFrame(bars).set_index("time").rename(columns=str.title)
    df.index = pd.to_datetime(df.index)
    # Trailing EWMs, rolling oscillators and cumulative OBV are causal. Slice at each close.
    curves = (indicators.calculate_rsi(df.Close), indicators.calculate_stoch_rsi(df.Close)[0],
              indicators.calculate_macd(df.Close)[2], indicators.calculate_obv(df.Close, df.Volume))
    previous = {}
    for i, bar in enumerate(bars, 1):
        prefix = df.iloc[:i]
        stamp = bar["time"]
        setup = (indicators.analyze_crt(prefix, frame) or {}).get("latest_setup")
        signals = {}
        if setup and setup["is_latest"]:
            signals["crt"] = setup
        signals.update(indicators.detect_smc_patterns(prefix))
        if i >= 41:
            div, _ = indicators.compute_all_divergences(prefix, *(curve.iloc[:i] for curve in curves))
            if prefix.Volume.isna().any():
                div.pop("div_obv", None)
            signals.update(div)
        for key, value in signals.items():
            if value and value != previous.get(key):
                yield dict(type=key, state="CONFIRMED", observed=stamp, detectedAt=stamp,
                           confirmedAt=stamp, invalidatedAt=None, close=bar["close"], detail=value)
        previous = signals


def generate(history, benchmark, frame, params):
    if history.basis != benchmark.basis:
        raise ValueError("incompatible price bases")
    groups = segments(history, benchmark, frame)
    payload = dict(symbol=history.symbol, frame=frame, segments=groups, params=params)
    raw = subprocess.run(["node", str(WORKER)], input=json.dumps(payload, allow_nan=False),
                         capture_output=True, check=True, text=True, timeout=180)
    rows = json.loads(raw.stdout)
    if params["legacy"]:
        for group in groups:
            rows.extend(legacy(group, frame))
    return sorted(rows, key=lambda r: r["observed"])


def cached(db, dataset, history, benchmark, frame, params=None):
    settings = {**DEFAULTS, **(params or {})}
    if (settings.keys() != DEFAULTS.keys() or not quant.valid(settings["swing"])
            or settings["swing"] >= 100 or not quant.valid(settings["volumeRatio"])
            or not all(isinstance(settings[k], bool) for k in ("legacy", "levels"))):
        raise ValueError("invalid event parameters")
    key = (dataset, ENGINE, history.symbol, benchmark.symbol, frame, json.dumps(settings, sort_keys=True))
    db.execute("""CREATE TABLE IF NOT EXISTS runs(
        dataset TEXT, engine TEXT, symbol TEXT, benchmark TEXT, frame TEXT, params TEXT, events TEXT,
        PRIMARY KEY(dataset, engine, symbol, benchmark, frame, params)) WITHOUT ROWID""")
    row = db.execute("SELECT events FROM runs WHERE (dataset,engine,symbol,benchmark,frame,params)=(?,?,?,?,?,?)",
                     key).fetchone()
    if row is None:
        data = generate(history, benchmark, frame, settings)
        encoded = json.dumps(data, allow_nan=False)
        with db:
            db.execute("INSERT OR IGNORE INTO runs VALUES(?,?,?,?,?,?,?)", (*key, encoded))
    else:
        data = json.loads(row[0])
    return [dict(event, symbol=history.symbol, timeframe=frame, dataset=dataset,
                 engine=ENGINE, parameters=settings) for event in data]


def confluence(events, through, conditions, since):
    """Require each (frame, type) confirmation within a closed observation interval."""
    if not conditions or since > through:
        raise ValueError("empty conditions or inverted window")
    if len({(e["symbol"], e["dataset"], e["engine"]) for e in events}) > 1:
        raise ValueError("cannot combine instruments or revisions")
    return set(conditions) <= {(e["timeframe"], e["type"]) for e in events
                               if e["observed"] <= through and e["confirmedAt"]
                               and since <= e["confirmedAt"] <= through}


def database(root):
    root = personal.outside_git(root)
    path = root / "research.sqlite3"
    if not versions.private(root) or path.is_symlink():
        raise ValueError("private directory required")
    return sqlite3.connect(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("--through", required=True)
    parser.add_argument("--symbols", nargs="+", required=True)
    parser.add_argument("--frames", nargs="+", choices=("1d", "1w", "1m"), default=["1d"])
    args = parser.parse_args()
    revision, universe = quant.snapshot(personal.outside_git(args.root), args.through)
    with closing(database(args.root)) as cache:
        for symbol in args.symbols:
            for frame in args.frames:
                print(symbol, frame, len(cached(cache, revision, universe[symbol], universe["IHSG"], frame)),
                      "observations", flush=True)

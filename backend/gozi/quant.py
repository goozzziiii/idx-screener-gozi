"""Session-indexed price research. No order execution or market-data writes."""
import argparse
from contextlib import closing
from dataclasses import dataclass
from datetime import date
from hashlib import sha256
import json
from math import expm1, fsum, isfinite, log, sqrt
from pathlib import Path
import sqlite3
from statistics import stdev

from . import store, versions

VERSION = "gozi.returns/1"
HORIZONS = (1, 3, 5, 10, 20, 60)


def count(n):
    if type(n) is not int or n < 1:
        raise ValueError("positive session count required")
    return n


def valid(x):
    return type(x) in (int, float) and isfinite(x) and x > 0


def change(start, end):
    if valid(start) and valid(end):
        return end / start - 1
    return None


def rolling(values, window, minimum=None):
    """Fixed session windows. Partial samples must be explicitly requested."""
    size = count(window)
    threshold = size if minimum is None else count(minimum)
    if threshold > size:
        raise ValueError("minimum exceeds window")
    for end in range(1, len(values)+1):
        if end < size:
            yield None
            continue
        sample = tuple(x for x in values[end-size:end] if x is not None and isfinite(x))
        yield sample if len(sample) >= threshold else None


def annualized(returns, sessions=252):
    """Geometric annual return and annual sample volatility for complete windows."""
    count(sessions)
    if len(returns) < 2 or any(x is None or not isfinite(x) or x <= -1 for x in returns):
        return None
    return (expm1(fsum(log(1+x) for x in returns)*sessions/len(returns)),
            stdev(returns)*sqrt(sessions))


@dataclass(frozen=True)
class History:
    symbol: str
    basis: str
    bars: tuple

    def __post_init__(self):
        if not self.symbol or self.basis not in ("raw", "adjusted", "archive-unverified"):
            raise ValueError("explicit instrument and price basis required")
        last = ""
        for bar in self.bars:
            current = bar["time"]
            if date.fromisoformat(current).isoformat() != current or current <= last:
                raise ValueError("duplicate or unordered session")
            last = current


@dataclass(frozen=True)
class Panel:
    symbol: str
    sessions: tuple
    close: tuple
    benchmark: tuple
    off_grid: int

    def observations(self):
        """Only trailing observations. Reset cumulative baseline on a gap."""
        start = None
        for i, (day, price) in enumerate(zip(self.sessions, self.close)):
            previous = self.close[i-1] if i else None
            simple = change(previous, price)
            if simple is None:
                start = price
            ref = change(self.benchmark[i-1], self.benchmark[i]) if i else None
            yield dict(time=day, simple=simple,
                       log=log(price/previous) if simple is not None else None,
                       cumulative=change(start, price),
                       excess=simple-ref if simple is not None and ref is not None else None)

    def outcome(self, index, horizon):
        """Future labels are separate from causal features and require complete paths."""
        end = index + count(horizon)
        if not 0 <= index < len(self.sessions):
            raise IndexError(index)
        if end >= len(self.sessions):
            return {"status": "censored"}
        if not all(valid(x) for series in (self.close, self.benchmark) for x in series[index:end+1]):
            return {"status": "missing"}
        value = change(self.close[index], self.close[end])
        ref = change(self.benchmark[index], self.benchmark[end])
        return dict(status="ok", through=self.sessions[end], simple=value, benchmark=ref, excess=value-ref)


def align(history, benchmark, cutoff):
    if history.basis != benchmark.basis:
        raise ValueError("incompatible price bases")
    reference = {r["time"]: r.get("close") for r in benchmark.bars if r["time"] <= cutoff}
    prices = {r["time"]: r.get("close") for r in history.bars if r["time"] <= cutoff}
    return Panel(history.symbol, tuple(reference), tuple(prices.get(t) for t in reference),
                 tuple(reference.values()), len(prices.keys()-reference.keys()))


def snapshot(root, cutoff, basis="archive-unverified"):
    """Hash the actual closed daily inputs through cutoff, independent of later rows."""
    if date.fromisoformat(cutoff).isoformat() != cutoff:
        raise ValueError("use YYYY-MM-DD")
    path = versions.active(Path(root).resolve()) / store.NAME
    series = {}
    with closing(sqlite3.connect(path.as_uri()+"?mode=ro", uri=True)) as db:
        db.execute("BEGIN")
        feeds = db.execute("SELECT source FROM feed ORDER BY source").fetchall()
        if len(feeds) != 1:
            raise ValueError("one attributable source required")
        digest = sha256(json.dumps([feeds, basis, cutoff, "1d"]).encode())
        for row in db.execute("""SELECT symbol,time,open,high,low,close,volume FROM bars
                                 WHERE frame='1d' AND time<=? ORDER BY symbol,time""", (cutoff,)):
            digest.update(json.dumps(row, allow_nan=False).encode())
            series.setdefault(row[0], []).append(dict(zip(
                ("time", "open", "high", "low", "close", "volume"), row[1:])))
    return digest.hexdigest(), {s: History(s, basis, tuple(rows)) for s, rows in series.items()}


def coverage(root, cutoff, benchmark="IHSG", window=20):
    revision, universe = snapshot(root, cutoff)
    index = universe.pop(benchmark)
    totals = dict(eligible=0, off_grid=0, missing_or_invalid=0, paired_returns=0)
    for history in universe.values():
        panel = align(history, index, cutoff)
        totals["off_grid"] += panel.off_grid
        totals["missing_or_invalid"] += sum(not valid(x) for x in panel.close)
        excess = [r["excess"] for r in panel.observations()]
        totals["paired_returns"] += sum(x is not None for x in excess)
        totals["eligible"] += len(excess) >= count(window) and None not in excess[-window:]
    return dict(dataset=revision, version=VERSION, basis=index.basis, benchmark=benchmark,
                through=index.bars[-1]["time"], sessions=len(index.bars), equities=len(universe),
                trailing_window=window, **totals)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Read-only personal research coverage")
    parser.add_argument("root", type=Path)
    parser.add_argument("--through", required=True)
    args = parser.parse_args()
    print(json.dumps(coverage(args.root, args.through), indent=2))

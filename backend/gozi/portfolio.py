"""Experimental fixed-book daily risk. No routing, persistence or execution."""
import argparse
from collections import Counter
from datetime import date
import json
from math import fsum, isfinite
from pathlib import Path

from . import daily, quant

VERSION = "gozi.fixed_book/2-experimental"


def _day(value):
    if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
        raise ValueError("use YYYY-MM-DD")
    return value


def _number(value):
    if type(value) not in (int, float) or not isfinite(value):
        raise ValueError("finite numeric input required")
    return value


def _calendar(index, through, start=None, sessions=None):
    """Use observed benchmark dates unless the caller supplies an exchange grid."""
    _day(through)
    if start is not None and _day(start) > through:
        raise ValueError("reversed interval")
    days = sessions if sessions is not None else (r["time"] for r in index.bars)
    result = []
    for day in days:
        if _day(day) > through or start and day < start:
            continue
        if result and day <= result[-1]:
            raise ValueError("duplicate or unordered calendar")
        if date.fromisoformat(day).weekday() >= 5:
            raise ValueError("unexpected weekend session")
        result.append(day)
    if not result:
        raise ValueError("empty session window")
    return tuple(result)


def _inspect(history, grid):
    """A late observation is unavailable to that session's decision."""
    bars = {b["time"]: b for b in history.bars if grid[0] <= b["time"] <= grid[-1]}
    counts = Counter(valid=0, invalid=0, late=0, unknown_availability=0, zero_volume=0, missing=0)
    latest = None
    for i, day in enumerate(grid):
        bar = bars.get(day)
        if bar is None:
            counts["missing"] += 1
            continue
        if "available_on" not in bar:
            counts["unknown_availability"] += 1
        else:
            try:
                available = _day(bar["available_on"])
            except ValueError:
                counts["invalid"] += 1
                continue
            if available != day:
                counts["late" if available > day else "invalid"] += 1
                continue
        try:
            candle = daily.normalize(bar)
        except (ValueError, TypeError, KeyError, OverflowError):
            counts["invalid"] += 1
            continue
        latest = i
        counts["valid"] += 1
        if candle.volume == 0:
            counts["zero_volume"] += 1
    counts["off_grid"] = len(bars) - len(grid) + counts["missing"]
    counts["stale"] = int(latest != len(grid)-1)
    return counts


def audit(universe, through, *, benchmark="IHSG", sessions=None, start=None):
    """Aggregate diagnostics without publishing symbols, positions or prices."""
    index = universe[benchmark]
    grid = _calendar(index, through, start, sessions)
    totals = Counter(complete_paths=0)
    for name, history in universe.items():
        if history.symbol != name or history.basis != index.basis:
            raise ValueError("mismatched instrument or price basis")
        if name == benchmark:
            continue
        quality = _inspect(history, grid)
        totals.update(quality)
        if quality["valid"] == len(grid) and not quality["off_grid"]:
            totals["complete_paths"] += 1
    return dict(version=VERSION, benchmark=benchmark, basis=index.basis,
                calendar="caller-supplied" if sessions is not None else "observed benchmark",
                sessions=len(grid), first=grid[0], last=grid[-1], through=through,
                benchmark_quality=dict(_inspect(index, grid)), equities=len(universe)-1,
                equity_counts=dict(totals))


def exposure(values, cash, sectors=None):
    """Signed market values, gross-weight concentration and net sector exposures."""
    signed = {s: _number(v) for s, v in values.items()}
    nav = _number(fsum([_number(cash), *signed.values()]))
    if nav <= 0:
        raise ValueError("nonpositive NAV")
    gross = fsum(abs(v) for v in signed.values())
    weights = {s: _number(v/nav) for s, v in signed.items()}
    gross_weights = {s: abs(v)/gross for s, v in signed.items()} if gross else {}
    hhi = fsum(x*x for x in gross_weights.values()) if gross else None
    groups = {}
    for s, value in weights.items():
        sector = (sectors or {}).get(s) or "Unclassified"
        group = groups.setdefault(sector, dict(net=0., gross=0.))
        group["net"] += value
        group["gross"] += abs(value)
    return dict(nav=nav, cash=cash, weights=weights, net=fsum(weights.values()),
                gross=_number(gross/nav), sectors=groups, hhi=hhi,
                largest=max(gross_weights.values(), default=None),
                effective_names=1/hhi if hhi else None)


def drawdowns(path):
    """Close-marked drawdown and session duration from the running high."""
    peak = 0
    worst = 0.
    duration = longest = 0
    peak_day = worst_peak = trough = recovery = previous = None
    series = []
    for day, value in path:
        if _number(value) <= 0 or (previous and day <= previous):
            raise ValueError("positive ordered equity curve required")
        previous = _day(day)
        if value >= peak:
            peak, peak_day, duration = value, day, 0
            if trough and recovery is None:
                recovery = day
        else:
            duration += 1
            longest = max(longest, duration)
        dd = value/peak - 1
        series.append(dd)
        if dd < worst:
            worst, worst_peak, trough, recovery = dd, peak_day, day, None
    if not series:
        raise ValueError("empty equity curve")
    return dict(series=series, worst=worst, peak=worst_peak, trough=trough,
                recovery=recovery, underwater=duration, longest=longest)


def fixed_book(universe, shares, cash, start, through, *, dataset, benchmark="IHSG",
               sectors=None, sessions=None, costs=None, require_vintages=True):
    """Value a book known at start. Costs are explicit close-date cash debits."""
    if not isinstance(dataset, str) or not dataset.strip() or not shares or benchmark in shares:
        raise ValueError("provide a revision, holdings and a separate benchmark")
    if any(type(v) is not int or not v for v in shares.values()):
        raise ValueError("nonzero whole shares required")
    index = universe[benchmark]
    if index.basis == "adjusted":
        raise ValueError("fixed share valuation requires nominal prices")
    grid = _calendar(index, through, start, sessions)
    if grid[0] != start or grid[-1] != through:
        raise ValueError("start and through must be observed trading sessions")
    debits = costs or {}
    if set(debits).difference(grid[1:]) or any(_number(v) < 0 for v in debits.values()):
        raise ValueError("costs must be nonnegative and inside the holding period")
    prices = {}
    quality = Counter()
    for symbol in [benchmark, *shares]:
        history = universe[symbol]
        if history.symbol != symbol:
            raise ValueError("mismatched instrument")
        checks = _inspect(history, grid)
        if checks["valid"] != len(grid) or checks["off_grid"]:
            raise ValueError(f"incomplete, invalid, late or off-grid history for {symbol}")
        if require_vintages and checks["unknown_availability"]:
            raise ValueError("historical availability required")
        quality.update(checks)
        prices[symbol] = quant.align(history, index, through).close[-len(grid):]
    curve = []
    net_cash = _number(cash)
    for i, day in enumerate(grid):
        net_cash -= debits.get(day, 0)
        marks = {s: n*prices[s][i] for s, n in shares.items()}
        risk = exposure(marks, net_cash, sectors)
        prior = curve[-1]["nav"] if i else None
        curve.append(dict(time=day, nav=risk["nav"], gross=risk["gross"],
                          net=risk["net"], hhi=risk["hhi"],
                          simple=quant.change(prior, risk["nav"])))
    initial = curve[0]["nav"]
    contributions = {s: n*(prices[s][-1]-prices[s][0])/initial for s, n in shares.items()}
    cost_return = -fsum(debits.values())/initial
    total = quant.change(initial, risk["nav"])
    reference = quant.change(prices[benchmark][0], prices[benchmark][-1])
    return dict(version=VERSION, dataset=dataset, basis=index.basis, start=start, through=through,
                calendar="caller-supplied" if sessions is not None else "observed benchmark",
                quality=dict(quality), benchmark=benchmark, benchmark_return=reference,
                contributions=contributions, costs=cost_return, total=total, excess=total-reference,
                drawdown=drawdowns((r["time"], r["nav"]) for r in curve), closing=risk, curve=curve)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Read-only aggregate daily quality check")
    parser.add_argument("root", type=Path)
    parser.add_argument("--through", required=True)
    parser.add_argument("--start")
    parser.add_argument("--sessions", type=Path, help="ordered ISO dates, one per line")
    args = parser.parse_args()
    revision, histories = quant.snapshot(args.root, args.through)
    schedule = args.sessions.read_text().split() if args.sessions else None
    print(json.dumps(dict(dataset=revision, **audit(histories, args.through,
                     start=args.start, sessions=schedule)), allow_nan=False))

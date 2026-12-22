"""Offline historical event studies. All prices are close references, never fills."""
import argparse
from collections import Counter
from contextlib import closing
import json
from pathlib import Path
import subprocess

import numpy as np

from . import events, personal, quant

VERSION = "gozi.study/1"


def observations(panel, history, stamps, horizon):
    """Only the first event in an overlapping same-symbol window is retained."""
    counts = Counter()
    rows = []
    lookup = {t: i for i, t in enumerate(panel.sessions)}
    quotes = {b["time"]: b for b in history.bars}
    last = -1
    for day in sorted(set(stamps)):
        counts["signals"] += 1
        i = lookup.get(day)
        if i is None:
            counts["off_grid"] += 1
            continue
        if i < last:
            counts["overlap"] += 1
            continue
        last = i+horizon
        label = panel.outcome(i, horizon)
        if label["status"] != "ok":
            counts[label["status"]] += 1
            continue
        path = [quotes[t] for t in panel.sessions[i+1:last+1]]
        if any(not (quant.valid(b.get("low")) and quant.valid(b.get("high"))
                    and b["low"] <= b["close"] <= b["high"]) for b in path):
            counts["missing"] += 1
            continue
        entry = panel.close[i]
        rows.append(dict(symbol=history.symbol, session=i, day=day,
                         mfe=max(0, max(b["high"] for b in path)/entry-1),
                         mae=min(0, min(b["low"] for b in path)/entry-1), **label))
    return rows, counts


def summarize(rows, horizon, seed=16, repetitions=999):
    result = dict(n=len(rows), inference="insufficient")
    if not rows:
        return result
    returns = np.array([r["simple"] for r in rows])
    excess = np.array([r["excess"] for r in rows])
    metrics = np.column_stack((returns, excess, returns > 0))
    limits = [-.10, -.05, 0., .05, .10]
    result.update(mean=float(returns.mean()), median=float(np.median(returns)),
                  positive=float((returns > 0).mean()), excess=float(excess.mean()),
                  sd=float(returns.std(ddof=1)) if len(rows)>1 else None,
                  quantiles=dict(zip(("p05","p25","p75","p95"), np.quantile(returns,[.05,.25,.75,.95]).tolist())),
                  histogram=dict(cuts=limits, counts=np.histogram(returns, [-np.inf,*limits,np.inf])[0].tolist()),
                  mean_mfe=float(np.mean([r["mfe"] for r in rows])),
                  mean_mae=float(np.mean([r["mae"] for r in rows])))
    # Crossed resampling weights keep all observations of a symbol and time block together.
    symbols, s = np.unique([r["symbol"] for r in rows], return_inverse=True)
    blocks, b = np.unique([r["session"]//max(20,horizon) for r in rows], return_inverse=True)
    result.update(symbols=len(symbols), blocks=len(blocks))
    if min(len(symbols), len(blocks)) < 10 or len(rows)<30:
        return result
    rng = np.random.default_rng(seed)
    draws = []
    for _ in range(repetitions):
        weights = np.ones(len(rows))
        for n, ids in [(len(symbols),s), (len(blocks),b)]:
            weights *= np.bincount(rng.integers(n, size=n), minlength=n)[ids]
        if weights.sum():
            draws.append(weights @ metrics / weights.sum())
    if len(draws) >= 900:
        bounds = np.quantile(draws, [.025,.975], axis=0).T.tolist()
        result.update(inference="exploratory", bootstrap_draws=len(draws),
                      ci95=dict(zip(("mean","excess","positive"), bounds)))
    return result


def fast_signals(universe, index, kind):
    """Batch only the requested registered study. No chart scans or private temp files."""
    symbols = list(universe)
    for i in range(0, len(symbols), 32):
        groups = {s:events.segments(universe[s], index, "1d") for s in symbols[i:i+32]}
        response = subprocess.run(["node", str(events.WORKER), "--study", kind],
                                  input=json.dumps(groups, allow_nan=False), text=True,
                                  check=True, capture_output=True, timeout=120)
        yield from json.loads(response.stdout).items()


CONDITIONS = {"sector", "industry", "basket", "liquidity", "relativeVolume", "volatility",
              "trend", "sentiment", "relativeStrength", "confluence"}


def matches(symbol, stamp, contexts, filters):
    """Exact-date point-in-time classifications only. Reject unknown membership."""
    if not filters:
        return True
    if not filters.keys() <= CONDITIONS:
        raise ValueError("unknown conditioning variable")
    record = contexts.get((symbol, stamp))
    if not record or not record.get("available") or record["available"] > stamp:
        return None
    for key, expected in filters.items():
        value = record.get(key)
        if value is None:
            return None
        if isinstance(expected, tuple):
            low, high = expected
            if not low <= value <= high:
                return False
        elif value != expected:
            return False
    return True


def rule_days(group, history, index, preset=None):
    frames = ("1d", "1w", "1m")
    def prepare(series):
        return {tf:events.segments(series, index, tf) for tf in frames}
    data = dict(group=group, preset=preset, symbol=history.symbol, frames=prepare(history), reference=prepare(index))
    raw = subprocess.run(["node", str(Path(__file__).with_name("rules.cjs"))],
                         input=json.dumps(data, allow_nan=False), text=True,
                         check=True, capture_output=True, timeout=180)
    return json.loads(raw.stdout)


PRESETS = {
    "stochRSI": ("stochRSI", "cross above", "20"), "macd": ("macd", "cross above", "0"),
    "sma": ("sma", None, None), "compression": ("compression", "=", "1"),
    "relativeStrength": ("relativeIHSG", None, None),
}


def event_days(rows, kind):
    confirmed = [r for r in rows if r["state"] == "CONFIRMED"]
    if kind == "bullCRT":
        return [r["observed"] for r in confirmed if r["type"] == "crt" and r["detail"]["dir"] == 1]
    if kind == "fvgVolume":
        spikes = {r["observed"] for r in confirmed if r["type"] == "relativeVolume"}
        return [r["observed"] for r in confirmed if r["type"] == "fvg" and r["observed"] in spikes]
    return [r["observed"] for r in confirmed if r["type"] == kind]


def run(root, cutoff, kind, frame="1d", symbols=None, *, contexts=None, filters=None,
        context_version=None, rules=None, start=None, regime="any", detail=None):
    if filters and not (contexts and context_version):
        raise ValueError("dated contextual data and version required")
    root = personal.outside_git(root)
    dataset, universe = quant.snapshot(root, cutoff)
    index = universe.pop("IHSG")
    if symbols:
        universe = {s:universe[s] for s in symbols}
    samples = {h:[] for h in quant.HORIZONS}
    coverage = {h:Counter() for h in samples}
    conditioning = Counter()
    direction = {}
    if regime!="any":
        for i, bar in enumerate(index.bars):
            if i>=20:
                closes = [b["close"] for b in index.bars[i-20:i+1]]
                if all(quant.valid(x) for x in closes):
                    direction[bar["time"]] = "up" if closes[-1]>closes[0] else "down" if closes[-1]<closes[0] else "flat"
    def collect(symbol, stamps):
        selected = []
        for day in sorted(set(stamps)):
            if start and day < start:
                continue
            if regime!="any" and direction.get(day)!=regime:
                conditioning["regime_excluded" if day in direction else "unavailable"] += 1
                continue
            verdict = matches(symbol, day, contexts, filters)
            if verdict:
                selected.append(day)
            else:
                conditioning["unavailable" if verdict is None else "excluded"] += 1
        history = universe[symbol]
        panel = quant.align(history, index, cutoff)
        for h in samples:
            rows, counts = observations(panel, history, selected, h)
            samples[h].extend(rows)
            coverage[h].update(counts)
    if rules is not None:
        kind = "rules"
        frame = "builder"
        for symbol, history in universe.items():
            collect(symbol, rule_days(rules, history, index))
    elif kind in PRESETS:
        key, op, value = PRESETS[kind]
        rules = (dict(join="AND", rules=[dict(key=key, tf=frame, op=op, value=value)])
                 if op else dict(key=key, tf=frame))
        for symbol, history in universe.items():
            collect(symbol, rule_days(rules, history, index, kind))
        if kind in ("sma", "relativeStrength"):
            rules = None
    elif frame=="1d" and kind in ("momentum", "relativeVolume"):
        for symbol, stamps in fast_signals(universe, index, kind):
            collect(symbol, stamps)
    else:
        with closing(events.database(root)) as db:
            for symbol, history in universe.items():
                rows = events.cached(db, dataset, history, index, frame)
                collect(symbol, event_days(rows, kind))
    return dict(start=start, regime=regime, detail=detail,
                observations=samples[detail][:200] if detail else [], analysis=VERSION, dataset=dataset, engine=events.ENGINE, basis=index.basis,
                rules=rules, filters=filters, context_version=context_version, conditioning=dict(conditioning),
                constituents=sorted(universe) if symbols else "all archive equities",
                frame=frame, signal=kind, through=index.bars[-1]["time"], symbols=len(universe),
                horizons={h:{**coverage[h], **summarize(rows,h)} for h,rows in samples.items()})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Personal exploratory price returns. No trading model.")
    parser.add_argument("root", type=Path)
    parser.add_argument("--through", required=True)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--rules", type=Path)
    mode.add_argument("--event", default="momentum", choices=(*PRESETS,
        "momentum", "relativeVolume", "harmonic", "structure", "chartPattern", "breakout",
        "fibonacci", "kde", "crt", "div_rsi", "div_macd", "div_stoch", "div_obv",
        "fvg", "ifvg", "sweep", "mss_choch", "ob_tap", "cisd"))
    parser.add_argument("--frame", choices=("1d","1w","1m"), default="1d")
    parser.add_argument("--symbols", nargs="+")
    args = parser.parse_args()
    rules = None
    if args.rules:
        if args.rules.stat().st_size > 65536 or args.frame != "1d":
            parser.error("rules supply their own frames and must fit 64 KiB")
        rules = json.loads(args.rules.read_text(encoding="utf8"))
        if not isinstance(rules, dict):
            parser.error("expected a builder group")
    print(json.dumps(run(args.root, args.through, args.event, args.frame, args.symbols, rules=rules), indent=2))

"""Private harmonic cohorts. Geometric reference levels only, no execution."""
import argparse
from collections import defaultdict
import json
from pathlib import Path
from statistics import mean
import subprocess

from . import events, personal, quant, study

WORKER = Path(__file__).with_name("harmonic_replay.cjs")


def race(signal, path):
    """Count subsequent range trades only. Stop on boundary violation before any same-bar hit."""
    bull = signal["direction"] == "Bullish"
    active = signal["state"] != "FORMING"
    hits = {}
    for step, bar in enumerate(path, 1):
        if bar["time"] == signal.get("terminal"):
            hits[signal["terminal_state"].lower()] = step
            break
    for step, bar in enumerate(path, 1):
        if signal.get("terminal") and bar["time"] > signal["terminal"]:
            break
        if (bar["low"] < signal["boundary"] if bull else bar["high"] > signal["boundary"]):
            hits["breach"] = step
            break
        if bar["time"] == signal.get("terminal"):
            break
        if not active:
            # A projected trade-through becomes observable only at the close.
            active = bar["time"] == signal.get("activation")
            continue
        for j, price in enumerate(signal["targets"], 1):
            if bar["low"] <= price <= bar["high"]:
                hits.setdefault(f"tp{j}", step)
    return hits


def lifecycle(signals):
    """Future transitions are outcome labels only. Never update entry features."""
    later = defaultdict(dict)
    for event in signals:
        label = later[event["id"]]
        if event["state"] in ("INVALIDATED", "EXPIRED"):
            label.update(terminal=event["observed"], terminal_state=event["state"])
        elif event["state"] in ("PRZ_REACHED", "CONFIRMED"):
            label.setdefault("activation", event["observed"])
    for event in signals:
        yield {**event, **later[event["id"]]}


def measure(panel, history, signals, horizon):
    quotes = {bar["time"]:bar for bar in history.bars}
    sessions = {day:i for i,day in enumerate(panel.sessions)}
    for signal in signals:
        if signal["state"] in ("INVALIDATED","EXPIRED"):
            yield None
            continue
        start = sessions[signal["observed"]]
        outcome = panel.outcome(start, horizon)
        if outcome["status"] != "ok":
            yield outcome
            continue
        path = [quotes[t] for t in panel.sessions[start+1:start+horizon+1]]
        entry = panel.close[start]
        side = 1 if signal["direction"]=="Bullish" else -1
        moves = [side*(bar[k]/entry-1) for bar in path for k in ("low","high")]
        yield dict(**outcome, hits=race(signal,path), mfe=max(0,*moves), mae=min(0,*moves))


def cohort(rows):
    complete = [r for r in rows if r["status"]=="ok"]
    result = dict(n=len(complete), missing=sum(r["status"]=="missing" for r in rows),
                  censored=sum(r["status"]=="censored" for r in rows))
    if not complete:
        return result
    for key in ("simple","excess","mfe","mae"):
        result[key] = mean(r[key] for r in complete)
    for key in ("tp1","tp2","tp3","breach","invalidated","expired"):
        times = [r["hits"][key] for r in complete if key in r["hits"]]
        result[key] = dict(n=len(times), fraction=len(times)/len(complete),
                           mean_sessions=mean(times) if times else None)
    return result


def run(root, cutoff, frames=("1d",), horizon=20, *, contexts=None, context_version=None):
    if contexts and not context_version:
        raise ValueError("dated metadata version required")
    quant.count(horizon)
    dataset, universe = quant.snapshot(personal.outside_git(root), cutoff)
    index = universe.pop("IHSG")
    symbols = list(universe)
    groups, counts = defaultdict(list), defaultdict(int)
    denominators = defaultdict(int)
    for frame in dict.fromkeys(frames):
        for i in range(0, len(symbols), 32):
            data = {s:events.segments(universe[s],index,frame) for s in symbols[i:i+32]}
            raw = subprocess.run(["node",str(WORKER)],input=json.dumps(data,allow_nan=False),
                                 capture_output=True,text=True,check=True,timeout=120)
            for symbol, signals in json.loads(raw.stdout).items():
                denominators[frame] += sum(map(len,data[symbol]))
                if not signals:
                    continue
                panel = quant.align(universe[symbol],index,cutoff)
                labeled = list(lifecycle(signals))
                outcomes = measure(panel, universe[symbol], labeled, horizon)
                for event, outcome in zip(labeled, outcomes, strict=True):
                    day = event["observed"]
                    context = (contexts or {}).get((symbol,day),{})
                    if not context.get("available") or context["available"]>day:
                        context = {}
                    score = event["score"]
                    band = "<70" if score<70 else "70-84" if score<85 else "85-100"
                    key = (frame,event["name"],event["direction"],event["state"],band,
                           context.get("sector"),context.get("trend"))
                    counts[key] += 1
                    if outcome is not None:
                        groups[key].append(outcome)
    return dict(version="gozi.harmonics/1", dataset=dataset, context=context_version,
                through=index.bars[-1]["time"], basis=index.basis, sessions=horizon,
                observed_bars=dict(denominators), descriptive_only=True, cohorts=[
                    dict(frame=f,name=n,direction=d,state=s,score=b,sector=sector,regime=regime,
                         occurrences=count, per_1000_bars=1000*count/denominators[f],
                         **cohort(groups[key]))
                    for key,count in counts.items() for f,n,d,s,b,sector,regime in [key]])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("--through", required=True)
    parser.add_argument("--frames", nargs="+", choices=("1d","1w","1m"), default=["1d"])
    parser.add_argument("--horizon", type=int, choices=quant.HORIZONS, default=20)
    args = parser.parse_args()
    print(json.dumps(run(args.root, args.through, args.frames, args.horizon), indent=2))

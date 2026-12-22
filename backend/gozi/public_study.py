"""Static synthetic studies for the exact two demonstration instruments only."""
from . import events, quant, study, production, versions

KINDS = ("bullCRT","crt","fvg","fvgVolume","sweep","momentum","relativeVolume",
         "harmonic","chartPattern","breakout","structure","div_rsi","div_macd","kde","fibonacci")


def assemble(root, end):
    screen = production.load(versions.active(root)/"data/screener_idx.json")
    dataset, universe = quant.snapshot(root, end)
    if screen["metadata"]["source"] != "Synthetic" or set(universe) != {"IHSG","DEMO","TEST"}:
        raise ValueError("expected isolated demonstration store")
    index = universe.pop("IHSG")
    reports = {}
    for frame in ("1d","1w","1m"):
        signals = {s: events.generate(series, index, frame, events.DEFAULTS)
                   for s, series in universe.items()}
        for kind in KINDS:
            samples = {}
            for symbol, history in universe.items():
                panel = quant.align(history, index, end)
                stamps = study.event_days(signals[symbol], kind)
                samples[symbol] = {h: study.observations(panel, history, stamps, h)
                                   for h in quant.HORIZONS}
            for names in (["DEMO"], ["TEST"], ["DEMO","TEST"]):
                horizons = {}
                for h in quant.HORIZONS:
                    rows = [r for s in names for r in samples[s][h][0]]
                    counts = sum((samples[s][h][1] for s in names), study.Counter())
                    horizons[h] = dict(counts, **study.summarize(rows,h),
                                        rows=[[r[k] for k in ("symbol","day","through","simple","mfe","mae")]
                                              for r in rows[:200]])
                reports["/".join((frame,kind,",".join(names)))] = horizons
    return dict(scope="demo",dataset=dataset,analysis=study.VERSION,engine=events.ENGINE,
                through=end,start=index.bars[0]["time"],reports=reports)

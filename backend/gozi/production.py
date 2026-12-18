"""Daily IDX ingestion. Only validated, completed sessions enter the chart builder."""
import json
import os
import time
from collections import Counter
from dataclasses import asdict
from datetime import date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

import pandas as pd

from backend.gozi import daily
from backend.gozi.providers import yahoo

FRAMES = ("1d", "1w", "1m")
COLS = [name.title() for name in daily.FIELDS]
BASIS = "yahoo-auto_adjust=false"
MIN_COVERAGE = .90


def completed_sessions(raw, now):
    """Operator-supplied verified regular sessions only, including catch-up dates."""
    if now.utcoffset() is None:
        raise ValueError("aware clock required")
    local = now.astimezone(daily.WIB)
    days = set()
    for field in raw.replace(",", " ").split():
        day = date.fromisoformat(field)
        if day.weekday() >= 5:
            raise ValueError("weekend in regular session list")
        if day < local.date() or day == local.date() and (local.hour, local.minute) >= (16, 30):
            days.add(day.isoformat())
    return days


def load(path):
    return json.loads(path.read_bytes())


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, allow_nan=False, separators=(",", ":")))
    tmp.replace(path)


def download(symbols, **options):
    for attempt in range(2):
        try:
            frame = yahoo.download(symbols, interval="1d", group_by="ticker", progress=False,
                                   threads=4, timeout=15, auto_adjust=False, **options)
            if frame is not None and not frame.empty:
                return frame
        except Exception:
            if attempt:
                raise
        if not attempt:
            time.sleep(2)
    raise daily.DailyUnavailable("empty batch")


def panel_rows(panel, ticker):
    # A union index adds all-null rows for other instruments' trading dates.
    if isinstance(panel.columns, pd.MultiIndex):
        level = 0 if ticker in panel.columns.get_level_values(0) else 1
        panel = panel.xs(ticker, axis=1, level=level)
    elif not panel.attrs.get("ticker") == ticker:
        raise ValueError("unidentified single-ticker frame")
    for stamp, *values in panel[COLS].dropna(how="all").itertuples(name=None):
        yield dict(time=stamp, **dict(zip(daily.FIELDS, values)))


def validated_frame(panel, ticker, sessions, now, cached=()):
    expected = max(sessions)
    rows = list(panel_rows(panel, ticker))
    if not rows:
        raise daily.DailyUnavailable("missing ticker")
    snap = daily.refresh(ticker, providers={"yahoo": lambda _: [*cached, *rows]},
                         now=now, expected_day=expected)
    if snap.data_as_of != expected:
        raise ValueError("unverified session")
    values = [asdict(bar) for bar in snap.bars]
    df = pd.DataFrame(values).set_index("time")
    df.index = pd.to_datetime(df.index)
    df.columns = COLS
    return df, values, snap.duplicates


def chart_rows(chart):
    candles, volumes = chart["candles"], chart["volume"]
    if not candles or len(candles) != len(volumes):
        raise ValueError("missing OHLCV")
    previous = ""
    for c, v in zip(candles, volumes):
        if c["time"] != v["time"] or c["time"] <= previous:
            raise ValueError("unaligned or duplicate date")
        previous = c["time"]
        yield dict(c, volume=v["value"])


def preserve(old, new, sessions):
    """Keep historical prefixes. Fail closed on unknown adjustments and internal gaps."""
    if old.get("basis", BASIS) != BASIS or old.get("ticker", new["ticker"]) != new["ticker"]:
        raise ValueError("incompatible series")
    for tf in FRAMES:
        before, after = old.get(tf), new.get(tf)
        if not after:
            if before:
                raise ValueError("lost timeframe")
            continue
        rows = {r["time"]: daily.normalize(r) for r in chart_rows(after)}
        if tf == "1d" and max(rows) != max(sessions):
            raise ValueError("wrong market date")
        previous = list(chart_rows(before)) if before else []
        if previous and tf == "1d":
            last = previous[-1]["time"]
            if last not in rows or any(t not in sessions for t in rows if t > last):
                raise ValueError("unverified or disjoint history")
            if any(last < t and t not in rows for t in sessions):
                raise ValueError("missing regular session")
        first = min(rows)
        prefix = 0
        for row in previous:
            day = row["time"]
            if day < first:
                prefix += 1
            elif day not in rows:
                raise ValueError("lost historical date")
            elif tf == "1d" and daily.normalize(row) != rows[day]:
                raise ValueError("historical revision requires review")
        for key in ("candles", "volume"):
            if prefix:
                after[key][:0] = before[key][:prefix]
        for row in chart_rows(after):
            daily.normalize(row)
    new["basis"] = BASIS


def read_cache(path, symbol, expected):
    try:
        obj = load(path)
        if obj["basis"] == BASIS and obj["symbol"] == symbol:
            rows = obj["rows"]
            days = [daily.normalize(r).time for r in rows]
            if len(days) >= 40 and days == sorted(set(days)) and days[-1] < expected:
                return rows
    except (OSError, TypeError, ValueError, KeyError, IndexError):
        pass
    return []


def report(status, **stats):
    message = json.dumps(dict(status=status, **stats), ensure_ascii=False)
    print(message)
    if os.getenv("GITHUB_ACTIONS") and not os.getenv("GOZI_FIXTURES"):
        print("::notice title=GOZI data::" + message.replace("%", "%25"))
    if os.getenv("GITHUB_STEP_SUMMARY") and not os.getenv("GOZI_FIXTURES"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as out:
            print(message, file=out)


def run(engine, root=Path("data"), cache=Path(".gozi-cache"), now=None):
    now = now or datetime.now(daily.WIB)
    sessions = completed_sessions(os.getenv("IDX_SESSIONS", ""), now)
    results = load(root / "screener_idx.json")
    universe = results["1d"]["all_data"]
    prior_date = universe["IHSG"]["last_date"]
    if os.getenv("GOZI_YAHOO_SCOPE") not in ("idx", "all") or not sessions:
        return report("snapshot retained", as_of=prior_date, reason="permission or verified dates missing")
    expected = max(sessions)
    if expected < prior_date:
        return report("snapshot retained", as_of=prior_date, reason="expired calendar")
    tickers = engine.get_all_idx_tickers()
    if len(tickers) < (len(universe)-1)*MIN_COVERAGE:
        raise ValueError("incomplete ticker list")
    pending = [t for t in tickers if universe.get(t.removesuffix(".JK"), {}).get("last_date", "") < expected]
    if not pending and prior_date == expected:
        return report("no new data", as_of=expected, updated=0)
    bench = download(["^JKSE"], period="5y")
    ihsg, _, _ = validated_frame(bench, "^JKSE", sessions, now)
    if len(ihsg) < 40:
        raise ValueError("incomplete benchmark")
    returns = ihsg.Close.pct_change().dropna()
    change = round(float(returns.iloc[-1])*100, 2)
    macro = engine.get_benchmark_and_macro_returns()[-1] if os.getenv("GOZI_YAHOO_SCOPE") == "all" else {}
    failures, updated = {}, []
    duplicates = 0
    with TemporaryDirectory(dir=root.parent) as directory:
        stage = Path(directory)

        def build(symbol, frame):
            chart, summaries = engine.build_symbol(frame, symbol, returns, macro, change)
            path = Path("charts") / (symbol + ".json")
            previous = load(root / path) if (root / path).exists() else {}
            preserve(previous, chart, sessions)
            write(stage / path, chart)
            for tf, summary in summaries.items():
                if summary:
                    records = results[tf]["all_data"]
                    records[symbol] = {**records.get(symbol, {}), **summary}
            updated.append(symbol)

        if prior_date < expected:
            build("IHSG", ihsg)
        for start in range(0, len(pending), 60):
            batch = pending[start:start+60]
            cached = {t: read_cache(cache / (t+".json"), t, expected) for t in batch}
            for warm in (True, False):
                group = [t for t in batch if bool(cached[t]) == warm]
                if not group:
                    continue
                opts = {"period": "5y"}
                if warm:
                    earliest = min(cached[t][-1]["time"] for t in group)
                    opts = {"start": (date.fromisoformat(earliest)-timedelta(days=7)).isoformat()}
                try:
                    panel = download(group, **opts)
                except Exception as exc:
                    failures.update(dict.fromkeys(group, type(exc).__name__))
                    continue
                for ticker in group:
                    symbol = ticker.removesuffix(".JK")
                    try:
                        frame, rows, count = validated_frame(panel, ticker, sessions, now, cached[ticker])
                        duplicates += count
                        if len(frame) < 40:
                            raise ValueError("short history")
                        build(symbol, frame.loc[frame.index[-1]-pd.DateOffset(years=5):])
                    except (ValueError, KeyError, TypeError, daily.DailyUnavailable, OverflowError) as exc:
                        failures[ticker] = str(exc)[:80]
                        continue
                    write(cache / (ticker+".json"), dict(symbol=ticker, basis=BASIS, rows=rows))
            time.sleep(2)
        current = [r for s, r in universe.items() if s != "IHSG" and r["last_date"] == expected]
        counts = dict(as_of=expected, updated=len(updated)-int("IHSG" in updated),
                      failed=len(failures), current=len(current), duplicates=duplicates)
        if failures:
            print("Retained:", json.dumps(Counter(failures.values())))
        if not counts["updated"] or len(current) < (len(universe)-1)*MIN_COVERAGE:
            report("insufficient coverage, snapshot retained", **counts)
            raise daily.DailyUnavailable("coverage gate")
        engine.set_breadth(results, current, change, float(ihsg.Close.iloc[-1]))
        results.update(last_updated=now.astimezone(daily.WIB).strftime("%Y-%m-%d %H:%M:%S WIB"),
                       ihsg_change_pct=change, metadata=dict(schema=1, source="Yahoo Finance",
                       basis=BASIS, retrievedAt=int(now.timestamp()), retained=sorted(failures), **counts))
        write(stage / "screener_idx.json", results)
        engine.build_multi_tf_screener(results, stage)
        import harmonic_vwap
        harmonic_vwap.enrich_all_charts(str(stage / "charts"))
        for path in stage.glob("charts/*.json"):
            payload = load(path)
            if "inst_vwap" not in payload["1d"] or "auto_harmonics" not in payload["1d"]:
                raise ValueError("incomplete enrichment")
            json.dumps(payload, allow_nan=False)
        json.dumps(load(stage / "screener_multi_tf.json"), allow_nan=False)
        (root / "charts").mkdir(exist_ok=True)
        for path in sorted(stage.rglob("*.json")):
            path.replace(root / path.relative_to(stage))
        report("partial provider failure" if failures else "updated", **counts)

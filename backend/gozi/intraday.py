"""Manual, private 5-minute snapshot. No scheduling or writes to published data."""
import argparse
import json
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pandas as pd

from backend.gozi.providers import yahoo
from indicators import analyze_crt

WIB = ZoneInfo("Asia/Jakarta")
SYMBOLS = ("BBCA", "BBRI", "BMRI", "TLKM", "ANTM")
FIELDS = ("open", "high", "low", "close", "volume")


def in_session(stamp, trading_days):
    local = stamp.astimezone(WIB)
    if local.date().isoformat() not in trading_days or local.weekday() > 4:
        return False
    minute = local.hour * 60 + local.minute
    end, restart = (690, 840) if local.weekday() == 4 else (720, 810)
    return 540 <= minute < end or restart <= minute < 950


def fetch(symbol):
    for attempt in range(2):
        try:
            rows = list(_download(symbol))
            if rows:
                return iter(rows)
        except (OSError, RuntimeError):
            if attempt:
                raise
        if not attempt:
            time.sleep(1)
    raise ValueError("empty provider response")


def _download(symbol):
    frame = yahoo.download(symbol + ".JK", interval="5m", period="1d", progress=False,
                           auto_adjust=False, multi_level_index=False, timeout=10, threads=False)
    for stamp, row in frame.iterrows():
        if stamp.tzinfo is None:
            raise ValueError("missing timezone")
        yield {"time": int(stamp.timestamp()), **{k: float(row[k.title()]) for k in FIELDS}}


def validate(bar):
    o, h, low, c, v = (bar[k] for k in FIELDS)
    if not all(math.isfinite(x) for x in (o, h, low, c, v)):
        raise ValueError("non-finite")
    if not 0 < low <= min(o, c) <= max(o, c) <= h or v < 0:
        raise ValueError("invalid OHLCV")


def snapshot(symbol, rows, prior, history, now, trading_days):
    day = now.astimezone(WIB).date().isoformat()
    bars = {b["time"]: b for b in prior.get("bars", []) if prior["day"] == day}
    newest = None
    for row in rows:
        ts = row["time"]
        stamp = datetime.fromtimestamp(ts, timezone.utc)
        if ts % 300 or stamp > now or stamp.astimezone(WIB).date().isoformat() != day:
            continue
        if not in_session(stamp, trading_days):
            continue
        validate(row)
        bars[ts] = {**row, "isFinal": ts + 300 <= now.timestamp()}
        newest = max(ts, newest or ts)
    if newest is None or newest < max(bars) or newest < now.timestamp() - 1200:
        raise ValueError("empty or stale response")
    if history and history[-1]["time"] >= day:
        raise ValueError("EOD already available")
    ordered = [bars[t] for t in sorted(bars)]
    daily = dict(time=day, open=ordered[0]["open"], close=ordered[-1]["close"],
                 high=max(b["high"] for b in ordered), low=min(b["low"] for b in ordered),
                 volume=sum(b["volume"] for b in ordered))
    frame = pd.DataFrame(history[-61:] + [daily]).set_index("time")
    frame.columns = frame.columns.str.title()
    crt = analyze_crt(frame, last_bar_closed=False)
    return dict(symbol=symbol, interval="5m", day=day, bars=ordered, daily=daily,
                source="Yahoo Finance", adjustment="unadjusted", mode="snapshot",
                dataAsOf=newest, retrievedAt=int(now.timestamp()), complete=False,
                isFinal=False, staleReason=None, crt=crt and crt["latest_setup"])


def refresh(symbol, prior, history, now, trading_days, provider=fetch):
    # Published EOD is authoritative. Discard the overlay, never mutate history.
    day = now.astimezone(WIB).date().isoformat()
    if history and history[-1]["time"] >= day:
        return dict(symbol=symbol, mode="EOD", daily=history[-1], isFinal=True,
                    dataAsOf=history[-1]["time"], source="GOZI EOD", bars=[])
    if prior.get("daily") and history and history[-1]["time"] >= prior["daily"]["time"]:
        prior = {}
    try:
        if not in_session(now, trading_days):
            raise ValueError("outside verified session")
        try:
            rows = list(provider(symbol))
        except Exception as exc:
            # Isolate third-party failures so the other symbols still refresh.
            raise RuntimeError("provider failure") from exc
        return snapshot(symbol, rows, prior, history, now, trading_days)
    except (ValueError, TypeError, KeyError, OSError, RuntimeError, OverflowError) as exc:
        return {**prior, "symbol": symbol, "mode": "stale", "staleReason": type(exc).__name__}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--trading-days", type=Path, required=True, help="Verified ISO dates, one per line")
    parser.add_argument("--private-cache", type=Path, required=True)
    args = parser.parse_args()
    days = set(args.trading_days.read_text().splitlines())
    cache = args.private_cache.resolve()
    if cache.is_relative_to(Path(__file__).resolve().parents[2]):
        parser.error("Keep private snapshots outside the repository")
    cache.mkdir(parents=True, exist_ok=True)
    failures = 0
    for symbol in SYMBOLS:
        path = cache / (symbol + ".json")
        prior = json.loads(path.read_text()) if path.exists() else {}
        history = json.loads(Path(f"data/charts/{symbol}.json").read_text())["1d"]["candles"]
        result = refresh(symbol, prior, history, datetime.now(timezone.utc), days)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(result, allow_nan=False))
        tmp.replace(path)
        print(symbol, result["mode"], result.get("dataAsOf"))
        failures += result["mode"] == "stale"
    return int(failures > 0)


if __name__ == "__main__":
    raise SystemExit(main())

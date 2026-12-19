"""Operator-verified IDX sessions. No scheduled network access by default."""
import argparse
from datetime import date, datetime, timedelta
import os
from backend.gozi import archive, eod, versions
import math
from pathlib import Path
from time import sleep

from backend.gozi import daily, personal, production as prod, store

SOURCE = "yahoo_unadjusted"


def fetch(symbol, start, target):
    if os.getenv("GITHUB_ACTIONS"):
        raise PermissionError("local provider only")
    ticker = "^JKSE" if symbol == "IHSG" else symbol + ".JK"
    for attempt in range(2):
        try:
            panel = prod.yahoo.download(ticker, start=start,
                        end=(date.fromisoformat(target)+timedelta(days=1)).isoformat(),
                        interval="1d", actions=True, progress=False, threads=False,
                        timeout=10, multi_level_index=False, auto_adjust=False)
            panel.attrs["ticker"] = ticker
            rows = list(prod.panel_rows(panel, ticker))
            if not rows:
                raise daily.DailyUnavailable("empty response")
            actions = [(symbol, daily.session_date(day), key, float(value))
                       for key in ("Dividends", "Stock Splits") if key in panel
                       for day, value in panel[key].dropna().items() if math.isfinite(value) and value > 0]
            return rows, actions
        except (TimeoutError, ConnectionError):
            if attempt:
                raise
            sleep(3)


def sessions(cfg, now):
    buffer = int(cfg.get("buffer_minutes",30))
    if not 0 <= buffer <= 420:
        raise ValueError("buffer must be 0..420 minutes")
    verified = set(cfg["verified_sessions"]) - set(cfg.get("holidays", []))
    # Never relax the existing 16:30 publication floor.
    return prod.completed_sessions(" ".join(verified), now-timedelta(minutes=buffer))


def refresh(directory, now=None):
    root = personal.outside_git(directory)
    config = root / "personal-config.json"
    if not config.exists():
        return "Provider off"
    now = now or datetime.now(daily.WIB)
    with versions.locked(root):
        try:
            result = _refresh(root, now)
        except Exception as exc:
            prod.write(root/"status.json",dict(at=now.isoformat(),status="Failed",error=type(exc).__name__))
            raise
        prod.write(root/"status.json",dict(at=now.isoformat(),status=result))
        return result


def _refresh(directory, now):
    root = personal.outside_git(directory)
    config = root / "personal-config.json"
    if not config.exists():
        return "CSV"
    if config.is_symlink() or not versions.private(root):
        raise ValueError("unsafe directory")
    cfg = prod.load(config)
    if cfg.get("provider") != "yahoo" or cfg.get("automation_authorized") is not True:
        return "Disabled"
    now = now or datetime.now(daily.WIB)
    days = sessions(cfg,now)
    if not days:
        return "No closed session"
    target = max(days)
    current = versions.active(root)
    def pause():
        sleep(max(1., min(60.,float(cfg.get("pace_seconds",2)))))
    if (current/"audit.json").exists():
        return eod.update(root,cfg,days,now,fetch,pause)
    prior = {}
    if current.exists():
        if current.resolve().parent != root:
            raise ValueError("invalid snapshot")
        previous = store.read(current) if (current / store.NAME).exists() else prod.load(current / "history.json")
        if previous["source"] != SOURCE:
            raise ValueError("use a separate Yahoo store")
        prior = previous["bars"]
    import re
    symbols = set(cfg["symbols"]) | {"IHSG"}
    if (len(symbols) < 2 or any(not re.fullmatch("[A-Z][A-Z0-9]{3}", s) for s in symbols)
            or prior and prior.keys() != symbols):
        raise ValueError("invalid or changed symbols")
    missing = set().union(*(days - {r["time"] for r in prior.get(s, [])} for s in symbols))
    if not missing:
        return "Current through " + target
    groups, actions = {}, []
    for symbol in sorted(symbols):
        if groups:
            pause()
        rows, events = fetch(symbol, min(missing), target)
        groups[symbol] = [r for r in rows if daily.session_date(r["time"]) in days]
        actions.extend(events)
    personal.build_snapshot(root, groups, SOURCE, days, target, now, actions)
    return "Updated " + target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    print(refresh(parser.parse_args().directory))

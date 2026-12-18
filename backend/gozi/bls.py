"""BLS public API v1. Monthly observations are independent of release events."""
import json
from datetime import datetime, timezone
from math import isfinite
from urllib.request import Request, urlopen

from backend.gozi.production import load, report, write

URL = "https://api.bls.gov/publicAPI/v1/timeseries/data/"
SERIES = {
    "CUUR0000SA0": ("CPI-U all items", "index 1982–84=100, NSA"),
    "WPUFD4": ("PPI final demand", "index Nov 2009=100, NSA"),
    "CES0000000001": ("Nonfarm payroll employment", "thousand jobs, SA"),
    "LNS14000000": ("Unemployment rate", "percent, SA"),
}


def fetch(key):
    req = Request(URL + key, headers={"Accept": "application/json"})
    with urlopen(req, timeout=15) as response:
        return json.load(response)


def observations(payload, key, now):
    if payload["status"] != "REQUEST_SUCCEEDED":
        raise ValueError("provider status")
    series, = payload["Results"]["series"]
    if series["seriesID"] != key:
        raise ValueError("series mismatch")
    monthly = {}
    for row in series["data"]:
        period = row["period"]
        if period == "M13":
            continue  # Annual average, never a monthly release.
        month = datetime.strptime(row["year"]+period, "%YM%m").strftime("%Y-%m")
        if month > now.strftime("%Y-%m") or month in monthly:
            raise ValueError("invalid month")
        if row["value"] in ("-", "", None):
            continue
        value = float(row["value"])
        if not isfinite(value) or value < 0 or (key == "LNS14000000" and value > 100):
            raise ValueError("invalid observation")
        monthly[month] = value
    if not monthly:
        raise ValueError("no observations")
    return monthly


def update(path, provider=fetch, now=None):
    now = now or datetime.now(timezone.utc)
    old = load(path)
    records = dict(old["series"])
    updated, failures = [], {}
    for key, (name, unit) in SERIES.items():
        prior = records.get(key, {})
        try:
            values = observations(provider(key), key, now)
            if prior and max(values) < prior["as_of"]:
                raise ValueError("regressive series")
        except (OSError, ValueError, TypeError, KeyError, AttributeError) as exc:
            failures[key] = getattr(exc, "code", type(exc).__name__)
            continue
        history = dict(prior.get("history", {}))
        revisions = list(prior.get("revisions", []))
        for month, value in values.items():
            if month in history and history[month] != value:
                revisions.append(dict(period=month, previous=history[month], value=value,
                                      observed_at=now.isoformat()))
            history[month] = value
        if history == prior.get("history"):
            continue
        records[key] = dict(name=name, unit=unit, source_url=URL+key, as_of=max(history),
                            updated_at=now.isoformat(), history=dict(sorted(history.items())),
                            revisions=revisions)
        updated.append(key)
    if updated:
        write(path, dict(old, series=records))
    report("BLS monthly observations", updated=updated, failures=failures,
           periods={k: r["as_of"] for k, r in records.items()})

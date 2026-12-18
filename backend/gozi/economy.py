"""Public BLS schedule facts and instrument definitions for the existing macro feed."""
import re
from datetime import datetime, timezone
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from backend.gozi.daily import WIB
from backend.gozi.production import load, report, write

BLS = "https://www.bls.gov/schedule/news_release/bls.ics"
SERIES = {
    "^JKSE": ("IDX Composite", "index", "points", "IDR"),
    "USDIDR=X": ("USD/IDR", "FX", "IDR per USD", "IDR"),
    "DX-Y.NYB": ("US Dollar Index", "index", "points", None),
    "^TNX": ("US Treasury 10Y yield", "yield", "percent", None),
    "^GSPC": ("S&P 500", "index", "points", "USD"),
    "^IXIC": ("Nasdaq Composite", "index", "points", "USD"),
    "^N225": ("Nikkei 225", "index", "points", "JPY"),
    "^HSI": ("Hang Seng", "index", "points", "HKD"),
    "^STI": ("Straits Times", "index", "points", "SGD"),
    "GC=F": ("Gold", "futures", "USD per troy ounce", "USD"),
    "SI=F": ("Silver", "futures", "USD per troy ounce", "USD"),
    "CL=F": ("WTI crude", "futures", "USD per barrel", "USD"),
    "BTC-USD": ("Bitcoin", "crypto pair", "USD per BTC", "USD"),
}


def describe(payload):
    for item in payload["macro"].values():
        name, kind, unit, currency = SERIES[item["symbol"]]
        item.update(name=name, kind=kind, unit=unit, currency=currency,
                    source="Yahoo Finance", definition="provider daily close, auto_adjust=False",
                    market_date=item["last_date"], interval="1d")
    payload["schema"] = 1
    return payload


def parse_schedule(text, now):
    """Accept explicit Eastern or UTC release times. Ignore unsupported event types."""
    unfolded = re.sub(r"\r?\n[ \t]", "", text)
    if "END:VCALENDAR" not in unfolded:
        raise ValueError("truncated calendar")
    events = {}
    for block in re.findall(r"BEGIN:VEVENT(.*?)END:VEVENT", unfolded, re.S):
        fields = {}
        for line in block.splitlines():
            key, sep, value = line.partition(":")
            if sep:
                fields[key] = value.strip()
        name = fields.get("SUMMARY", "").replace(r"\,", ",")
        if not re.search(r"Consumer Price Index|Producer Price Index|Employment Situation", name, re.I):
            continue
        if fields.get("STATUS") == "CANCELLED":
            continue
        start = next(k for k in fields if k.startswith("DTSTART"))
        raw = fields[start]
        if raw.endswith("Z"):
            zone = timezone.utc
        elif start.split("TZID=")[-1].strip('"') in ("America/New_York", "US/Eastern", "Eastern Standard Time"):
            zone = ZoneInfo("America/New_York")
        else:
            raise ValueError("ambiguous event timezone")
        stamp = datetime.strptime(raw.rstrip("Z"), "%Y%m%dT%H%M%S").replace(tzinfo=zone)
        local = stamp.astimezone(WIB)
        uid = fields["UID"]
        if not uid:
            raise ValueError("empty event id")
        period = re.search(r"\b([A-Za-z]+ 20\d{2})\b", name)
        events[uid] = dict(id=uid, event=name, country="US", currency="USD",
                           period=period.group(1) if period else None, impact=None,
                           date=local.date().isoformat(), time_wib=local.strftime("%H:%M WIB"),
                           scheduled_at=stamp.astimezone(timezone.utc).isoformat(),
                           released_at=None, actual=None, previous=None, revised_previous=None,
                           forecast=None, unit=None, history=[], source="BLS", source_url=BLS,
                           status="upcoming" if stamp > now else "missing")
    if not events:
        raise ValueError("no supported releases")
    return events


def update_calendar(path, now, fetch):
    old = load(path)
    trusted = old.get("source") == "BLS"
    try:
        incoming = parse_schedule(fetch(), now)
    except (OSError, ValueError, StopIteration, KeyError, TimeoutError) as exc:
        report("BLS unavailable", reason=type(exc).__name__)
        if trusted:
            return
        incoming = {}
    previous = {e["id"]: e for e in old["events"]} if trusted else {}
    for uid, event in incoming.items():
        prior = previous.get(uid, {})
        if prior.get("status") == "released":
            continue
        if prior.get("scheduled_at") == event["scheduled_at"] and prior.get("event") == event["event"]:
            event["updated_at"] = prior["updated_at"]
        else:
            event["updated_at"] = now.isoformat()
        previous[uid] = event
    for uid, event in previous.items():
        if uid not in incoming and event["status"] != "released":
            event["status"] = "stale"
    events = sorted(previous.values(), key=lambda e: e["scheduled_at"])
    if trusted and old["events"] == events:
        return report("BLS unchanged", count=len(events))
    payload = dict(schema=1, source="BLS" if incoming else "unavailable", events=events,
                   source_url=BLS, coverage="US CPI, PPI and Employment Situation schedule only",
                   last_updated=now.astimezone(WIB).strftime("%Y-%m-%d %H:%M:%S WIB") if incoming else None)
    if payload != old:
        write(path, payload)
    report("BLS schedule", count=len(events))


def download_schedule():
    req = Request(BLS, headers={"User-Agent": "GOZI-Terminal/1.3 calendar subscription"})
    with urlopen(req, timeout=15) as response:
        return response.read(4_000_000).decode("utf-8-sig")

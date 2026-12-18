"""Summarize existing observations without assigning new publication times."""
from collections import Counter
from datetime import date
from math import isfinite
from pathlib import Path
from urllib.parse import urlsplit

from backend.gozi.daily import normalize
from backend.gozi.production import load, report, write


def number(value):
    return type(value) in (int, float) and isfinite(value)


def breadth(rows):
    changes = [r["change_pct"] for r in rows if number(r.get("change_pct"))]
    result = dict(up=sum(x > 0 for x in changes), down=sum(x < 0 for x in changes),
                  flat=changes.count(0), denominator=len(changes),
                  bear_crt_count=sum(bool(r.get("crt_bear")) for r in rows))
    for key in ("ma20", "ma50"):
        valid = [r for r in rows if number(r.get(key)) and r[key] > 0 and
                 isinstance(r.get("above_"+key), bool)]
        result[key+"_count"] = len(valid)
        result["above_"+key+"_pct"] = (round(100*sum(r["above_"+key] for r in valid)/len(valid), 1)
                                      if valid else None)
    result["net_adv_dec"] = result["up"]-result["down"]
    return result


def validate_actions(payload):
    """Only reviewed records are eligible. Do not infer events from yields or price gaps."""
    seen = set()
    for event in payload["events"]:
        key = event["id"]
        if not key or key in seen or not event["ticker"] or not event["source"]:
            raise ValueError("missing or duplicate action identity")
        seen.add(key)
        url = urlsplit(event["source_url"])
        if not url.hostname or url.scheme != "https":
            raise ValueError("missing disclosure")
        kind = event["type"]
        if kind not in ("dividend", "split", "reverse_split", "rights"):
            raise ValueError("unsupported action")
        for field in ("announcement_date", "ex_date", "payment_date", "effective_date"):
            if event.get(field):
                date.fromisoformat(event[field])
        if kind == "dividend":
            if not event.get("ex_date") or not event.get("currency") or not number(event.get("amount")) or event["amount"] <= 0:
                raise ValueError("incomplete dividend")
        elif not event.get("effective_date") or not event.get("terms"):
            raise ValueError("incomplete action")


def summarize(root):
    screen = load(root/"screener_idx.json")
    stocks = screen["1d"]["all_data"]
    day = stocks["IHSG"]["last_date"]
    valid, invalid = {}, []
    for symbol, row in stocks.items():
        if symbol == "IHSG" or row.get("last_date") != day:
            continue
        series = load(root/"charts"/(symbol+".json"))["1d"]
        candle, volume = series["candles"][-1], series["volume"][-1]
        try:
            bar = normalize(dict(candle, volume=volume["value"]))
            if bar.time != day or volume["time"] != day or bar.close != row["close"]:
                raise ValueError("inconsistent close")
        except (TypeError, ValueError, KeyError):
            invalid.append(symbol)
            continue
        valid[symbol] = row
    cache = load(root/"fundamentals_cache.json")
    fields = ("market_cap_t", "eps", "per", "pbv", "roe_pct", "roa_pct", "der",
              "revenue_growth_pct", "profit_margin_pct", "div_yield_pct")
    counts = Counter(k for s in stocks if s != "IHSG" for k in fields if number(cache.get(s, {}).get(k)))
    sectors = Counter(r["sector"] for r in valid.values() if r.get("sector") not in (None, "", "IDX Equity", "-"))
    actions = load(root/"corporate_actions.json")
    validate_actions(actions)
    news = load(root/"market_news.json")
    coverage = dict(schema=1, as_of=day, universe=len(stocks)-1, excluded=sorted(invalid),
                    eligible=sorted(valid), breadth=breadth(list(valid.values())), sectors=sectors,
                    counts=counts, actions=len(actions["events"]), news=len(news["articles"]),
                    capabilities=dict(ohlcv=True, fundamentals="snapshot", filings=False,
                                      corporate_actions=bool(actions["events"]), live=False))
    if not valid:
        raise ValueError("no eligible daily observations")
    write(root/"coverage.json", coverage)
    report("coverage", as_of=day, eligible=len(valid), invalid=len(invalid), eps=counts["eps"],
           actions=coverage["actions"], news=coverage["news"])


if __name__ == "__main__":
    summarize(Path("data"))

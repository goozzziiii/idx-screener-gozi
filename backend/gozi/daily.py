"""Opt-in daily IDX contract. No scheduled job, persistence or publication."""
from dataclasses import dataclass, replace
from datetime import date, datetime, timezone
from math import isfinite
from numbers import Real
from typing import Callable, Iterable, Mapping
from zoneinfo import ZoneInfo

from backend.gozi.providers import yahoo

WIB = ZoneInfo("Asia/Jakarta")
FIELDS = ("open", "high", "low", "close", "volume")
DailyProvider = Callable[[str], Iterable[Mapping]]
PROVIDERS: dict[str, DailyProvider] = {"yahoo": yahoo.daily_rows}


@dataclass(frozen=True)
class Bar:
    time: str
    open: float
    high: float
    low: float
    close: float
    volume: float


@dataclass(frozen=True)
class Snapshot:
    symbol: str
    source: str
    bars: tuple[Bar, ...]
    retrieved_at: int  # UTC Unix seconds of the last accepted observation
    duplicates: int = 0
    stale_reason: str | None = None

    @property
    def data_as_of(self):
        return self.bars[-1].time


def session_date(value):
    # Daily labels without a timezone already represent exchange dates.
    if value != value:  # pandas NaT also passes isinstance(datetime).
        raise ValueError("missing session date")
    if isinstance(value, datetime):
        if value.tzinfo is not None:
            value = value.astimezone(WIB)
        elif value.time() != datetime.min.time():
            raise ValueError("ambiguous daily timestamp")
        value = value.date()
    if isinstance(value, str):
        value = date.fromisoformat(value)
    if not isinstance(value, date):
        raise ValueError("missing session date")
    return value.isoformat()


def normalize(row):
    values = [row[k] for k in FIELDS]
    if any(isinstance(v, bool) or not isinstance(v, Real) or not isfinite(v) for v in values):
        raise ValueError("missing or non-finite OHLCV")
    bar = Bar(session_date(row["time"]), *map(float, values))
    if not (0 < bar.low <= min(bar.open, bar.close) <= max(bar.open, bar.close)
            <= bar.high and bar.volume >= 0):
        raise ValueError("invalid OHLCV")
    return bar


class DailyUnavailable(Exception):
    """No valid response or compatible previous snapshot."""


def refresh(symbol: str, *, source="yahoo", prior=None, now=None, expected_day=None,
            providers: Mapping[str, DailyProvider] | None = None) -> Snapshot:
    """Refresh one IDX symbol. The caller supplies any last verified snapshot."""
    provider = (PROVIDERS if providers is None else providers)[source]
    if prior and (prior.symbol, prior.source) != (symbol, source):
        raise ValueError("incompatible snapshot")
    if now is not None and now.utcoffset() is None:
        raise ValueError("timezone required")
    expected = session_date(expected_day) if expected_day is not None else None

    def unavailable(reason, cause=None):
        if prior:
            return replace(prior, stale_reason=reason)
        raise DailyUnavailable(reason) from cause

    try:
        rows = list(provider(symbol))
    except Exception as exc:
        # Include failures raised while consuming a provider's lazy response.
        return unavailable("provider failure", exc)
    stamp = now or datetime.now(timezone.utc)
    if not rows:
        return unavailable("empty response")
    try:
        incoming = {}
        for row in rows:
            bar = normalize(row)
            incoming[bar.time] = bar  # Last valid correction for each session wins.
    except (TypeError, ValueError, KeyError, OverflowError) as exc:
        return unavailable("invalid response", exc)

    latest = max(incoming)
    if latest > session_date(stamp):
        return unavailable("future session")
    if prior and (latest < prior.data_as_of or stamp.timestamp() < prior.retrieved_at):
        return unavailable("regressive response")
    if expected and latest < expected:
        return unavailable("behind expected session")

    combined = {b.time: b for b in prior.bars} if prior else {}
    combined.update(incoming)
    return Snapshot(symbol, source, tuple(combined[k] for k in sorted(combined)),
                    int(stamp.timestamp()), duplicates=len(rows) - len(incoming))

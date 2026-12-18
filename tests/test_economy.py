import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from backend.gozi.economy import describe, parse_schedule, update_calendar
from backend.gozi.production import load, write

NOW = datetime(2025, 2, 1, tzinfo=timezone.utc)


def event(key, day):
    return f"""BEGIN:VEVENT
UID:{key}
DTSTART;TZID=America/New_York:{day}T083000
SUMMARY:Consumer Price Index for December 2024
END:VEVENT
"""


class Economy(unittest.TestCase):
    def test_dst_and_nulls(self):
        rows = parse_schedule(event("a", "20250115")+event("b", "20250715")+"END:VCALENDAR", NOW)
        self.assertEqual(rows["a"]["time_wib"], "20:30 WIB")
        self.assertEqual(rows["b"]["time_wib"], "19:30 WIB")
        self.assertEqual(rows["a"]["status"], "missing")
        self.assertEqual(rows["b"]["status"], "upcoming")
        self.assertIsNone(rows["a"]["forecast"])
        self.assertIsNone(rows["a"]["actual"])

    def test_fallback_quarantine_recovery_and_no_churn(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"events.json"
            write(path, dict(source="fallback_structured", events=[{}]))
            update_calendar(path, NOW, lambda: "")
            self.assertEqual(load(path)["events"], [])
            def feed():
                return event("x", "20250715")+"END:VCALENDAR"
            update_calendar(path, NOW, feed)
            before = path.read_bytes()
            update_calendar(path, NOW.replace(day=2), feed)
            update_calendar(path, NOW.replace(day=3), lambda: "truncated")
            self.assertEqual(path.read_bytes(), before)

    def test_macro_contract(self):
        payload = load(Path("data/market_macro.json"))
        self.assertEqual(describe(payload)["macro"]["GOLD"]["kind"], "futures")
        self.assertEqual(payload["macro"]["NDX"]["name"], "Nasdaq Composite")


class Monthly(unittest.TestCase):
    def test_revision_and_failures(self):
        from backend.gozi.bls import update
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp)/"monthly.json"
            write(path, {"series": {}})
            value = "10.1"
            def fetch(key):
                if key != "CUUR0000SA0":
                    raise TimeoutError()
                return dict(status="REQUEST_SUCCEEDED", Results={"series": [
                    dict(seriesID=key, data=[dict(year="2024", period="M12", value=value),
                                             dict(year="2024", period="M13", value="900")])]})
            update(path, fetch, NOW)
            value = "10.2"
            update(path, fetch, NOW.replace(day=2))
            series = load(path)["series"]["CUUR0000SA0"]
            self.assertEqual(series["history"], {"2024-12": 10.2})
            self.assertEqual(series["revisions"][0]["previous"], 10.1)
            before = path.read_bytes()
            value = "NaN"
            update(path, fetch, NOW)
            self.assertEqual(path.read_bytes(), before)

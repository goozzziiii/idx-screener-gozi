import json
import unittest
from datetime import datetime
from unittest.mock import patch

import pandas as pd

from backend.gozi.intraday import WIB, fetch, in_session, refresh

DAY = "2025-01-31"


def clock(time, day=DAY):
    return datetime.fromisoformat(day + "T" + time).replace(tzinfo=WIB)


def bar(time="09:10", **updates):
    return dict({"time": int(clock(time).timestamp()), "open": 105, "high": 108,
                 "low": 97, "close": 106, "volume": 0}, **updates)


class Intraday(unittest.TestCase):
    def setUp(self):
        self.history = [dict(time=f"2025-01-{d}", open=105, high=110, low=100, close=105)
                        for d in (27, 28, 29, 30)]

    def run_feed(self, rows, prior=None):
        return refresh("BBCA", prior or {}, self.history, clock("09:12"), {DAY}, lambda s: rows)

    def test_sort_correction_gap_partial_and_crt(self):
        result = self.run_feed([bar(), bar("09:00", volume=10), bar(close=107)])
        self.assertEqual(len(result["bars"]), 2)
        self.assertEqual(result["daily"]["volume"], 10)
        self.assertEqual(result["daily"]["close"], 107)
        self.assertFalse(result["bars"][-1]["isFinal"])
        self.assertTrue(result["bars"][0]["isFinal"])
        self.assertFalse(result["complete"])
        self.assertEqual(result["crt"]["status"], "POTENTIAL")
        json.dumps(result, allow_nan=False)

    def test_corrupt_or_missing_retains_last_valid(self):
        prior = self.run_feed([bar()])
        for rows in ([], [bar(low=float("nan"))], [bar(high=100)], [bar(volume=-1)],
                     [bar("09:00")], [bar("09:15")], [{}]):
            stale = self.run_feed(rows, prior)
            self.assertEqual(stale["mode"], "stale")
            self.assertEqual(stale["daily"], prior["daily"])
            self.assertEqual(stale["dataAsOf"], prior["dataAsOf"])

    def test_failed_provider_retains_snapshot(self):
        prior = self.run_feed([bar()])

        def offline(symbol):
            raise TimeoutError()

        stale = refresh("BBCA", prior, self.history, clock("09:15"), {DAY}, offline)
        self.assertEqual(stale["mode"], "stale")
        self.assertEqual(stale["retrievedAt"], prior["retrievedAt"])

    def test_session(self):
        self.assertFalse(in_session(clock("09:00"), set()))
        for time in ("11:30", "13:55", "15:50"):
            self.assertFalse(in_session(clock(time), {DAY}))
        self.assertTrue(in_session(clock("14:00"), {DAY}))
        thu = "2025-01-30"
        self.assertTrue(in_session(clock("13:30", thu), {thu}))
        self.assertFalse(in_session(clock("12:05", thu), {thu}))

    def test_eod_wins(self):
        prior = self.run_feed([bar()])
        self.history.append(dict(time=DAY, close=111))
        result = self.run_feed([bar()], prior)
        self.assertEqual(result["mode"], "EOD")
        self.assertEqual(result["daily"]["close"], 111)
        self.assertEqual(len(self.history), 5)

    @patch("backend.gozi.intraday.yahoo.download")
    def test_provider(self, download):
        download.return_value = pd.DataFrame([[105, 108, 97, 106, 0]], index=[clock("09:10")],
                                            columns=["Open", "High", "Low", "Close", "Volume"])
        self.assertEqual(list(fetch("BBCA")), [bar()])

"""Exercise scheduled job entry points without fetching or replacing market data."""
import json
import unittest
from pathlib import Path

import pandas as pd

import calendar_feed
import fundamentals
import harmonic_vwap
import screener


class Pipeline(unittest.TestCase):
    def test_daily(self):
        source = json.loads(Path("data/charts/BBCA.json").read_text())["1d"]
        frame = pd.DataFrame(source["candles"])
        frame["volume"] = [v["value"] for v in source["volume"]]
        frame.index = pd.to_datetime(frame.pop("time"))
        frame.columns = frame.columns.str.title()
        chart, summary = screener.process_timeframe(frame, "BBCA", "1d", frame.index[-1])
        self.assertEqual(chart["candles"], source["candles"])
        self.assertEqual(summary["close"], source["candles"][-1]["close"])
        self.assertIn("crt", chart)
        self.assertTrue(harmonic_vwap.compute_institutional_vwap(frame)["MTD"])
        self.assertIsInstance(harmonic_vwap.detect_harmonic_patterns(frame), list)
        self.assertTrue(Path("daftar_saham.xlsx.xlsx").is_file())

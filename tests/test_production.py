import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

import pandas as pd

import screener
from backend.gozi import daily, production as prod

NOW = datetime(2025, 1, 31, 10, tzinfo=timezone.utc)
DAY = "2025-01-31"
OLD = "2025-01-30"


def panel(symbol, end=DAY):
    df = pd.DataFrame([[100, 110, 90, 105, 200]]*400, columns=prod.COLS,
                      index=pd.bdate_range(end=end, periods=400))
    return pd.concat({symbol: df}, axis=1)


def chart(days):
    return {"ticker": "BBCA", "1d": {
        "candles": [dict(time=d, open=100, high=110, low=90, close=105) for d in days],
        "volume": [dict(time=d, value=200) for d in days]}}


class Production(unittest.TestCase):
    def test_verified_dates(self):
        self.assertFalse(prod.completed_sessions("", NOW))
        self.assertFalse(prod.completed_sessions(DAY, NOW.replace(hour=9)))
        self.assertEqual(prod.completed_sessions(DAY, NOW.replace(hour=9, minute=30)), {DAY})
        with self.assertRaises(ValueError):
            prod.completed_sessions("2025-02-01", NOW)

    def test_merge_and_gates(self):
        old = chart(["2025-01-29", OLD])
        new = chart([OLD, DAY])
        prod.preserve(old, new, {DAY})
        self.assertEqual(len(new["1d"]["candles"]), 3)
        with self.assertRaises(ValueError):
            prod.preserve(old, chart([DAY]), {DAY})
        with self.assertRaises(ValueError):
            prod.preserve(dict(old, basis="adjusted"), chart([OLD, DAY]), {DAY})
        with self.assertRaises(ValueError):
            prod.preserve(old, chart([OLD, DAY]), {OLD})

    @patch("backend.gozi.production.time.sleep")
    @patch("backend.gozi.production.yahoo.download")
    def test_retry(self, fetch, sleep):
        fetch.side_effect = [TimeoutError(), panel("BBCA.JK")]
        self.assertEqual(len(prod.download(["BBCA.JK"])), 400)
        self.assertEqual(fetch.call_count, 2)

    def test_incremental_panel(self):
        raw = panel("BBCA.JK")
        prior = list(prod.panel_rows(raw.iloc[:-1], "BBCA.JK"))
        frame, rows, dupe = prod.validated_frame(raw.tail(2), "BBCA.JK", {DAY}, NOW, prior)
        self.assertEqual((len(frame), len(rows), dupe), (400, 400, 1))
        raw.iloc[-1, -1] = float("nan")
        with self.assertRaises(daily.DailyUnavailable):
            prod.validated_frame(raw, "BBCA.JK", {DAY}, NOW)

    @patch.dict("os.environ", GOZI_YAHOO_SCOPE="idx", IDX_SESSIONS=DAY)
    @patch("backend.gozi.production.time.sleep")
    @patch("screener.get_all_idx_tickers", return_value=["BBCA.JK"])
    @patch("backend.gozi.production.download")
    def test_staged_pipeline(self, download, tickers, sleep):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "data"
            cache = Path(tmp) / "cache"
            path = root / "screener_idx.json"
            seed = {tf: {"all_data": {s: {"last_date": OLD} for s in ("BBCA", "IHSG")}}
                    for tf in prod.FRAMES}
            prod.write(path, seed)
            download.side_effect = [panel("^JKSE"), TimeoutError()]
            with self.assertRaises(daily.DailyUnavailable):
                prod.run(screener, root, cache, NOW)
            self.assertEqual(prod.load(path), seed)
            self.assertFalse((root / "charts").exists())
            download.side_effect = [panel("^JKSE"), panel("BBCA.JK")]
            prod.run(screener, root, cache, NOW)
            self.assertEqual(prod.load(path)["metadata"]["updated"], 1)
            self.assertEqual(prod.load(root / "charts/BBCA.json")["1d"]["candles"][-1]["time"], DAY)
            before = path.read_bytes()
            prod.run(screener, root, cache, NOW)
            self.assertEqual(path.read_bytes(), before)
            self.assertEqual(download.call_count, 4)

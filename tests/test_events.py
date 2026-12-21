from contextlib import closing
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from backend.gozi import events as e, quant


def history(n):
    bars = []
    for i in range(n):
        stamp = (date(2025, 1, 6)+timedelta(days=i)).isoformat()
        bars.append(dict(time=stamp, open=105, high=108 if i==4 else 110, low=97 if i==4 else 100,
                         close=106 if i==4 else 105, volume=10 if i==20 else 1))
    return quant.History("TEST", "raw", tuple(bars))


class TestEvents(unittest.TestCase):
    def test_availability(self):
        series = history(15)
        self.assertFalse(e.segments(series, history(14), "1w"))
        self.assertEqual(e.segments(series, series, "1w")[0][0]["time"], "2025-01-20")
        broken = quant.History("TEST", "raw", series.bars[:8]+series.bars[9:])
        self.assertFalse(e.segments(broken, series, "1w"))
        self.assertEqual(list(map(len, e.segments(broken, series, "1d"))), [8,6])

    def test_prefix(self):
        series = history(52)
        observed = list(e.legacy(series.bars, "1d"))
        self.assertTrue(any(r["type"]=="crt" and r["confirmedAt"]=="2025-01-10" for r in observed))
        self.assertEqual(list(e.legacy(series.bars[:45], "1d")),
                         [r for r in observed if r["observed"]<=series.bars[44]["time"]])

    def test_store(self):
        series = history(23)
        with TemporaryDirectory() as folder:
            args = ("fixture", series, series, "1d")
            with closing(e.database(Path(folder))) as db:
                rows = e.cached(db, *args)
                self.assertTrue(e.confluence(rows, "2025-01-26", [("1d","relativeVolume")], "2025-01-26"))
                self.assertFalse(e.confluence(rows, "2025-01-25", [("1d","relativeVolume")], "2025-01-06"))
            with closing(e.database(Path(folder))) as db, patch.object(e, "generate", side_effect=RuntimeError):
                self.assertEqual(rows, e.cached(db, *args))
                with self.assertRaises(RuntimeError):
                    e.cached(db, "revision", *args[1:])
                with self.assertRaises(RuntimeError):
                    e.cached(db, *args, params=dict(volumeRatio=3))
                self.assertEqual(db.execute("select count(*) from runs").fetchone()[0], 1)
        with TemporaryDirectory() as folder, self.assertRaises(ValueError):
            (Path(folder)/".git").touch()
            e.database(Path(folder))

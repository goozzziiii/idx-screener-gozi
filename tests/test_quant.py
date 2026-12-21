from pathlib import Path
from tempfile import TemporaryDirectory
import sqlite3
import unittest

import numpy as np
import pandas as pd

from backend.gozi import quant as q


def history(values, basis="raw", symbol="A"):
    return q.History(symbol, basis, tuple(dict(time=f"2025-01-{i:02}", close=x)
                                         for i, x in enumerate(values, 1) if x is not None))


class ResearchTests(unittest.TestCase):
    def test_reference(self):
        prices = [100, 125, 120, 122, 134]
        index = [80, 83, 80, 79, 84]
        panel = q.align(history(prices), history(index), "2025-01-05")
        frame = pd.DataFrame(panel.observations())
        returns = pd.Series(prices).pct_change().iloc[1:]
        np.testing.assert_allclose(frame.simple.iloc[1:], returns)
        np.testing.assert_allclose(frame.log.iloc[1:], np.diff(np.log(prices)))
        np.testing.assert_allclose(frame.cumulative, np.array(prices)/100-1)
        np.testing.assert_allclose(frame.excess.iloc[1:], returns-pd.Series(index).pct_change().iloc[1:])
        np.testing.assert_allclose(q.annualized(returns, 12),
                                   [(134/100)**3-1, returns.std()*np.sqrt(12)])
        self.assertAlmostEqual(panel.outcome(1, 3)["excess"], 134/125-84/83)
        self.assertEqual(panel.outcome(2, 3)["status"], "censored")
        self.assertEqual(list(q.align(history(prices), history(index), "2025-01-03").observations()),
                         list(panel.observations())[:3])

    def test_gaps(self):
        panel = q.align(history([1, None, 3, 6, 0, 7]), history([1, 1, 1, 1, 1]), "2025-01-06")
        self.assertEqual(panel.off_grid, 1)
        self.assertEqual([r["simple"] for r in panel.observations()], [None, None, None, 1, None])
        self.assertEqual(panel.outcome(0, 3)["status"], "missing")
        self.assertEqual(list(q.rolling([1, None, 2, 3], 2)), [None, None, None, (2, 3)])
        self.assertEqual(list(q.rolling([None, 1], 2, 1)), [None, (1,)])
        self.assertIsNone(q.annualized([.1, None]))
        with self.assertRaises(ValueError):
            q.align(history([1]), history([1], "adjusted"), "2025-01-01")
        with self.assertRaises(ValueError):
            q.History("A", "raw", history([1]).bars*2)

    def test_revision(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            version = root / "snapshot-1"
            version.mkdir()
            (root/"current.txt").write_text(version.name)
            path = version/q.store.NAME
            db = sqlite3.connect(path)
            self.addCleanup(db.close)
            db.executescript("""
                CREATE TABLE feed(source);
                INSERT INTO feed VALUES ('fixture');
                CREATE TABLE bars(symbol,frame,time,open,high,low,close,volume);
                INSERT INTO bars VALUES ('A','1d','2025-01-01',1,1,1,1,1);
            """)
            def revision():
                return q.snapshot(root, "2025-01-01")[0]
            before = path.read_bytes()
            initial = revision()
            self.assertEqual(before, path.read_bytes())
            with db:
                db.execute("INSERT INTO bars VALUES ('A','1d','2025-01-02',2,2,2,2,2)")
            self.assertEqual(initial, revision())
            with db:
                db.execute("UPDATE bars SET volume=2")
            self.assertNotEqual(initial, revision())
            db.close()

from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import pandas as pd
from backend.gozi import daily, production, update, store


@patch.dict("os.environ", {"GITHUB_ACTIONS":""})
class Recovery(unittest.TestCase):
    @patch("backend.gozi.update.sleep")
    @patch("backend.gozi.providers.yahoo.download")
    def test_updates(self, download, sleep):
        dates = pd.bdate_range(end="2025-01-31", periods=100)
        sessions = list(dates.strftime("%Y-%m-%d"))
        def frame(ticker, start, end, **kwargs):
            return pd.DataFrame([[10, 12, 9, 11, 500]]*100, columns=production.COLS,
                                index=dates).loc[start:].loc[lambda df: df.index < end]
        download.side_effect = frame
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            config = root / "personal-config.json"
            current = root / "current"
            cfg = dict(provider="yahoo", symbols=["BBCA"], verified_sessions=sessions)
            production.write(config, cfg)
            self.assertEqual(update.refresh(root), "Disabled")
            download.assert_not_called()
            production.write(config, dict(cfg, automation_authorized=True))
            update.refresh(root, datetime(2025,1,31,15,tzinfo=daily.WIB))
            before = current.resolve()
            self.assertEqual(len(store.read(before)["bars"]["BBCA"]), 99)
            download.side_effect = TimeoutError()
            with self.assertRaises(TimeoutError):
                update.refresh(root)
            self.assertEqual(before, current.resolve())
            download.side_effect = frame
            update.refresh(root)
            self.assertEqual(download.call_args.kwargs["start"], sessions[-1])
            self.assertEqual(len(store.read(current)["bars"]["IHSG"]), 100)
            download.reset_mock()
            update.refresh(root)
            download.assert_not_called()

    @patch("backend.gozi.update.sleep")
    @patch("backend.gozi.providers.yahoo.download")
    def test_calendar_gap_and_rollback(self, download, sleep):
        from contextlib import closing
        import sqlite3
        dates = pd.bdate_range(end="2025-01-31", periods=60)
        sessions = list(dates.strftime("%Y-%m-%d"))
        frame = pd.DataFrame([[10,12,9,11,500]] * 60, columns=production.COLS, index=dates)
        frame["Dividends"] = 0.
        frame.loc[dates[-1], "Dividends"] = 1.25
        download.return_value = frame
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            config = root / "personal-config.json"
            current = root / "current"
            cfg = dict(provider="yahoo", symbols=["BBCA"], automation_authorized=True)
            production.write(config, dict(cfg, verified_sessions=sessions[:55]+sessions[56:]))
            update.refresh(root)
            self.assertEqual(len(store.read(current)["bars"]["BBCA"]),59)
            before = current.resolve()
            production.write(config, dict(cfg, verified_sessions=sessions))
            with patch("backend.gozi.personal.prod.write", side_effect=OSError("disk full")):
                with self.assertRaises(OSError):
                    update.refresh(root)
            self.assertEqual(current.resolve(),before)
            update.refresh(root)
            self.assertEqual(len(store.read(current)["bars"]["BBCA"]),60)
            with closing(sqlite3.connect(current/store.NAME)) as db:
                self.assertEqual(db.execute("select value from actions where symbol='BBCA'").fetchall(),[(1.25,)])

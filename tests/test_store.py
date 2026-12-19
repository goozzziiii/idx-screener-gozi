from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import pandas as pd
from backend.gozi import daily, production, update, store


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

import unittest
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from contextlib import closing
import sqlite3

import pandas as pd

from backend.gozi import daily, production as prod, update, store, versions, archive


class EndOfDay(unittest.TestCase):
    def test_sessions(self):
        cfg=dict(verified_sessions=["2025-01-30","2025-01-31"], holidays=["2025-01-30"],buffer_minutes=45)
        now=datetime(2025,1,31,17,14,tzinfo=daily.WIB)
        self.assertFalse(update.sessions(cfg,now))
        self.assertEqual(update.sessions(cfg,now.replace(minute=15)),{"2025-01-31"})

    @patch("backend.gozi.update.sleep")
    @patch("backend.gozi.update.fetch")
    def test_archive_refresh(self,fetch,pause):
        days=list(pd.bdate_range(end="2025-01-31",periods=100).strftime("%Y-%m-%d"))
        rows=[dict(time=d,open=100,high=110,low=90,close=105,volume=100) for d in days]
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            stage=root/"seed"
            stage.mkdir()
            store.save(stage,root/"current",archive.SOURCE,{s:rows[:-1] for s in ["IHSG","TEST"]},0)
            data=stage/"data"
            screen={tf:dict(all_data={}) for tf in prod.FRAMES}
            with closing(sqlite3.connect(stage/store.NAME)) as db:
                archive.rebuild(db,screen,data,["IHSG","TEST"])
            for name,payload in [("market_news",{"articles":[]}),("corporate_actions",{"events":[]}),("fundamentals_cache",{})]:
                prod.write(data/(name+".json"),payload)
            archive.finalize(data,screen,archive.SOURCE)
            prod.write(stage/"audit.json",{})
            versions.publish(stage)
            cfg=dict(provider="yahoo",verified_sessions=days,automation_authorized=True,archive_basis_confirmed=True)
            prod.write(root/"personal-config.json",cfg)
            before=versions.active(root).resolve()
            now=datetime(2025,1,31,18,tzinfo=daily.WIB)
            fetch.return_value=([dict(rows[-2],close=107),rows[-1]],[])
            self.assertIn("retained",update.refresh(root,now))
            self.assertEqual(versions.active(root).resolve(),before)
            fetch.return_value=(rows[-6:],[])
            self.assertIn("Updated",update.refresh(root,now))
            current=versions.active(root)
            self.assertTrue((before/store.NAME).exists())
            with closing(sqlite3.connect(current/store.NAME)) as db:
                for tf in prod.FRAMES:
                    self.assertEqual(archive.frame(db,"TEST",tf).Close.iloc[-1],105)
            self.assertEqual(prod.load(current/"data/screener_idx.json")["metadata"]["as_of"],days[-1])
            fetch.reset_mock()
            update.refresh(root,now)
            fetch.assert_not_called()

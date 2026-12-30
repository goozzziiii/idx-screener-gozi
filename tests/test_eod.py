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
            prod.write(root/"personal-config.json",dict(cfg,storage="cloud",
                       calendar_through=days[-1],cloud_storage_authorized=True))
            self.assertIn("Updated",update.refresh(root,now,cloud=True))
            current=versions.active(root)
            self.assertTrue((before/store.NAME).exists())
            with closing(sqlite3.connect(current/store.NAME)) as db:
                for tf in prod.FRAMES:
                    self.assertEqual(archive.frame(db,"TEST",tf).Close.iloc[-1],105)
            self.assertEqual(prod.load(current/"data/screener_idx.json")["metadata"]["as_of"],days[-1])
            fetch.reset_mock()
            update.refresh(root,now)
            fetch.assert_not_called()

    @patch("backend.gozi.update.fetch")
    def test_scheduler_privacy_and_calendar(self,fetch):
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            now=datetime(2025,1,31,18,tzinfo=daily.WIB)
            cfg=dict(provider="yahoo",storage="cloud",verified_sessions=["2025-01-31"])
            def run(**changes):
                cfg.update(changes)
                prod.write(root/"personal-config.json",cfg)
                return update.refresh(root,now,cloud=True)
            self.assertEqual(run(),"Disabled")
            self.assertEqual(run(automation_authorized=True),"Cloud storage unverified")
            self.assertEqual(update.refresh(root,now),"Cloud storage unverified")
            self.assertIn("Calendar expired",run(cloud_storage_authorized=True,calendar_through="2025-01-30"))
            self.assertEqual(run(calendar_through="2025-01-31",holidays=["2025-01-31"]),"No closed session")
            fetch.assert_not_called()
            self.assertFalse((root/"current").exists())

    @patch("backend.gozi.providers.yahoo.download",side_effect=AssertionError)
    def test_scheduled_export_catchup(self,download):
        sessions=list(pd.bdate_range(end="2025-01-31",periods=400).strftime("%Y-%m-%d"))
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            cfg=dict(provider="csv",source_id="broker_raw",calendar_through=sessions[-1],verified_sessions=sessions)
            prod.write(root/"personal-config.json",cfg)
            def deliver(dates):
                (root/"eod.csv").write_text("symbol,time,open,high,low,close,volume\n"+"".join(
                    f"{s},{d},100,110,90,104,200\n" for s in ["TEST","IHSG"] for d in dates))
            def tick(day):
                return update.refresh(root,datetime(2025,1,day,19,tzinfo=daily.WIB),scheduled=True)
            self.assertIn("Waiting",tick(29))
            deliver(sessions[:-2])
            self.assertIn("Updated",tick(29))
            before=versions.active(root).resolve()
            for invalid in ([sessions[-1]],sessions[-2:]+[sessions[-1]],["2025-02-03"]):
                deliver(invalid)
                with self.assertRaises(ValueError):
                    tick(31)
                self.assertEqual(versions.active(root).resolve(),before)
            deliver(sessions[-2:])
            self.assertEqual(tick(31),"Updated 2025-01-31")
            after=versions.active(root).resolve()
            self.assertNotEqual(after,before)
            self.assertEqual(tick(31),"Current through 2025-01-31")
            self.assertEqual(versions.active(root).resolve(),after)
            self.assertEqual(len(store.read(after)["bars"]["TEST"]),400)
            self.assertEqual(prod.load(root/"status.json")["status"],"Current through 2025-01-31")
            data=after/"data"
            screen=prod.load(data/"screener_idx.json")
            self.assertEqual(screen["metadata"]["scope"],"personal")
            self.assertEqual(screen["metadata"]["as_of"],sessions[-1])
            self.assertEqual(prod.load(data/"coverage.json")["as_of"],sessions[-1])
            chart=prod.load(data/"charts/TEST.json")
            for tf in prod.FRAMES:
                self.assertEqual(chart[tf]["candles"][-1]["close"],104)
            self.assertTrue((data/"screener_multi_tf.json").exists())
            download.assert_not_called()

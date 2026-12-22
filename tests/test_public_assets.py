import unittest
from backend.gozi.public_assets import market_files
from backend.gozi.production import BASIS


class PublicAssets(unittest.TestCase):
    def test_allowlist(self):
        day="2025-01-03"
        rows={"IHSG":{"last_date":day},"XXXX":{"last_date":day}}
        meta=dict(source="Yahoo Finance",basis=BASIS,as_of=day)
        screen={"metadata":meta,"1d":{"all_data":rows}}
        coverage=dict(as_of=day,universe=1,eligible=["XXXX"])
        files=market_files(screen,coverage)
        self.assertEqual(len(files),5)
        self.assertNotIn("data/market_news.json",files)
        for key,val in [("scope","personal"),("scope","demo"),("source","Synthetic"),("basis","unknown"),("as_of","old")]:
            with self.assertRaises(ValueError):
                market_files(dict(screen, metadata={**meta,key:val}),coverage)
        rows["../x"]=rows.pop("XXXX")
        with self.assertRaises(ValueError):
            market_files(screen,dict(coverage,eligible=["../x"]))


class PublicGate(unittest.TestCase):
    def test_closed_by_default_and_holiday(self):
        from datetime import datetime
        from backend.gozi import daily, public_gate
        now=datetime(2025,1,31,18,tzinfo=daily.WIB)
        self.assertEqual(public_gate.authorize({},now)[0],"")
        env=dict(GOZI_IDX_GRANT="yahoo-idx-automate-store-git-public-noncommercial-v1",
                 IDX_CALENDAR_THROUGH="2025-02-10", IDX_SESSIONS="2025-01-30 2025-02-03")
        scope,message=public_gate.authorize(env,now)
        self.assertEqual(scope,"idx")
        self.assertIn("2025-01-30",message)
        for key,value in [("IDX_CALENDAR_THROUGH","2025-01-01"),("IDX_SESSIONS",""),("IDX_SESSIONS","2025-01-25")]:
            with self.assertRaises(ValueError):
                public_gate.authorize({**env,key:value},now)

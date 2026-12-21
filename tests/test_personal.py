import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

import pandas as pd

from backend.gozi import daily, personal, production


class Personal(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.csv = self.root / "export.csv"
        self.days = list(pd.bdate_range(end="2025-01-30", periods=400).strftime("%Y-%m-%d"))

    def run_import(self, days, source="test", price=105):
        self.csv.write_text("symbol,time,open,high,low,close,volume\n" + "".join(
            f"{symbol},{day},100,110,90,{price},200\n"
            for symbol in ("BBCA", "IHSG") for day in days))
        return personal.ingest(self.csv, self.root / "store", source, days[-1],
                               datetime(2025, 1, 31, 17, tzinfo=daily.WIB))

    @patch("backend.gozi.providers.yahoo.download", side_effect=AssertionError)
    def test_local_updates(self, download):
        data = self.run_import(self.days)
        previous = data.resolve()
        self.run_import(["2025-01-31"])
        current = data.resolve()
        self.assertNotEqual(current, previous)
        self.assertTrue(previous.exists())
        self.run_import(["2025-01-31"])
        self.assertEqual(current, data.resolve())
        self.assertEqual(production.load(data / "screener_idx.json")["metadata"]["as_of"], "2025-01-31")
        self.assertEqual(len(production.load(data.parent / "history.json")["bars"]["BBCA"]), 401)
        for days, source, price in [(["2025-01-31"], "other", 105),
                                    (["2025-01-31"], "test", 104),
                                    (["2025-01-31"]*2, "test", 105),
                                    (["2025-01-31"], "test", 200)]:
            with self.assertRaises((ValueError, daily.DailyUnavailable)):
                self.run_import(days, source, price)
            self.assertEqual(data.resolve(), current)
        download.assert_not_called()

    def test_git_guard(self):
        (self.root / ".git").touch()
        with self.assertRaisesRegex(ValueError, "outside Git"):
            self.run_import(self.days)

    def test_loopback_boundary(self):
        from http.client import HTTPConnection
        from threading import Thread
        from backend.gozi.local import server

        self.run_import(self.days)
        with server(self.root / "store", 0) as http:
            worker = Thread(target=http.serve_forever)
            worker.start()
            try:
                for path, headers, status in [
                    ("/", {}, 200), ("/data/charts/BBCA.json", {}, 200),
                    ("/pipeline", {}, 404), ("/news/0", {}, 404), ("/headlines.sqlite3", {}, 404),
                    ("/pipeline", {"X-Gozi-Health":"1"}, 200), ("/news/0", {"X-Gozi-Health":"1","Sec-Fetch-Site":"cross-site"},403),
                    ("/.git/config", {}, 404), ("/data/../history.json", {}, 404),
                    ("/data/charts/TLKM.json", {}, 404), ("/data/market_news.json", {}, 404),
                    ("/", {"Host": "example.org"}, 403), ("/", {"Sec-Fetch-Site": "cross-site"}, 403)
                ]:
                    conn = HTTPConnection(*http.server_address, timeout=3)
                    conn.request("GET", path, headers=headers)
                    response = conn.getresponse()
                    self.assertEqual(response.status, status)
                    response.read()
                    conn.close()
            finally:
                http.shutdown()
                worker.join()

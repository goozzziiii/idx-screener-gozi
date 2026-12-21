import json
import sqlite3
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from backend.gozi import news, eod


class Feed(unittest.TestCase):
    def test_history_shorter_than_review(self):
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.execute("create table bars(symbol,frame,time)")
        db.execute("insert into bars values('TEST','1d','2025-01-01')")
        self.assertEqual(eod.plan(db,'TEST',['2025-01-02'],5),('2025-01-01',{'2025-01-02'}))

    def test_cache(self):
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            now=datetime(2026,1,2,tzinfo=timezone.utc)
            calls=[]
            def fetch(url, tag):
                calls.append(url)
                if "kontan" in url:
                    raise TimeoutError()
                if tag:
                    return None,tag
                return b"""<rss><channel><item><title>Test</title>
                <link>https://example.org/item?utm_source=x</link>
                <pubDate>Thu, 01 Jan 2026 08:00:00 +0700</pubDate></item>
                <item><title>Bad</title><link>javascript:alert(1)</link></item>
                </channel></rss>""","tag"
            news.refresh(root,now,fetch)
            self.assertFalse(calls)
            (root/"news-config.json").write_text(json.dumps({"authorized":dict.fromkeys(news.SOURCES,True)}))
            news.refresh(root,now,fetch)
            news.refresh(root,now,fetch)
            self.assertEqual(len(calls),4)
            state=news.read(root,0)
            self.assertEqual(state["count"],1)
            self.assertEqual(sum(bool(s["error"]) for s in state["sources"]),1)
            self.assertEqual(state["articles"][0]["published_at"],"2026-01-01T01:00:00+00:00")
            self.assertEqual(state["articles"][0]["url"],"https://example.org/item")
            self.assertFalse(news.read(root,1)["articles"])
            news.refresh(root,now+timedelta(hours=1),fetch)
            news.refresh(root,now+timedelta(hours=2),lambda *_:(b"invalid",None))
            self.assertEqual(news.read(root)["count"],1)
            self.assertTrue(all(s["error"] for s in news.read(root)["sources"]))
            news.refresh(root,now+timedelta(days=91),fetch)
            self.assertEqual(news.read(root)["count"],0)

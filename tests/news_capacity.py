"""Offline RSS ingestion benchmark. Run from the repository with PYTHONPATH=."""
from datetime import datetime, timezone, timedelta
from email.utils import format_datetime
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

from backend.gozi import news


def feed(now):
    def fetch(url, tag):
        stamp = format_datetime(now)
        items = "".join(
            f"<item><title>Fixture {i}</title><link>https://example.org/{now.date()}/{i}</link>"
            f"<pubDate>{stamp}</pubDate></item>" for i in range(1000))
        return f"<rss><channel>{items}</channel></rss>".encode(), None
    return fetch


if __name__ == "__main__":
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "news-config.json").write_text(json.dumps({"authorized": {"Kontan Investasi": True}}))
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        begin = perf_counter()
        for i in range(90):
            now = start + timedelta(days=i)
            news.refresh(root, now, feed(now))
        assert news.read(root)["count"] == 90000
        assert len(news.read(root, 89750)["articles"]) == 250
        print("90k synthetic", round(perf_counter()-begin, 2), "s", (root/news.NAME).stat().st_size, "bytes")
        for delta in (timedelta(hours=1), timedelta(days=1)):
            now += delta
            news.refresh(root, now, feed(now))
            assert news.read(root)["count"] == 90000
        print("Repeat and rolling retention passed")

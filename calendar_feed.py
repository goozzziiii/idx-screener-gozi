import json
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from email.utils import parsedate_to_datetime
from urllib.request import Request, urlopen

from backend.gozi.bls import update as update_observations
from backend.gozi.economy import download_schedule, update_calendar

OUTPUT_DIR = "data"
os.makedirs(OUTPUT_DIR, exist_ok=True)



# Sumber RSS Berita Pasar Modal & Ekonomi Indonesia (Gratis & Publik)
NEWS_RSS_FEEDS = [
    {"source": "CNBC Indonesia Market", "url": "https://www.cnbcindonesia.com/market/rss"},
    {"source": "Kontan Investasi", "url": "https://investasi.kontan.co.id/rss"},
    {"source": "Bisnis Market", "url": "https://market.bisnis.com/rss"},
    {"source": "IDX Channel", "url": "https://www.idxchannel.com/rss"},
]

# Kata-kata 4 huruf umum Bahasa Indonesia/Inggris yang BUKAN kode saham
TICKER_STOPWORDS = {
    "YANG", "DARI", "PADA", "UNTUK", "DENGAN", "AKAN", "BISA", "JUGA", "ATAU",
    "KATA", "SAAT", "HARI", "TAHUN", "BULAN", "NAIK", "TURUN", "IHSG", "RUPIAH",
    "BANK", "DANA", "SAHAM", "PASAR", "HARGA", "LABA", "RUGI", "ASET", "UTANG",
    "BARU", "LAMA", "BESAR", "KECIL", "TINGGI", "RENDAH", "KUAT", "LEMAH",
    "ASAL", "MASIH", "SUDAH", "BELUM", "TIDAK", "BUKAN", "SAMA", "LAIN",
    "KINI", "NANTI", "TAPI", "AGAR", "DEMI", "OLEH", "SEjak", "SEJAK", "DALAM",
    "LUAR", "ATAS", "BAWAH", "DEKAT", "JAUH", "CEPAT", "LAMBAT", "BAGUS", "BURUK",
    "BEI", "OJK", "BI", "FED", "FOMC", "USD", "IDR", "CPO", "COAL", "GOLD", "NEWS",
    "LIVE", "INFO", "DATA", "WEEK", "YEAR", "HIGH", "LOW", "OPEN", "BULL", "BEAR",
    "RUPS", "IPO", "DIVIDEN", "RIGHT", "ISSUE", "BUYBACK", "OBLIGASI", "SUKUK",
}


def _load_known_tickers():
    """Memuat daftar kode emiten 4 huruf aktif dari data/screener_idx.json jika tersedia."""
    screener_path = os.path.join(OUTPUT_DIR, "screener_idx.json")
    if os.path.exists(screener_path):
        try:
            with open(screener_path, "r", encoding="utf-8") as f:
                obj = json.load(f)
            tkrs = set(obj.get("1d", {}).get("all_data", {}).keys())
            tkrs.discard("IHSG")
            if tkrs:
                return tkrs
        except Exception:
            pass
    return set()


def _clean_html(text):
    if not text:
        return ""
    no_tags = re.sub(r"<[^>]+>", " ", str(text))
    return re.sub(r"\s+", " ", no_tags).strip()


def _extract_mentioned_tickers(title, summary, known_tickers):
    """Mendeteksi kode saham 4 huruf yang disebut dalam berita."""
    combined = f"{title} {summary}"
    # Cari pola dalam kurung seperti (BBCA) atau huruf kapital 4 karakter
    paren_hits = re.findall(r"\(([A-Z]{4})\)", combined)
    word_hits = re.findall(r"\b([A-Z]{4})\b", combined)

    detected = []
    for cand in paren_hits + word_hits:
        if cand in TICKER_STOPWORDS:
            continue
        if known_tickers:
            if cand in known_tickers and cand not in detected:
                detected.append(cand)
        else:
            if cand in paren_hits and cand not in detected:
                detected.append(cand)
    return detected


def _classify_sentiment(title):
    t = title.lower()
    bull_kw = ["melonjak", "melesat", "rekor", "cuan", "laba naik", "dividen", "akuisisi", "ekspansi", "menghijau", "rebound", "bullish", "borong"]
    bear_kw = ["anjlok", "ambruk", "rugi", "tertekan", "merosot", "koreksi", "suspen", "pkpu", "gagal bayar", "memerah", "bearish", "jual bersih"]
    if any(k in t for k in bull_kw):
        return "BULLISH"
    if any(k in t for k in bear_kw):
        return "BEARISH"
    return "NEUTRAL"


def build_market_news_feed(known_tickers):
    """Mengambil berita pasar modal Indonesia (TOP / CN) & menautkannya ke kode saham IDX."""
    articles = []
    seen_urls = set()
    seen_titles = set()

    for feed in NEWS_RSS_FEEDS:
        try:
            req = Request(
                feed["url"],
                headers={"User-Agent": "Mozilla/5.0 (compatible; GoziTerminal/1.0)"},
            )
            with urlopen(req, timeout=12) as resp:
                xml_bytes = resp.read()

            root = ET.fromstring(xml_bytes)
            items = root.findall(".//item")[:25]

            for it in items:
                title = _clean_html(it.findtext("title"))
                link = (it.findtext("link") or "").strip()
                pub_raw = (it.findtext("pubDate") or "").strip()
                desc = _clean_html(it.findtext("description"))[:220]

                if not title or title.lower() in seen_titles or link in seen_urls or not link.startswith("https://"):
                    continue
                seen_titles.add(title.lower())
                seen_urls.add(link)

                ts_sort = 0.0
                pub_fmt = pub_raw
                try:
                    dt = parsedate_to_datetime(pub_raw)
                    ts_sort = dt.timestamp()
                    pub_fmt = dt.isoformat()
                except Exception:
                    pass

                tickers = _extract_mentioned_tickers(title, desc, known_tickers)
                sentiment = _classify_sentiment(title)

                articles.append({
                    "title": title,
                    "summary": None,
                    "source": feed["source"],
                    "url": link,
                    "published_at": pub_fmt,
                    "ts": ts_sort,
                    "tickers": tickers,
                    "sentiment": sentiment,
                })
        except Exception as e:
            print(f"[NEWS WARN] Gagal ambil RSS {feed['source']}: {e}")

    if not articles:
        return
    articles.sort(key=lambda x: x.get("ts", 0.0), reverse=True)
    for a in articles:
        a.pop("ts", None)

    by_ticker = {}
    for idx, art in enumerate(articles[:100]):
        for tkr in art["tickers"]:
            by_ticker.setdefault(tkr, []).append(idx)

    news_payload = {
        "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S WIB"),
        "total": len(articles[:100]),
        "articles": articles[:100],
        "by_ticker": by_ticker,
    }

    news_path = os.path.join(OUTPUT_DIR, "market_news.json")
    with open(news_path, "w", encoding="utf-8") as f:
        json.dump(news_payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Sukses menyimpan {news_path} ({len(news_payload['articles'])} berita, {len(by_ticker)} emiten tertaut).")


def run_calendar_feed():
    update_calendar(Path(OUTPUT_DIR) / "economic_calendar.json", datetime.now(timezone.utc), download_schedule)
    update_observations(Path(OUTPUT_DIR) / "economic_observations.json")


if __name__ == "__main__":
    run_calendar_feed()

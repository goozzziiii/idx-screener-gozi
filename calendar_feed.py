import json
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime
from email.utils import parsedate_to_datetime
from urllib.request import Request, urlopen

OUTPUT_DIR = "data"
os.makedirs(OUTPUT_DIR, exist_ok=True)

CALENDAR_JSON_URL = ""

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


def _default_calendar_payload():
    """Data kalender ekonomi & riwayat historis (actual/forecast/previous) untuk grafik."""
    events = [
        {
            "id": "us-cpi-yoy",
            "date": "2026-12-10",
            "time_wib": "20:30 WIB",
            "currency": "USD",
            "impact": "HIGH",
            "event": "US CPI YoY",
            "actual": None,
            "forecast": "2.6%",
            "previous": "2.7%",
            "history": [
                {"period": "2026-06", "actual": 3.0, "forecast": 3.1, "previous": 3.3},
                {"period": "2026-07", "actual": 2.9, "forecast": 3.0, "previous": 3.0},
                {"period": "2026-08", "actual": 2.8, "forecast": 2.8, "previous": 2.9},
                {"period": "2026-09", "actual": 2.7, "forecast": 2.7, "previous": 2.8},
                {"period": "2026-10", "actual": 2.7, "forecast": 2.6, "previous": 2.7},
            ],
        },
        {
            "id": "us-nfp",
            "date": "2026-12-04",
            "time_wib": "20:30 WIB",
            "currency": "USD",
            "impact": "HIGH",
            "event": "US Non-Farm Payrolls",
            "actual": "185K",
            "forecast": "175K",
            "previous": "182K",
            "history": [
                {"period": "2026-06", "actual": 190, "forecast": 180, "previous": 216},
                {"period": "2026-07", "actual": 164, "forecast": 175, "previous": 190},
                {"period": "2026-08", "actual": 152, "forecast": 165, "previous": 164},
                {"period": "2026-09", "actual": 198, "forecast": 170, "previous": 152},
                {"period": "2026-10", "actual": 182, "forecast": 175, "previous": 198},
                {"period": "2026-11", "actual": 185, "forecast": 175, "previous": 182},
            ],
        },
        {
            "id": "us-fomc-rate",
            "date": "2026-12-16",
            "time_wib": "02:00 WIB",
            "currency": "USD",
            "impact": "HIGH",
            "event": "Fed Interest Rate Decision",
            "actual": None,
            "forecast": "4.25%",
            "previous": "4.50%",
            "history": [
                {"period": "2026-05", "actual": 5.25, "forecast": 5.25, "previous": 5.25},
                {"period": "2026-06", "actual": 5.00, "forecast": 5.00, "previous": 5.25},
                {"period": "2026-07", "actual": 5.00, "forecast": 5.00, "previous": 5.00},
                {"period": "2026-09", "actual": 4.75, "forecast": 4.75, "previous": 5.00},
                {"period": "2026-11", "actual": 4.50, "forecast": 4.50, "previous": 4.75},
            ],
        },
        {
            "id": "bi-rate",
            "date": "2026-12-17",
            "time_wib": "14:20 WIB",
            "currency": "IDR",
            "impact": "HIGH",
            "event": "BI 7-Day Reverse Repo Rate",
            "actual": None,
            "forecast": "5.75%",
            "previous": "5.75%",
            "history": [
                {"period": "2026-06", "actual": 6.00, "forecast": 6.00, "previous": 6.25},
                {"period": "2026-07", "actual": 6.00, "forecast": 6.00, "previous": 6.00},
                {"period": "2026-08", "actual": 5.75, "forecast": 6.00, "previous": 6.00},
                {"period": "2026-09", "actual": 5.75, "forecast": 5.75, "previous": 5.75},
                {"period": "2026-10", "actual": 5.75, "forecast": 5.75, "previous": 5.75},
            ],
        },
        {
            "id": "id-cpi-yoy",
            "date": "2026-12-01",
            "time_wib": "11:00 WIB",
            "currency": "IDR",
            "impact": "MEDIUM",
            "event": "Indonesia Inflation YoY",
            "actual": "2.22%",
            "forecast": "2.20%",
            "previous": "2.15%",
            "history": [
                {"period": "2026-06", "actual": 2.51, "forecast": 2.65, "previous": 2.84},
                {"period": "2026-07", "actual": 2.13, "forecast": 2.30, "previous": 2.51},
                {"period": "2026-08", "actual": 2.12, "forecast": 2.18, "previous": 2.13},
                {"period": "2026-09", "actual": 1.98, "forecast": 2.05, "previous": 2.12},
                {"period": "2026-10", "actual": 2.15, "forecast": 2.10, "previous": 1.98},
                {"period": "2026-11", "actual": 2.22, "forecast": 2.20, "previous": 2.15},
            ],
        },
    ]

    return {
        "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S WIB"),
        "source": "fallback_structured",
        "events": events,
    }


def _fetch_remote_calendar(url):
    """Mengambil feed kalender JSON eksternal jika URL dikonfigurasi."""
    req = Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; GoziTerminal/1.0)",
            "Accept": "application/json",
        },
    )
    with urlopen(req, timeout=15) as resp:
        raw_text = resp.read().decode("utf-8")
        parsed = json.loads(raw_text)

    if isinstance(parsed, dict) and isinstance(parsed.get("events"), list):
        return {
            "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S WIB"),
            "source": url,
            "events": parsed["events"],
        }
    raise ValueError("Format JSON remote harus berupa object dengan list 'events'.")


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

                if not title or title.lower() in seen_titles:
                    continue
                seen_titles.add(title.lower())

                ts_sort = 0.0
                pub_fmt = pub_raw
                try:
                    dt = parsedate_to_datetime(pub_raw)
                    ts_sort = dt.timestamp()
                    pub_fmt = dt.strftime("%Y-%m-%d %H:%M")
                except Exception:
                    pass

                tickers = _extract_mentioned_tickers(title, desc, known_tickers)
                sentiment = _classify_sentiment(title)

                articles.append({
                    "title": title,
                    "summary": desc,
                    "source": feed["source"],
                    "url": link,
                    "published_at": pub_fmt,
                    "ts": ts_sort,
                    "tickers": tickers,
                    "sentiment": sentiment,
                })
        except Exception as e:
            print(f"[NEWS WARN] Gagal ambil RSS {feed['source']}: {e}")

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
    if CALENDAR_JSON_URL.strip():
        try:
            payload = _fetch_remote_calendar(CALENDAR_JSON_URL.strip())
            print(f"[CALENDAR OK] Berhasil memuat feed dari {CALENDAR_JSON_URL} ({len(payload['events'])} event).")
        except Exception as e:
            print(f"[CALENDAR WARN] Gagal ambil remote feed ({e}). Memakai fallback data.")
            payload = _default_calendar_payload()
    else:
        print("[CALENDAR INFO] Memakai data kalender ekonomi terstruktur.")
        payload = _default_calendar_payload()

    out_path = os.path.join(OUTPUT_DIR, "economic_calendar.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    print(f"Sukses menyimpan {out_path} ({len(payload['events'])} event).")

    known_tickers = _load_known_tickers()
    build_market_news_feed(known_tickers)


if __name__ == "__main__":
    run_calendar_feed()

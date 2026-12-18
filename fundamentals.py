import json
import os
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone

import pandas as pd
import yfinance as yf

OUTPUT_DIR = "data"
CACHE_PATH = os.path.join(OUTPUT_DIR, "fundamentals_cache.json")
SCREENER_PATH = os.path.join(OUTPUT_DIR, "screener_idx.json")
os.makedirs(OUTPUT_DIR, exist_ok=True)

CACHE_TTL_DAYS = 7


def _load_cache():
    if os.path.exists(CACHE_PATH):
        try:
            with open(CACHE_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return {}
    return {}


def _save_cache(cache_obj):
    from backend.gozi.production import write
    from pathlib import Path
    write(Path(CACHE_PATH), cache_obj)


def _is_fresh(entry):
    if not entry or "updated_at" not in entry:
        return False
    try:
        dt = datetime.fromisoformat(entry["updated_at"])
        return timedelta(0) <= datetime.now(dt.tzinfo) - dt < timedelta(days=CACHE_TTL_DAYS)
    except Exception:
        return False


def _load_syariah_set():
    """Membaca kolom Syariah dari file Excel/CSV referensi di repo jika tersedia."""
    syariah_tickers = set()
    files = sorted(
        [
            f
            for f in os.listdir(".")
            if f.endswith((".xlsx", ".xls", ".csv"))
        ]
    )
    if not files:
        return syariah_tickers

    target_file = files[0]
    try:
        df = (
            pd.read_excel(target_file)
            if target_file.endswith((".xlsx", ".xls"))
            else pd.read_csv(target_file)
        )
        ticker_col = None
        syariah_col = None
        for col in df.columns:
            c_up = str(col).strip().upper()
            if c_up in ["KODE", "CODE", "TICKER", "EMITEN", "SAHAM"]:
                ticker_col = col
            if "SYARIAH" in c_up or "ISSI" in c_up or "JII" in c_up:
                syariah_col = col

        if ticker_col and syariah_col:
            for _, row in df[[ticker_col, syariah_col]].dropna().iterrows():
                tkr = str(row[ticker_col]).strip().upper().replace(".JK", "")
                flag = str(row[syariah_col]).strip().upper()
                if len(tkr) == 4 and flag in ["YA", "YES", "TRUE", "1", "SYARIAH", "ISSI", "JII", "V", "✓"]:
                    syariah_tickers.add(tkr)
    except Exception as e:
        print(f"[SYARIAH LOADER WARN]: {e}")

    return syariah_tickers


def _safe_round(val, digits=2):
    if val is None:
        return None
    try:
        f = float(val)
        if pd.isna(f) or f in (float("inf"), float("-inf")):
            return None
        return round(f, digits)
    except Exception:
        return None


def _fetch_single_fundamental(ticker):
    """Mengambil profil perusahaan (DES) dan rasio keuangan (FA) untuk 1 emiten."""
    if ticker == "IHSG":
        return ticker, {
            "ticker": "IHSG",
            "name": "IDX Composite Index (^JKSE)",
            "sector": "Composite Index",
            "industry": "Benchmark",
            "market_cap_t": None,
            "per": None,
            "pbv": None,
            "roe_pct": None,
            "roa_pct": None,
            "der": None,
            "div_yield_pct": None,
            "eps": None,
            "revenue_growth_pct": None,
            "profit_margin_pct": None,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }

    try:
        tk = yf.Ticker(f"{ticker}.JK")
        info = tk.info or {}
        if not info.get("symbol") or info["symbol"] != ticker+".JK" or not info.get("marketCap"):
            return ticker, None

        mcap_raw = info.get("marketCap")
        mcap_t = _safe_round(mcap_raw / 1_000_000_000_000, 2) if mcap_raw else None

        roe_raw = info.get("returnOnEquity")
        roa_raw = info.get("returnOnAssets")
        rg_raw = info.get("revenueGrowth")
        pm_raw = info.get("profitMargins")

        # The provider's dividendYield unit has varied across versions.
        # Do not infer percent vs. fraction from the magnitude.
        dy_pct = None

        der_raw = info.get("debtToEquity")
        der_val = _safe_round(der_raw / 100.0, 2) if der_raw is not None else None

        data = {
            "ticker": ticker,
            "source": "Yahoo Finance",
            "currency": info.get("currency"),
            "publication_date": None,
            "reporting_period": None,
            "fiscal_year": None,
            "period_type": "snapshot",
            "shares_outstanding": info.get("sharesOutstanding"),
            "eps_basis": "trailing",
            "per_basis": "trailing" if info.get("trailingPE") is not None else "forward",
            "name": info.get("longName") or info.get("shortName") or ticker,
            "sector": info.get("sector") or "IDX Equity",
            "industry": info.get("industry") or "-",
            "market_cap_t": mcap_t,
            "per": _safe_round(info.get("trailingPE") if info.get("trailingPE") is not None else info.get("forwardPE"), 2),
            "pbv": _safe_round(info.get("priceToBook"), 2),
            "roe_pct": _safe_round(roe_raw * 100, 2) if roe_raw is not None else None,
            "roa_pct": _safe_round(roa_raw * 100, 2) if roa_raw is not None else None,
            "der": der_val,
            "div_yield_pct": dy_pct,
            "eps": _safe_round(info.get("trailingEps"), 2),
            "revenue_growth_pct": _safe_round(rg_raw * 100, 2) if rg_raw is not None else None,
            "profit_margin_pct": _safe_round(pm_raw * 100, 2) if pm_raw is not None else None,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        return ticker, data
    except Exception:
        return ticker, None


def run_fundamentals():
    if os.getenv("GOZI_YAHOO_SCOPE") != "all":
        print("Retaining existing company profile snapshot")
        return
    if not os.path.exists(SCREENER_PATH):
        print(f"PERINGATAN: {SCREENER_PATH} belum ditemukan. Jalankan screener.py terlebih dahulu.")
        return

    with open(SCREENER_PATH, "r", encoding="utf-8") as f:
        screener_obj = json.load(f)

    all_tickers = sorted(list(screener_obj.get("1d", {}).get("all_data", {}).keys()))
    if not all_tickers:
        print("Tidak ada daftar ticker di screener_idx.json.")
        return

    cache = _load_cache()
    syariah_set = _load_syariah_set()

    to_fetch = [t for t in all_tickers if not _is_fresh(cache.get(t))]
    print(f"Total emiten: {len(all_tickers)} | Cache aktif: {len(all_tickers) - len(to_fetch)} | Perlu update FA/DES: {len(to_fetch)}")

    if to_fetch:
        updated_cnt = 0
        with ThreadPoolExecutor(max_workers=10) as executor:
            futures = {executor.submit(_fetch_single_fundamental, t): t for t in to_fetch}
            for idx, fut in enumerate(as_completed(futures), 1):
                tkr, res = fut.result()
                if res:
                    cache[tkr] = res
                    updated_cnt += 1
                if idx % 100 == 0 or idx == len(to_fetch):
                    print(f"Progress FA/DES: {idx}/{len(to_fetch)} selesai (sukses={updated_cnt})...")
                    _save_cache(cache)

        _save_cache(cache)

    # Suntikkan data fundamental & flag syariah ke screener_idx.json (1d, 1w, 1m)
    for tf in ["1d", "1w", "1m"]:
        tf_data = screener_obj.get(tf, {}).get("all_data", {})
        for tkr, item in tf_data.items():
            fa = cache.get(tkr, {})
            if not fa:
                continue
            if syariah_set:
                item["is_syariah"] = bool(tkr in syariah_set)
            elif "is_syariah" not in item:
                item["is_syariah"] = False

            item["company_name"] = fa.get("name", tkr)
            if fa.get("sector") and item.get("sector") in (None, "", "IDX Equity"):
                item["sector"] = fa["sector"]
            item["industry"] = fa.get("industry", "-")
            item["market_cap_t"] = fa.get("market_cap_t")
            item["per"] = fa.get("per")
            item["pbv"] = fa.get("pbv")
            item["roe_pct"] = fa.get("roe_pct")
            item["roa_pct"] = fa.get("roa_pct")
            item["der"] = fa.get("der")
            item["div_yield_pct"] = fa.get("div_yield_pct")
            item["eps"] = fa.get("eps")
            item["revenue_growth_pct"] = fa.get("revenue_growth_pct")
            item["profit_margin_pct"] = fa.get("profit_margin_pct")

    with open(SCREENER_PATH, "w", encoding="utf-8") as f:
        json.dump(screener_obj, f, separators=(",", ":"))

    print(f"Selesai! Data FA/DES & Syariah berhasil disuntikkan ke {SCREENER_PATH}.")


if __name__ == "__main__":
    run_fundamentals()

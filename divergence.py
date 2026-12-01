import numpy as np
import pandas as pd


def _find_pivots(df, indicator_series, lookback=36, left=2, right=2, dec=2):
    """
    Mencari swing pivot lows dan pivot highs lokal pada window lookback terakhir,
    lengkap dengan tanggal, harga High/Low, dan nilai indikator pada bar pivot tersebut.
    """
    if len(df) < lookback + 5 or len(indicator_series.dropna()) < lookback:
        return [], [], 0

    sub_df = df.tail(lookback).copy()
    sub_ind = indicator_series.tail(lookback).copy()
    dates = [idx.strftime("%Y-%m-%d") for idx in sub_df.index]

    sub_df = sub_df.reset_index(drop=True)
    sub_ind = sub_ind.reset_index(drop=True)
    n = len(sub_df)

    pivot_lows = []
    pivot_highs = []

    for i in range(left, n - right):
        if pd.isna(sub_ind.iloc[i]):
            continue

        l_val = float(sub_df.loc[i, "Low"])
        is_low = all(
            l_val <= float(sub_df.loc[i - k, "Low"]) for k in range(1, left + 1)
        ) and all(
            l_val <= float(sub_df.loc[i + k, "Low"]) for k in range(1, right + 1)
        )
        if is_low:
            pivot_lows.append({
                "idx": i,
                "time": dates[i],
                "price": round(l_val, 2),
                "ind": round(float(sub_ind.iloc[i]), dec),
            })

        h_val = float(sub_df.loc[i, "High"])
        is_high = all(
            h_val >= float(sub_df.loc[i - k, "High"]) for k in range(1, left + 1)
        ) and all(
            h_val >= float(sub_df.loc[i + k, "High"]) for k in range(1, right + 1)
        )
        if is_high:
            pivot_highs.append({
                "idx": i,
                "time": dates[i],
                "price": round(h_val, 2),
                "ind": round(float(sub_ind.iloc[i]), dec),
            })

    return pivot_lows, pivot_highs, n


def detect_single_divergence(
    df,
    indicator_series,
    indicator_name="RSI",
    lookback=36,
    max_age_bars=6,
    min_bar_gap=4,
    dec=2,
):
    """
    Mendeteksi divergensi terbaru untuk satu indikator dan mengembalikan:
      (label_str, visual_payload_dict_or_None)

    visual_payload_dict berisi koordinat garis (p1 -> p2) untuk digambar
    di Chart Harga Utama sekaligus di Sub-Pane Indikatornya.
    """
    pivot_lows, pivot_highs, n = _find_pivots(
        df, indicator_series, lookback=lookback, left=2, right=2, dec=dec
    )
    if n == 0:
        return "", None

    bull_setup = None
    bear_setup = None

    # 1. Cek Bullish Divergence pada 2 Pivot Low terakhir
    if len(pivot_lows) >= 2:
        p1 = pivot_lows[-2]
        p2 = pivot_lows[-1]
        age = (n - 1) - p2["idx"]
        gap = p2["idx"] - p1["idx"]

        if age <= max_age_bars and gap >= min_bar_gap:
            div_type = ""
            if p2["price"] < p1["price"] and p2["ind"] > p1["ind"]:
                div_type = "BULL REG"
            elif p2["price"] > p1["price"] and p2["ind"] < p1["ind"]:
                div_type = "BULL HIDDEN"

            if div_type:
                bull_setup = {
                    "indicator": indicator_name,
                    "type": div_type,
                    "label": f"{indicator_name} {div_type}",
                    "is_bull": True,
                    "pivot_kind": "LOW",
                    "age_bars": age,
                    "p1": {"time": p1["time"], "price": p1["price"], "ind": p1["ind"]},
                    "p2": {"time": p2["time"], "price": p2["price"], "ind": p2["ind"]},
                }

    # 2. Cek Bearish Divergence pada 2 Pivot High terakhir
    if len(pivot_highs) >= 2:
        p1 = pivot_highs[-2]
        p2 = pivot_highs[-1]
        age = (n - 1) - p2["idx"]
        gap = p2["idx"] - p1["idx"]

        if age <= max_age_bars and gap >= min_bar_gap:
            div_type = ""
            if p2["price"] > p1["price"] and p2["ind"] < p1["ind"]:
                div_type = "BEAR REG"
            elif p2["price"] < p1["price"] and p2["ind"] > p1["ind"]:
                div_type = "BEAR HIDDEN"

            if div_type:
                bear_setup = {
                    "indicator": indicator_name,
                    "type": div_type,
                    "label": f"{indicator_name} {div_type}",
                    "is_bull": False,
                    "pivot_kind": "HIGH",
                    "age_bars": age,
                    "p1": {"time": p1["time"], "price": p1["price"], "ind": p1["ind"]},
                    "p2": {"time": p2["time"], "price": p2["price"], "ind": p2["ind"]},
                }

    # Jika keduanya muncul dalam window, pilih yang paling baru (age_bars terkecil)
    chosen = None
    if bull_setup and bear_setup:
        chosen = bull_setup if bull_setup["age_bars"] <= bear_setup["age_bars"] else bear_setup
    else:
        chosen = bull_setup or bear_setup

    if not chosen:
        return "", None

    return chosen["type"], chosen


def compute_all_divergences(df, rsi_series, stoch_k_series, macd_hist_series, obv_series=None):
    """
    Menghitung seluruh paket divergensi untuk screener & visual chart overlay:
      - Visual overlay (p1 & p2): RSI, StochRSI (%K), dan MACD (Histogram)
      - Screener summary string: div_rsi, div_stoch, div_macd, div_obv
    """
    div_rsi_str, div_rsi_vis = detect_single_divergence(
        df, rsi_series, indicator_name="RSI", lookback=36, dec=2
    )
    div_stoch_str, div_stoch_vis = detect_single_divergence(
        df, stoch_k_series, indicator_name="STOCH", lookback=36, dec=2
    )
    div_macd_str, div_macd_vis = detect_single_divergence(
        df, macd_hist_series, indicator_name="MACD", lookback=36, dec=4
    )

    div_obv_str = ""
    if obv_series is not None:
        div_obv_str, _ = detect_single_divergence(
            df, obv_series, indicator_name="OBV", lookback=36, dec=0
        )

    summary_div = {
        "div_rsi": div_rsi_str,
        "div_stoch": div_stoch_str,
        "div_macd": div_macd_str,
        "div_obv": div_obv_str,
    }

    visual_div = {
        "rsi": div_rsi_vis,
        "stoch": div_stoch_vis,
        "macd": div_macd_vis,
    }

    return summary_div, visual_div

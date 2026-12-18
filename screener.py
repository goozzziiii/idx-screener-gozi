import json
import os
import time
from datetime import datetime

import numpy as np
import pandas as pd
from backend.gozi.providers import yahoo as yf

from indicators import compute_all_indicators

OUTPUT_DIR = "data"
CHARTS_DIR = os.path.join(OUTPUT_DIR, "charts")
os.makedirs(CHARTS_DIR, exist_ok=True)


# ==============================================================================
# 1. LOADER DAFTAR EMITEN IDX
# ==============================================================================
def get_all_idx_tickers():
    """Mencari otomatis file Excel/CSV IDX di folder dan mengambil semua kode 4 huruf."""
    files = sorted([f for f in os.listdir(".") if f.endswith((".xlsx", ".xls", ".csv"))])
    if not files:
        print("PERINGATAN: Tidak ada file .xlsx atau .csv ditemukan! Pakai daftar fallback.")
        return ["BBCA.JK", "BBRI.JK", "BMRI.JK", "BBNI.JK", "TLKM.JK"]

    target_file = files[0]
    print(f"Membaca daftar emiten dari file: {target_file}...")

    try:
        df_list = (
            pd.read_excel(target_file)
            if target_file.endswith((".xlsx", ".xls"))
            else pd.read_csv(target_file)
        )
        tickers = []
        for col in df_list.columns:
            for val in df_list[col].dropna():
                clean = str(val).strip().upper()
                if (
                    len(clean) == 4
                    and clean.isalpha()
                    and clean not in ["KODE", "CODE", "NAMA", "NAME"]
                ):
                    tickers.append(f"{clean}.JK")
            if len(set(tickers)) > 500:
                break

        unique_tickers = sorted(list(set(tickers)))
        print(f"Sukses! Ditemukan {len(unique_tickers)} emiten aktif BEI.")
        return unique_tickers
    except Exception as e:
        print(f"Detail error saat membaca {target_file}: {e}")
        return ["BBCA.JK", "BBRI.JK", "BMRI.JK", "BBNI.JK", "TLKM.JK"]


# ==============================================================================
# 2. DATA EXTRACTION & SANITIZATION HELPERS
# ==============================================================================
def _extract_close_series(df_or_panel, ticker=None):
    """Mengambil seri harga Close yang bersih (1D Series, index tz-naive, tanpa NaN)."""
    if df_or_panel is None or df_or_panel.empty:
        return pd.Series(dtype="float64")

    if isinstance(df_or_panel.columns, pd.MultiIndex):
        if ticker is not None:
            lvl0 = df_or_panel.columns.get_level_values(0)
            lvl1 = df_or_panel.columns.get_level_values(1)
            if ticker in lvl0:
                sub = df_or_panel[ticker]
            elif ticker in lvl1:
                sub = df_or_panel.xs(ticker, axis=1, level=1)
            else:
                return pd.Series(dtype="float64")
        else:
            sub = df_or_panel

        if isinstance(sub.columns, pd.MultiIndex):
            if "Close" in sub.columns.get_level_values(0):
                close_col = sub["Close"]
            elif "Close" in sub.columns.get_level_values(1):
                close_col = sub.xs("Close", axis=1, level=1)
            else:
                return pd.Series(dtype="float64")
        else:
            if "Close" not in sub.columns:
                return pd.Series(dtype="float64")
            close_col = sub["Close"]
    else:
        if "Close" not in df_or_panel.columns:
            return pd.Series(dtype="float64")
        close_col = df_or_panel["Close"]

    if isinstance(close_col, pd.DataFrame):
        close_col = close_col.iloc[:, 0]

    s = pd.to_numeric(close_col, errors="coerce").dropna()
    if len(s) > 0:
        s.index = pd.to_datetime(s.index).tz_localize(None)
        s = s.sort_index()
        s = s[~s.index.duplicated(keep="last")]
    return s


def _extract_ohlcv_df(data_panel, ticker):
    """Mengambil DataFrame OHLCV bersih untuk satu ticker dari hasil yf.download."""
    if data_panel is None or data_panel.empty:
        return pd.DataFrame()

    if isinstance(data_panel.columns, pd.MultiIndex):
        lvl0 = data_panel.columns.get_level_values(0)
        lvl1 = data_panel.columns.get_level_values(1)
        if ticker in lvl0:
            sub = data_panel[ticker].copy()
        elif ticker in lvl1:
            sub = data_panel.xs(ticker, axis=1, level=1).copy()
        else:
            return pd.DataFrame()
    else:
        sub = data_panel.copy()

    required = ["Open", "High", "Low", "Close", "Volume"]
    if not all(col in sub.columns for col in required):
        return pd.DataFrame()

    df = sub[required].copy()
    for col in required:
        col_data = df[col]
        if isinstance(col_data, pd.DataFrame):
            col_data = col_data.iloc[:, 0]
        df[col] = pd.to_numeric(col_data, errors="coerce")

    df = df.dropna(subset=["Open", "High", "Low", "Close"])
    df["Volume"] = df["Volume"].fillna(0)
    if len(df) > 0:
        df.index = pd.to_datetime(df.index).tz_localize(None)
        df = df.sort_index()
        df = df[~df.index.duplicated(keep="last")]
    return df


# ==============================================================================
# 3. BLOOMBERG INSTITUTIONAL ANALYTICS (RV, CORR, YTD VWAP, FLOW Z-SCORE)
# ==============================================================================
def get_benchmark_and_macro_returns():
    """Mengunduh IHSG 5Y + Makro 1Y untuk Beta, Alpha, Korelasi Lintas Aset, dan Chart IHSG."""
    macro_map = {
        "USDIDR": "USDIDR=X",
        "DXY": "DX-Y.NYB",
        "GOLD": "GC=F",
        "OIL": "CL=F",
        "BTC": "BTC-USD",
    }
    symbols = ["^JKSE"] + list(macro_map.values())
    df_ihsg_5y = pd.DataFrame()
    ihsg_ret = None
    ihsg_chg = 0.0
    ihsg_close = 0.0
    macro_rets = {}

    try:
        raw = yf.download(
            symbols,
            period="5y",
            interval="1d",
            group_by="ticker",
            threads=True,
            progress=False,
            auto_adjust=False,
        )
        df_ihsg_5y = _extract_ohlcv_df(raw, "^JKSE")
        if len(df_ihsg_5y) >= 2:
            close_s = df_ihsg_5y["Close"]
            ihsg_ret = close_s.pct_change().dropna()
            c_now = float(close_s.iloc[-1])
            c_prev = float(close_s.iloc[-2])
            ihsg_chg = round(((c_now - c_prev) / c_prev) * 100, 2) if c_prev != 0 else 0.0
            ihsg_close = round(c_now, 2)
            print(f"Data IHSG (^JKSE) 5Y berhasil dimuat ({len(df_ihsg_5y)} bar, last={ihsg_close} | {ihsg_chg:+}%).")

        for label, sym in macro_map.items():
            s = _extract_close_series(raw, sym)
            if len(s) >= 30:
                macro_rets[label] = s.pct_change().dropna()
    except Exception as e:
        print(f"Gagal memuat data benchmark & makro: {e}")

    return df_ihsg_5y, ihsg_ret, ihsg_chg, ihsg_close, macro_rets


def compute_institutional_metrics(df_daily, ihsg_ret, macro_rets):
    """
    Menghitung metrik institusional bergaya Bloomberg (RV, PORT, CORR, FLOW):
    - Beta 1Y, Alpha 3M & 1Y (annualized vs IHSG), Sharpe Ratio 1Y, Max Drawdown 1Y
    - 52-Week High/Low & % jarak dari 52W High
    - YTD Anchored VWAP & jarak harga ke YTD VWAP (%)
    - Institutional Volume Z-Score (20D) & Chaikin Money Flow (CMF 20D)
    - Korelasi 90 hari terhadap USD/IDR, GOLD, OIL, DXY, BTC
    """
    metrics = {
        "beta": None,
        "alpha_3m": None,
        "alpha_1y": None,
        "sharpe_1y": None,
        "max_dd_1y": None,
        "high_52w": None,
        "low_52w": None,
        "pct_from_52w_high": None,
        "ytd_vwap": None,
        "pct_vs_ytd_vwap": None,
        "vol_zscore": 0.0,
        "cmf_20": 0.0,
        "corr_usdidr": None,
        "corr_gold": None,
        "corr_oil": None,
        "corr_dxy": None,
        "corr_btc": None,
    }

    if df_daily is None or len(df_daily) < 30:
        return metrics

    try:
        df_1y = df_daily.tail(252).copy()
        closes = df_1y["Close"]
        highs = df_1y["High"]
        lows = df_1y["Low"]
        vols = df_1y["Volume"]
        curr_close = float(closes.iloc[-1])

        # 1. 52-Week High / Low
        h52 = float(highs.max())
        l52 = float(lows.min())
        metrics["high_52w"] = round(h52, 2)
        metrics["low_52w"] = round(l52, 2)
        if h52 > 0:
            metrics["pct_from_52w_high"] = round(((curr_close - h52) / h52) * 100, 2)

        # 2. YTD Anchored VWAP (Cost basis institusi tahun berjalan)
        curr_year = df_daily.index[-1].year
        df_ytd = df_daily[df_daily.index.year == curr_year]
        if len(df_ytd) >= 1 and df_ytd["Volume"].sum() > 0:
            tp_ytd = (df_ytd["High"] + df_ytd["Low"] + df_ytd["Close"]) / 3.0
            ytd_vwap = float((tp_ytd * df_ytd["Volume"]).sum() / df_ytd["Volume"].sum())
            metrics["ytd_vwap"] = round(ytd_vwap, 2)
            if ytd_vwap > 0:
                metrics["pct_vs_ytd_vwap"] = round(((curr_close - ytd_vwap) / ytd_vwap) * 100, 2)

        # 3. Institutional Volume Z-Score (20D) & Chaikin Money Flow (CMF 20D)
        if len(df_1y) >= 21:
            v_win = vols.iloc[-21:-1]
            v_mean = float(v_win.mean())
            v_std = float(v_win.std())
            if v_std > 0:
                metrics["vol_zscore"] = round((float(vols.iloc[-1]) - v_mean) / v_std, 2)

            df_20 = df_1y.tail(20)
            hl_range = (df_20["High"] - df_20["Low"]).replace(0, np.nan)
            mf_mult = ((df_20["Close"] - df_20["Low"]) - (df_20["High"] - df_20["Close"])) / hl_range
            mf_vol = (mf_mult.fillna(0.0) * df_20["Volume"]).sum()
            tot_vol20 = df_20["Volume"].sum()
            if tot_vol20 > 0:
                metrics["cmf_20"] = round(float(mf_vol / tot_vol20), 3)

        # 4. Risk-Adjusted Metrics: Sharpe Ratio 1Y & Max Drawdown 1Y
        stock_ret = closes.pct_change().dropna()
        if len(stock_ret) >= 40:
            ann_ret = float(stock_ret.mean() * 252)
            ann_vol = float(stock_ret.std() * np.sqrt(252))
            if ann_vol > 0:
                # Asumsi risk-free rate BI ~ 6.0% per tahun
                metrics["sharpe_1y"] = round((ann_ret - 0.06) / ann_vol, 2)

            cum_max = closes.cummax()
            dd = (closes - cum_max) / cum_max
            metrics["max_dd_1y"] = round(float(dd.min()) * 100, 2)

        # 5. Beta & Alpha vs IHSG (1Y & 3M)
        if ihsg_ret is not None and len(stock_ret) >= 40:
            aligned = pd.concat([stock_ret, ihsg_ret], axis=1, join="inner").dropna()
            if len(aligned) >= 40:
                cov = np.cov(aligned.iloc[:, 0], aligned.iloc[:, 1])[0][1]
                var = np.var(aligned.iloc[:, 1])
                if var > 0:
                    beta = float(cov / var)
                    metrics["beta"] = round(beta, 2)

                    # Jensen's Alpha 1Y (%)
                    s_tot_1y = float((1 + aligned.iloc[:, 0]).prod() - 1) * 100
                    m_tot_1y = float((1 + aligned.iloc[:, 1]).prod() - 1) * 100
                    metrics["alpha_1y"] = round(s_tot_1y - (6.0 + beta * (m_tot_1y - 6.0)), 2)

                    # Excess Alpha 3M (63 trading days)
                    if len(aligned) >= 63:
                        sub_3m = aligned.tail(63)
                        s_3m = float((1 + sub_3m.iloc[:, 0]).prod() - 1) * 100
                        m_3m = float((1 + sub_3m.iloc[:, 1]).prod() - 1) * 100
                        metrics["alpha_3m"] = round(s_3m - (beta * m_3m), 2)

        # 6. Cross-Asset Correlation (90 trading days)
        if macro_rets and len(stock_ret) >= 45:
            s_90 = stock_ret.tail(90)
            corr_key_map = {
                "USDIDR": "corr_usdidr",
                "GOLD": "corr_gold",
                "OIL": "corr_oil",
                "DXY": "corr_dxy",
                "BTC": "corr_btc",
            }
            for m_label, out_key in corr_key_map.items():
                m_ret = macro_rets.get(m_label)
                if m_ret is not None:
                    pair = pd.concat([s_90, m_ret], axis=1, join="inner").dropna()
                    if len(pair) >= 30:
                        c_val = pair.iloc[:, 0].corr(pair.iloc[:, 1])
                        if pd.notna(c_val):
                            metrics[out_key] = round(float(c_val), 2)

    except Exception:
        pass

    return metrics


# ==============================================================================
# 4. TIMEFRAME PROCESSOR (OHLCV + INDICATORS + SUMMARY)
# ==============================================================================
def process_timeframe(df_raw, clean_ticker, tf_name, last_daily_date, min_bars=12, inst_metrics=None, ihsg_chg=0.0):
    """Memproses data OHLCV, metrik likuiditas, indikator teknikal, dan metrik institusional."""
    df = df_raw.dropna(subset=["Open", "High", "Low", "Close"]).copy()
    if len(df) < min_bars or len(df) < 2:
        return None, None

    inst_metrics = inst_metrics or {}
    df["VOL_MA20"] = df["Volume"].rolling(window=20).mean()

    candles, volumes = [], []
    for index, row in df.iterrows():
        date_str = index.strftime("%Y-%m-%d")
        open_p = round(float(row["Open"]), 2)
        high_p = round(float(row["High"]), 2)
        low_p = round(float(row["Low"]), 2)
        close_p = round(float(row["Close"]), 2)
        vol_p = int(row["Volume"]) if pd.notna(row["Volume"]) else 0

        candles.append({
            "time": date_str,
            "open": open_p,
            "high": high_p,
            "low": low_p,
            "close": close_p,
        })
        volumes.append({
            "time": date_str,
            "value": vol_p,
            "isUp": close_p >= open_p,
        })

    ind_summary, ind_overlays = compute_all_indicators(
        df, tf_name=tf_name, last_daily_date=last_daily_date
    )

    chart_data = {
        "tf": tf_name,
        "candles": candles,
        "volume": volumes,
        **ind_overlays,
    }

    today = df.iloc[-1]
    yesterday = df.iloc[-2]
    last_date = df.index[-1].strftime("%Y-%m-%d")

    close_price = round(float(today["Close"]), 2)
    prev_close = round(float(yesterday["Close"]), 2)
    change_pct = (
        round(((close_price - prev_close) / prev_close) * 100, 2)
        if prev_close != 0
        else 0.0
    )

    val_series = df["Close"] * df["Volume"]
    tx_val_miliar = round(float(val_series.iloc[-1]) / 1_000_000_000, 2)
    avg_tx_miliar = round(float(val_series.tail(20).mean()) / 1_000_000_000, 2)

    vol_now = float(today["Volume"]) if pd.notna(today["Volume"]) else 0.0
    vol_ma20 = float(today["VOL_MA20"]) if pd.notna(today["VOL_MA20"]) else 0.0
    vol_ratio = round(vol_now / vol_ma20, 2) if vol_ma20 > 0 else 1.0

    rel_ihsg = round(change_pct - ihsg_chg, 2)
    outperforming_ihsg = bool(change_pct > ihsg_chg)

    summary = {
        "ticker": clean_ticker,
        "last_date": last_date,
        "close": close_price,
        "prev_close": prev_close,
        "change_pct": change_pct,
        "rel_ihsg": rel_ihsg,
        "outperforming_ihsg": outperforming_ihsg,
        "tx_miliar": tx_val_miliar,
        "avg_tx_miliar": avg_tx_miliar,
        "vol_ratio": vol_ratio,
        **inst_metrics,
        **ind_summary,
        "outperform_ihsg": outperforming_ihsg,
        "tx_value_m": tx_val_miliar,
        "crt": ind_summary.get("crt_sig", ""),
        "crt_50_reclaim": bool(ind_summary.get("mid50_reclaim")),
        "rsi_div": ind_summary.get("div_rsi", ""),
        "macd_div": ind_summary.get("div_macd", ""),
        "stoch_div": ind_summary.get("div_stoch", ""),
        "obv_div": ind_summary.get("div_obv", ""),
        "acc_div": bool(ind_summary.get("acc_divergence")),
        "breakout_rvol": bool(ind_summary.get("breakout_high_rvol")),
        "pattern_name": ind_summary.get("chart_pattern", ""),
        "perfect_ma": bool(ind_summary.get("perfect_alignment")),
        "pb_ma20": bool(ind_summary.get("pullback_ma20_ema21")),
        "os_uptrend": bool(ind_summary.get("oversold_uptrend")),
    }

    return chart_data, summary


# ==============================================================================
# 5. RELATIVE ROTATION GRAPH (RRG) & MULTI-TF SCREENER BUILDER
# ==============================================================================
def _compute_rrg_from_baskets(raw_panel, ihsg_weekly, baskets_dict):
    """Menghitung JdK RS-Ratio & RS-Momentum mingguan untuk kamus basket saham terhadap IHSG."""
    rrg_list = []
    for group_name, tickers in baskets_dict.items():
        try:
            closes = []
            valid_members = []
            for t in tickers:
                s = _extract_close_series(raw_panel, t)
                if len(s) > 60 and float(s.iloc[0]) != 0:
                    closes.append(s / float(s.iloc[0]) * 1000.0)
                    valid_members.append(t.replace(".JK", ""))

            if not closes:
                continue

            daily_idx = pd.concat(closes, axis=1).mean(axis=1).dropna()
            if len(daily_idx) < 2:
                continue

            weekly_idx = daily_idx.resample("W-FRI").last().dropna()
            df_rel = pd.concat([weekly_idx, ihsg_weekly], axis=1, join="inner").dropna()
            df_rel.columns = ["grp", "ihsg"]
            if len(df_rel) < 20:
                continue

            rs = (df_rel["grp"] / df_rel["ihsg"]) * 100
            rs_mean = rs.rolling(window=14).mean()
            rs_std = rs.rolling(window=14).std().replace(0, np.nan)
            rs_ratio = 100 + ((rs - rs_mean) / rs_std)

            rs_mom_raw = rs_ratio.pct_change(periods=1) * 100
            mom_mean = rs_mom_raw.rolling(window=10).mean()
            mom_std = rs_mom_raw.rolling(window=10).std().replace(0, np.nan)
            rs_momentum = 100 + ((rs_mom_raw - mom_mean) / mom_std)

            valid = (
                pd.DataFrame({"rs_ratio": rs_ratio, "rs_momentum": rs_momentum})
                .dropna()
                .tail(20)
            )
            if valid.empty:
                continue

            latest = valid.iloc[-1]
            r_val = round(float(latest["rs_ratio"]), 2)
            m_val = round(float(latest["rs_momentum"]), 2)

            if r_val >= 100 and m_val >= 100:
                quadrant = "LEADING"
            elif r_val >= 100 and m_val < 100:
                quadrant = "WEAKENING"
            elif r_val < 100 and m_val < 100:
                quadrant = "LAGGING"
            else:
                quadrant = "IMPROVING"

            d_chg = (
                round(
                    ((float(daily_idx.iloc[-1]) - float(daily_idx.iloc[-2]))
                     / float(daily_idx.iloc[-2]))
                    * 100,
                    2,
                )
                if float(daily_idx.iloc[-2]) != 0
                else 0.0
            )

            tail_points = [
                {
                    "date": idx.strftime("%Y-%m-%d"),
                    "x": round(float(row["rs_ratio"]), 2),
                    "y": round(float(row["rs_momentum"]), 2),
                }
                for idx, row in valid.iterrows()
            ]

            rrg_list.append({
                "sector": group_name,
                "symbol": f"{len(valid_members)} Proxy Stocks",
                "members": valid_members,
                "close": round(float(daily_idx.iloc[-1]), 2),
                "change_pct": d_chg,
                "rs_ratio": r_val,
                "rs_momentum": m_val,
                "quadrant": quadrant,
                "tail": tail_points,
            })
        except Exception as e:
            print(f"[RRG ERR] {group_name}: {e}")
            continue
    return rrg_list


def build_multi_tf_screener(results):
    """Mengonversi results['1d'/'1w'/'1m']['all_data'] ke format data/screener_multi_tf.json."""
    tf_map = {"1d": "1D", "1w": "1W", "1m": "1M"}
    multi_tf_out = {}

    for src_tf, dst_tf in tf_map.items():
        all_data = results.get(src_tf, {}).get("all_data", {})
        buckets = {
            "crt_bull": [],
            "crt_bear": [],
            "div_bull": [],
            "div_bear": [],
            "smc_fvg": [],
            "smc_ob": [],
            "smc_choch": [],
            "smc_bos": [],
            "patterns": [],
            "volume": [],
            "negative_beta": [],
            "inst_flow": [],
        }

        for ticker, item in all_data.items():
            if ticker == "IHSG":
                continue

            base_row = {
                "ticker": ticker,
                "price": item.get("close", 0),
                "change_pct": item.get("change_pct", 0.0),
                "tx_value_m": item.get("tx_miliar", 0.0),
                "vol_ratio": item.get("vol_ratio", 1.0),
                "tf": dst_tf,
            }

            # 1. CRT
            if item.get("crt_bull"):
                buckets["crt_bull"].append({
                    **base_row,
                    "status": item.get("crt_status", "CONFIRMED"),
                    "mid50_reclaim": bool(item.get("mid50_reclaim")),
                    "signals": [s for s in [item.get("crt_sig"), "Reclaim 50%" if item.get("mid50_reclaim") else ""] if s],
                })
            if item.get("crt_bear"):
                buckets["crt_bear"].append({
                    **base_row,
                    "status": item.get("crt_status", "CONFIRMED"),
                    "mid50_reclaim": bool(item.get("mid50_reclaim")),
                    "signals": [s for s in [item.get("crt_sig"), "Reclaim 50%" if item.get("mid50_reclaim") else ""] if s],
                })

            # 2. DIVERGENCE
            bull_divs, bear_divs = [], []
            for ind_label, key in [("RSI", "div_rsi"), ("STOCH", "div_stoch"), ("MACD", "div_macd"), ("OBV", "div_obv")]:
                val = item.get(key, "")
                if "BULL" in val:
                    bull_divs.append(f"{ind_label} {val}")
                elif "BEAR" in val:
                    bear_divs.append(f"{ind_label} {val}")

            if bull_divs:
                buckets["div_bull"].append({**base_row, "signals": bull_divs})
            if bear_divs:
                buckets["div_bear"].append({**base_row, "signals": bear_divs})

            # 3. SMC / ICT
            fvg_sigs = [s for s in [item.get("fvg"), item.get("ifvg")] if s]
            if fvg_sigs:
                buckets["smc_fvg"].append({**base_row, "signals": fvg_sigs})

            if item.get("ob_tap"):
                buckets["smc_ob"].append({**base_row, "signals": [item["ob_tap"]]})

            choch_sigs = [s for s in [item.get("mss_choch"), item.get("cisd")] if s]
            if choch_sigs:
                buckets["smc_choch"].append({**base_row, "signals": choch_sigs})

            if item.get("sweep"):
                buckets["smc_bos"].append({**base_row, "signals": [item["sweep"]]})

            # 4. VOL & FLOW
            vol_sigs = []
            if item.get("dip_absorption"):
                vol_sigs.append("Dip Absorption")
            if item.get("acc_divergence"):
                vol_sigs.append("Acc Divergence")
            if item.get("low_vol_pullback"):
                vol_sigs.append("Low Vol Pullback")
            if item.get("breakout_high_rvol"):
                vol_sigs.append("Breakout High RVOL")
            if vol_sigs:
                buckets["volume"].append({
                    **base_row,
                    "flow_score": item.get("flow_score", 0),
                    "signals": vol_sigs,
                })

            # 5. PATTERNS & MA
            pat_sigs = []
            if item.get("chart_pattern"):
                pat_sigs.append(item["chart_pattern"])
            if item.get("perfect_alignment"):
                pat_sigs.append("Perfect MA Alignment")
            if item.get("golden_cross"):
                pat_sigs.append("Golden Cross MA20/50")
            if item.get("pullback_ma20_ema21"):
                pat_sigs.append("Pullback MA20/EMA21")
            if item.get("oversold_uptrend"):
                pat_sigs.append("Oversold Uptrend")
            if item.get("stoch_os_cross"):
                pat_sigs.append("Stoch OS Cross")
            if pat_sigs:
                buckets["patterns"].append({**base_row, "signals": pat_sigs})

            # 6. LOW / NEGATIVE BETA
            beta_val = item.get("beta")
            if beta_val is not None and beta_val <= 0.5:
                label_beta = f"Negative Beta ({beta_val})" if beta_val < 0 else f"Low Beta ({beta_val})"
                buckets["negative_beta"].append({
                    **base_row,
                    "beta": beta_val,
                    "signals": [label_beta],
                })

            # 7. BLOOMBERG INSTITUTIONAL FLOW & ALPHA BUCKET
            inst_sigs = []
            vz = item.get("vol_zscore", 0.0)
            cmf = item.get("cmf_20", 0.0)
            a3m = item.get("alpha_3m")
            vs_vwap = item.get("pct_vs_ytd_vwap")
            if vz >= 2.0:
                inst_sigs.append(f"Vol Spike {vz}σ")
            if cmf >= 0.18:
                inst_sigs.append(f"Strong CMF ({cmf})")
            if a3m is not None and a3m >= 15.0:
                inst_sigs.append(f"Alpha 3M +{a3m}%")
            if vs_vwap is not None and 0 <= vs_vwap <= 3.0 and item.get("change_pct", 0) > 0:
                inst_sigs.append("YTD VWAP Reclaim")
            if inst_sigs:
                buckets["inst_flow"].append({
                    **base_row,
                    "vol_zscore": vz,
                    "cmf_20": cmf,
                    "alpha_3m": a3m,
                    "signals": inst_sigs,
                })

        multi_tf_out[dst_tf] = buckets

    out_path = os.path.join(OUTPUT_DIR, "screener_multi_tf.json")
    with open(out_path, "w") as f:
        json.dump(multi_tf_out, f)
    print(f"Sukses menyimpan {out_path} (1D/1W/1M).")


# ==============================================================================
# 6. MAIN SCREENER PIPELINE
# ==============================================================================
def run_screener():
    all_tickers = get_all_idx_tickers()
    df_ihsg_5y, ihsg_ret, ihsg_chg, ihsg_close, macro_rets = get_benchmark_and_macro_returns()

    results = {
        "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S WIB"),
        "ihsg_change_pct": ihsg_chg,
        "breadth": {
            "up": 0,
            "down": 0,
            "flat": 0,
            "above_ma20_pct": 0,
            "above_ma50_pct": 0,
            "bear_crt_count": 0,
        },
        "1d": {"all_data": {}},
        "1w": {"all_data": {}},
        "1m": {"all_data": {}},
    }

    batch_size = 100
    total_batches = (len(all_tickers) + batch_size - 1) // batch_size

    for i in range(0, len(all_tickers), batch_size):
        batch = all_tickers[i : i + batch_size]
        current_batch_num = (i // batch_size) + 1
        print(
            f"\n[Batch {current_batch_num}/{total_batches}] Mengunduh {len(batch)} saham "
            f"(5y untuk 1D, 1W, 1M)..."
        )

        try:
            data = yf.download(
                batch,
                period="5y",
                interval="1d",
                group_by="ticker",
                threads=True,
                progress=False,
                auto_adjust=False,
            )
        except Exception as e:
            print(f"Gagal mengunduh batch {current_batch_num}: {e}")
            continue

        for ticker in batch:
            try:
                df_daily = _extract_ohlcv_df(data, ticker)
                if len(df_daily) < 40:
                    continue

                clean_ticker = ticker.replace(".JK", "")
                last_daily_date = df_daily.index[-1]
                inst_metrics = compute_institutional_metrics(df_daily, ihsg_ret, macro_rets)

                # 1. Daily (1D - 320 bar terakhir)
                chart_1d, sum_1d = process_timeframe(
                    df_daily.tail(320),
                    clean_ticker,
                    "1d",
                    last_daily_date,
                    min_bars=30,
                    inst_metrics=inst_metrics,
                    ihsg_chg=ihsg_chg,
                )

                # 2. Weekly (1W - tutup Jumat)
                df_weekly = (
                    df_daily.resample("W-FRI")
                    .agg({
                        "Open": "first",
                        "High": "max",
                        "Low": "min",
                        "Close": "last",
                        "Volume": "sum",
                    })
                    .dropna(subset=["Open", "High", "Low", "Close"])
                )
                chart_1w, sum_1w = process_timeframe(
                    df_weekly,
                    clean_ticker,
                    "1w",
                    last_daily_date,
                    min_bars=20,
                    inst_metrics=inst_metrics,
                    ihsg_chg=ihsg_chg,
                )

                # 3. Monthly (1M - tutup akhir bulan)
                df_monthly = (
                    df_daily.resample("ME")
                    .agg({
                        "Open": "first",
                        "High": "max",
                        "Low": "min",
                        "Close": "last",
                        "Volume": "sum",
                    })
                    .dropna(subset=["Open", "High", "Low", "Close"])
                )
                chart_1m, sum_1m = process_timeframe(
                    df_monthly,
                    clean_ticker,
                    "1m",
                    last_daily_date,
                    min_bars=12,
                    inst_metrics=inst_metrics,
                    ihsg_chg=ihsg_chg,
                )

                if not chart_1d or not sum_1d:
                    continue

                with open(os.path.join(CHARTS_DIR, f"{clean_ticker}.json"), "w") as cf:
                    json.dump(
                        {"ticker": clean_ticker, "1d": chart_1d, "1w": chart_1w, "1m": chart_1m},
                        cf,
                    )

                if sum_1d:
                    results["1d"]["all_data"][clean_ticker] = sum_1d
                if sum_1w:
                    results["1w"]["all_data"][clean_ticker] = sum_1w
                if sum_1m:
                    results["1m"]["all_data"][clean_ticker] = sum_1m

            except Exception as e:
                print(f"[TICKER ERR] {ticker}: {e}")
                continue

        time.sleep(2)

    # ==========================================================================
    # PROSES CHART & INDIKATOR IHSG (^JKSE)
    # ==========================================================================
    print("\nMemproses chart & indikator IHSG (^JKSE)...")
    try:
        if len(df_ihsg_5y) >= 40:
            last_ihsg_date = df_ihsg_5y.index[-1]
            ihsg_inst = compute_institutional_metrics(df_ihsg_5y, ihsg_ret, macro_rets)
            ihsg_inst["beta"] = 1.0

            chart_i_1d, sum_i_1d = process_timeframe(
                df_ihsg_5y.tail(320),
                "IHSG",
                "1d",
                last_ihsg_date,
                min_bars=30,
                inst_metrics=ihsg_inst,
                ihsg_chg=ihsg_chg,
            )

            df_ihsg_weekly = (
                df_ihsg_5y.resample("W-FRI")
                .agg({"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"})
                .dropna(subset=["Open", "High", "Low", "Close"])
            )
            chart_i_1w, sum_i_1w = process_timeframe(
                df_ihsg_weekly,
                "IHSG",
                "1w",
                last_ihsg_date,
                min_bars=20,
                inst_metrics=ihsg_inst,
                ihsg_chg=ihsg_chg,
            )

            df_ihsg_monthly = (
                df_ihsg_5y.resample("ME")
                .agg({"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"})
                .dropna(subset=["Open", "High", "Low", "Close"])
            )
            chart_i_1m, sum_i_1m = process_timeframe(
                df_ihsg_monthly,
                "IHSG",
                "1m",
                last_ihsg_date,
                min_bars=12,
                inst_metrics=ihsg_inst,
                ihsg_chg=ihsg_chg,
            )

            if chart_i_1d and sum_i_1d:
                with open(os.path.join(CHARTS_DIR, "IHSG.json"), "w") as cf:
                    json.dump(
                        {"ticker": "IHSG", "1d": chart_i_1d, "1w": chart_i_1w, "1m": chart_i_1m},
                        cf,
                    )

                for tf_key, s_obj in [("1d", sum_i_1d), ("1w", sum_i_1w), ("1m", sum_i_1m)]:
                    if s_obj:
                        s_obj["is_syariah"] = False
                        s_obj["sector"] = "Composite Index"
                        s_obj["theme"] = "Benchmark"
                        s_obj["conglomerate"] = "BEI"
                        results[tf_key]["all_data"]["IHSG"] = s_obj

                print("Sukses menyimpan data/charts/IHSG.json lengkap dengan indikator SMC/CRT/Pattern.")
    except Exception as e:
        print(f"[IHSG CHART ERR]: {e}")

    for tf in ["1d", "1w", "1m"]:
        results[tf]["all_data"] = dict(sorted(results[tf]["all_data"].items()))

    # Hitung breadth HANYA dari emiten saham (exclude IHSG)
    daily_items = [v for k, v in results["1d"]["all_data"].items() if k != "IHSG"]
    total_d = len(daily_items)
    if total_d > 0:
        up_cnt = sum(1 for x in daily_items if x["change_pct"] > 0)
        down_cnt = sum(1 for x in daily_items if x["change_pct"] < 0)
        flat_cnt = total_d - up_cnt - down_cnt
        abv_20 = round((sum(1 for x in daily_items if x.get("above_ma20")) / total_d) * 100, 1)
        abv_50 = round((sum(1 for x in daily_items if x.get("above_ma50")) / total_d) * 100, 1)
        bear_crt_cnt = sum(1 for x in daily_items if x.get("crt_bear"))
        net_adv_dec = up_cnt - down_cnt

        results["breadth"] = {
            "up": up_cnt,
            "down": down_cnt,
            "flat": flat_cnt,
            "net_adv_dec": net_adv_dec,
            "above_ma20_pct": abv_20,
            "above_ma50_pct": abv_50,
            "bear_crt_count": bear_crt_cnt,
        }

        results["1d"]["market_breadth"] = {
            "ihsg_close": ihsg_close,
            "ihsg_chg": ihsg_chg,
            "adv": up_cnt,
            "dec": down_cnt,
            "unch": flat_cnt,
            "net_adv_dec": net_adv_dec,
            "above_ma20_pct": abv_20,
            "above_ma50_pct": abv_50,
            "bear_crt_count": bear_crt_cnt,
        }

    with open(os.path.join(OUTPUT_DIR, "screener_idx.json"), "w") as f:
        json.dump(results, f)

    build_multi_tf_screener(results)

    print(f"\nSELESAI TOTAL! Berhasil memindai {total_d} emiten aktif IDX + IHSG.")
    generate_macro_and_rrg(results["breadth"])


# ==============================================================================
# 7. WORLD EQUITY INDICES (WEI), MACRO & RRG ROTATION ENGINE
# ==============================================================================
def generate_macro_and_rrg(breadth_data):
    """Menghasilkan data WEI Global, Makro (IHSG, DXY, USDIDR, GOLD, OIL, BTC) serta RRG Sektor, Konglo & Tema."""
    print("\nMengunduh data WEI Global, Makro & Basket RRG (Sektor, Konglomerasi, Tema IDX)...")

    macro_tickers = {
        "IHSG": "^JKSE",
        "USDIDR": "USDIDR=X",
        "DXY": "DX-Y.NYB",
        "US10Y": "^TNX",
        "SPX": "^GSPC",
        "NDX": "^IXIC",
        "N225": "^N225",
        "HSI": "^HSI",
        "STI": "^STI",
        "GOLD": "GC=F",
        "SILVER": "SI=F",
        "OIL": "CL=F",
        "BTC": "BTC-USD",
    }

    sector_baskets = {
        "IDXFINANCE": ["BBCA.JK", "BBRI.JK", "BMRI.JK", "BBNI.JK"],
        "IDXENERGY": ["ADRO.JK", "PTBA.JK", "ITMG.JK", "PGAS.JK"],
        "IDXBASIC": ["BRPT.JK", "TPIA.JK", "MDKA.JK", "ANTM.JK"],
        "IDXINDUST": ["ASII.JK", "UNTR.JK", "HEXA.JK"],
        "IDXNONCYC": ["ICBP.JK", "INDF.JK", "UNVR.JK", "MYOR.JK"],
        "IDXCYCLIC": ["MAPI.JK", "ACES.JK", "ERAA.JK"],
        "IDXHEALTH": ["KLBF.JK", "MIKA.JK", "HEAL.JK"],
        "IDXPROPERT": ["BSDE.JK", "PWON.JK", "CTRA.JK", "SMRA.JK"],
        "IDXTECHNO": ["GOTO.JK", "EMTK.JK", "BUKA.JK"],
        "IDXINFRA": ["TLKM.JK", "ISAT.JK", "EXCL.JK", "JSMR.JK"],
        "IDXTRANS": ["BIRD.JK", "ASSA.JK", "SMDR.JK"],
    }

    konglo_baskets = {
        "PRAJOGO (PP)": ["BREN.JK", "TPIA.JK", "BRPT.JK", "CUAN.JK", "PTRO.JK"],
        "SALIM GROUP": ["ICBP.JK", "INDF.JK", "AMMN.JK", "DNET.JK", "IMAS.JK"],
        "BAKRIE GROUP": ["BUMI.JK", "BRMS.JK", "DEWA.JK", "ENRG.JK", "VKTR.JK"],
        "SINAR MAS": ["DSSA.JK", "SMMA.JK", "BSDE.JK", "INKP.JK", "TKIM.JK"],
        "DJARUM GROUP": ["BBCA.JK", "TOWR.JK", "SUPR.JK", "BELI.JK"],
        "ASTRA GROUP": ["ASII.JK", "UNTR.JK", "AALI.JK", "AUTO.JK"],
        "BOY THOHIR": ["ADRO.JK", "ADMR.JK", "ESSA.JK", "MBMA.JK", "MDKA.JK"],
        "LIPPO GROUP": ["SILO.JK", "MLPL.JK", "LPKR.JK", "MPPA.JK"],
        "HAPSORO": ["RAJA.JK", "RATU.JK", "BUVA.JK", "MINA.JK", "SINI.JK"],
        "MNC GROUP": ["BHIT.JK", "BMTR.JK", "MNCN.JK", "KPIG.JK", "BCAP.JK"],
    }

    theme_baskets = {
        "BIG CAPS / BLUE CHIP": ["BBCA.JK", "BBRI.JK", "BMRI.JK", "TLKM.JK", "ASII.JK", "ICBP.JK"],
        "COAL & ENERGY": ["ADRO.JK", "PTBA.JK", "ITMG.JK", "INDY.JK", "PGAS.JK", "BUMI.JK"],
        "GOLD & COPPER": ["AMMN.JK", "MDKA.JK", "ANTM.JK", "BRMS.JK", "PSAB.JK"],
        "NICKEL & EV": ["NCKL.JK", "MBMA.JK", "INCO.JK", "HRUM.JK"],
    }

    all_basket_tickers = sorted(
        list(
            {
                t
                for b_dict in (sector_baskets, konglo_baskets, theme_baskets)
                for basket in b_dict.values()
                for t in basket
            }
        )
    )
    all_symbols = list(dict.fromkeys(list(macro_tickers.values()) + all_basket_tickers))

    try:
        raw = yf.download(
            all_symbols,
            period="1y",
            interval="1d",
            group_by="ticker",
            threads=True,
            progress=False,
            auto_adjust=False,
        )
    except Exception as e:
        print(f"Gagal mengunduh data makro/sektor: {e}")
        return

    macro_out = {}
    for label, sym in macro_tickers.items():
        try:
            close_series = _extract_close_series(raw, sym)
            if len(close_series) < 2:
                print(f"[MACRO WARN] {label} ({sym}) data kurang dari 2 bar.")
                continue

            close_now = round(float(close_series.iloc[-1]), 2)
            close_prev = round(float(close_series.iloc[-2]), 2)
            chg_pct = (
                round(((close_now - close_prev) / close_prev) * 100, 2)
                if close_prev != 0
                else 0.0
            )
            last_dt = close_series.index[-1].strftime("%Y-%m-%d")

            hist_tail = close_series.tail(60)
            history = [
                {"date": idx.strftime("%Y-%m-%d"), "close": round(float(val), 2)}
                for idx, val in hist_tail.items()
            ]
            spark = [item["close"] for item in history[-20:]]

            macro_out[label] = {
                "symbol": sym,
                "last_date": last_dt,
                "close": close_now,
                "prev_close": close_prev,
                "change_pct": chg_pct,
                "sparkline": spark,
                "history": history,
            }
        except Exception as e:
            print(f"[MACRO ERR] {label} ({sym}): {e}")
            continue

    rrg_out = []
    rrg_konglo_out = []
    rrg_theme_out = []

    try:
        ihsg_daily = _extract_close_series(raw, "^JKSE")
        ihsg_weekly = ihsg_daily.resample("W-FRI").last().dropna()

        rrg_out = _compute_rrg_from_baskets(raw, ihsg_weekly, sector_baskets)
        rrg_konglo_out = _compute_rrg_from_baskets(raw, ihsg_weekly, konglo_baskets)
        rrg_theme_out = _compute_rrg_from_baskets(raw, ihsg_weekly, theme_baskets)
    except Exception as e:
        print(f"Error kalkulasi RRG: {e}")

    payload = {
        "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S WIB"),
        "breadth": breadth_data,
        "macro": macro_out,
        "rrg": rrg_out,
        "rrg_konglo": rrg_konglo_out,
        "rrg_theme": rrg_theme_out,
    }

    with open(os.path.join(OUTPUT_DIR, "market_macro.json"), "w") as f:
        json.dump(payload, f)
    print(
        f"Sukses menyimpan data/market_macro.json "
        f"(WEI/Macro={len(macro_out)}, Sektor={len(rrg_out)}, Konglo={len(rrg_konglo_out)}, Tema={len(rrg_theme_out)})."
    )


if __name__ == "__main__":
    run_screener()

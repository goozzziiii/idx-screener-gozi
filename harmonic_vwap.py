import glob
import json
import os
import numpy as np
import pandas as pd


def snap_idx_tick(price: float) -> float:
    if price < 200:
        tick = 1
    elif price < 500:
        tick = 2
    elif price < 2000:
        tick = 5
    elif price < 5000:
        tick = 10
    else:
        tick = 25
    return round(round(price / tick) * tick, 2)


def compute_atr(df: pd.DataFrame, period: int = 14) -> pd.Series:
    high_low = df["High"] - df["Low"]
    high_close = (df["High"] - df["Close"].shift()).abs()
    low_close = (df["Low"] - df["Close"].shift()).abs()
    tr = pd.concat([high_low, high_close, low_close], axis=1).max(axis=1)
    return tr.rolling(window=period, min_periods=1).mean()


# ==========================================
# 1. INSTITUTIONAL ANCHORED VWAP ENGINE
# ==========================================
def compute_institutional_vwap(df: pd.DataFrame) -> dict:
    """
    Menghitung Institutional Anchored VWAP berbasis periode kalender:
    WTD (Weekly), MTD (Monthly), QTD (Quarterly), YTD (Yearly)
    lengkap dengan pita deviasi standar (±1σ, ±2σ, ±3σ) volume-weighted.
    """
    if len(df) < 3:
        return {"WTD": [], "MTD": [], "QTD": [], "YTD": []}

    tp = (df["High"] + df["Low"] + df["Close"]) / 3.0
    vol = df["Volume"].fillna(0).astype(float)
    dates = df.index

    periods = {
        "WTD": dates.to_period("W"),
        "MTD": dates.to_period("M"),
        "QTD": dates.to_period("Q"),
        "YTD": dates.to_period("Y"),
    }

    out = {}
    for key, p_series in periods.items():
        rows = []
        cum_pv = 0.0
        cum_vol = 0.0
        cum_pv2 = 0.0
        prev_period = None

        for i, dt in enumerate(dates):
            cur_p = p_series[i]
            if cur_p != prev_period:
                cum_pv = 0.0
                cum_vol = 0.0
                cum_pv2 = 0.0
                prev_period = cur_p

            price_i = float(tp.iloc[i])
            vol_i = max(float(vol.iloc[i]), 1.0)

            cum_pv += price_i * vol_i
            cum_vol += vol_i
            cum_pv2 += (price_i ** 2) * vol_i

            vwap = cum_pv / cum_vol
            variance = max(0.0, (cum_pv2 / cum_vol) - (vwap ** 2))
            std = float(np.sqrt(variance))

            rows.append({
                "time": dt.strftime("%Y-%m-%d"),
                "vwap": round(vwap, 2),
                "u1": round(vwap + std, 2),
                "l1": round(vwap - std, 2),
                "u2": round(vwap + 2.0 * std, 2),
                "l2": round(vwap - 2.0 * std, 2),
                "u3": round(vwap + 3.0 * std, 2),
                "l3": round(vwap - 3.0 * std, 2),
            })
        out[key] = rows
    return out


# ==========================================
# 2. MASTER FIBONACCI RATIO REGISTRY
# ==========================================
HARMONIC_REGISTRY = [
    {
        "type": "GARTLEY",
        "name": "Gartley",
        "points": 5,
        "ab_xa": (0.618, 0.618),
        "bc_ab": (0.382, 0.886),
        "cd_bc": (1.272, 1.618),
        "ad_xa": (0.786, 0.786),
        "prz_xa": [0.786],
        "prz_bc": [1.272, 1.618],
    },
    {
        "type": "BAT",
        "name": "Bat",
        "points": 5,
        "ab_xa": (0.382, 0.500),
        "bc_ab": (0.382, 0.886),
        "cd_bc": (1.618, 2.618),
        "ad_xa": (0.886, 0.886),
        "prz_xa": [0.886],
        "prz_bc": [1.618, 2.618],
    },
    {
        "type": "ALTERNATE_BAT",
        "name": "Alternate Bat",
        "points": 5,
        "ab_xa": (0.382, 0.382),
        "bc_ab": (0.382, 0.886),
        "cd_bc": (2.000, 3.618),
        "ad_xa": (1.130, 1.130),
        "prz_xa": [1.130],
        "prz_bc": [2.000, 3.618],
    },
    {
        "type": "BUTTERFLY",
        "name": "Butterfly",
        "points": 5,
        "ab_xa": (0.786, 0.786),
        "bc_ab": (0.382, 0.886),
        "cd_bc": (1.618, 2.618),
        "ad_xa": (1.272, 1.618),
        "prz_xa": [1.272, 1.618],
        "prz_bc": [1.618, 2.618],
    },
    {
        "type": "CRAB",
        "name": "Crab",
        "points": 5,
        "ab_xa": (0.382, 0.618),
        "bc_ab": (0.382, 0.886),
        "cd_bc": (2.240, 3.618),
        "ad_xa": (1.618, 1.618),
        "prz_xa": [1.618],
        "prz_bc": [2.240, 3.618],
    },
    {
        "type": "DEEP_CRAB",
        "name": "Deep Crab",
        "points": 5,
        "ab_xa": (0.886, 0.886),
        "bc_ab": (0.382, 0.886),
        "cd_bc": (2.240, 3.618),
        "ad_xa": (1.618, 1.618),
        "prz_xa": [1.618],
        "prz_bc": [2.240, 3.618],
    },
    {
        "type": "CYPHER",
        "name": "Cypher",
        "points": 5,
        "ab_xa": (0.382, 0.618),
        "xc_xa": (1.272, 1.414),
        "bc_ab": (1.272, 2.000),
        "cd_xc": (0.786, 0.786),
        "prz_xc": [0.786],
        "prz_bc": [1.272, 2.000],
    },
    {
        "type": "SHARK",
        "name": "Shark (OXABC)",
        "points": 5,
        "labels": ["O", "X", "A", "B", "C"],
        "ab_xa": (1.130, 1.618),
        "bc_ab": (1.618, 2.240),
        "ad_xa": (0.886, 1.130),
        "prz_xa": [0.886, 1.130],
        "prz_bc": [1.618, 2.240],
    },
    {
        "type": "FIVE_ZERO",
        "name": "5-0 Pattern",
        "points": 5,
        "ab_xa": (1.130, 1.618),
        "bc_ab": (1.618, 2.240),
        "cd_bc": (0.500, 0.500),
        "prz_bc": [0.500],
    },
]


def _extract_non_repainting_pivots(df: pd.DataFrame, atr: pd.Series, left: int = 5, right: int = 5, min_sep: int = 3):
    n = len(df)
    dates = [idx.strftime("%Y-%m-%d") for idx in df.index]
    highs = df["High"].values
    lows = df["Low"].values

    raw = []
    for i in range(left, n - right):
        hv = float(highs[i])
        lv = float(lows[i])
        if all(hv >= float(highs[i - k]) for k in range(1, left + 1)) and all(
            hv > float(highs[i + k]) for k in range(1, right + 1)
        ):
            raw.append({"kind": "H", "idx": i, "time": dates[i], "price": hv, "atr": float(atr.iloc[i])})
        if all(lv <= float(lows[i - k]) for k in range(1, left + 1)) and all(
            lv < float(lows[i + k]) for k in range(1, right + 1)
        ):
            raw.append({"kind": "L", "idx": i, "time": dates[i], "price": lv, "atr": float(atr.iloc[i])})

    pivots = []
    for p in raw:
        if not pivots:
            pivots.append(p)
            continue
        last = pivots[-1]
        if p["kind"] == last["kind"]:
            if p["kind"] == "H" and p["price"] > last["price"]:
                pivots[-1] = p
            elif p["kind"] == "L" and p["price"] < last["price"]:
                pivots[-1] = p
        else:
            if (p["idx"] - last["idx"]) < min_sep:
                continue
            if abs(p["price"] - last["price"]) < 0.5 * max(p["atr"], 1e-6):
                continue
            pivots.append(p)
    return pivots


def _ratio_accuracy(val: float, bounds: tuple, tol: float = 0.03) -> tuple:
    lo, hi = bounds
    if (lo - tol) <= val <= (hi + tol):
        if lo == hi:
            err = abs(val - lo)
        elif lo <= val <= hi:
            err = 0.0
        else:
            err = min(abs(val - lo), abs(val - hi))
        acc = max(0.0, 1.0 - (err / max(tol, 1e-6)))
        return True, acc
    return False, 0.0


def _classify_score(score: int) -> str:
    if score >= 90:
        return "Excellent"
    if score >= 80:
        return "High"
    if score >= 70:
        return "Good"
    if score >= 60:
        return "Moderate"
    return "Reject"


def detect_harmonic_patterns(df: pd.DataFrame, fib_tol: float = 0.03, min_score: int = 60) -> list:
    """
    Harmonic Pattern Recognition & PRZ Confluence Engine sesuai spesifikasi GOZI TERMINAL.
    Non-repainting (pivot right=5), BEI tick snapping, dan ranking multi-pattern.
    """
    if len(df) < 40:
        return []

    sub = df.tail(300)
    atr = compute_atr(sub, 14)
    pivots = _extract_non_repainting_pivots(sub, atr, left=5, right=5, min_sep=3)
    if len(pivots) < 5:
        return []

    last_close = float(sub["Close"].iloc[-1])
    last_open = float(sub["Open"].iloc[-1])
    last_vol = float(sub["Volume"].iloc[-1])
    avg_vol = float(sub["Volume"].tail(20).mean()) if len(sub) >= 20 else max(last_vol, 1.0)
    candidates = []

    for start_i in range(max(0, len(pivots) - 10), len(pivots) - 4):
        X, A, B, C, D = pivots[start_i : start_i + 5]
        if (D["idx"] - X["idx"]) > 300:
            continue

        seq = [X["kind"], A["kind"], B["kind"], C["kind"], D["kind"]]
        is_bull = seq == ["L", "H", "L", "H", "L"]
        is_bear = seq == ["H", "L", "H", "L", "H"]
        if not (is_bull or is_bear):
            continue

        xa = abs(A["price"] - X["price"])
        ab = abs(B["price"] - A["price"])
        bc = abs(C["price"] - B["price"])
        cd = abs(D["price"] - C["price"])
        ad = abs(D["price"] - X["price"])
        xc = abs(C["price"] - X["price"])

        if min(xa, ab, bc, cd, xc) <= 1e-6:
            continue

        ab_xa = ab / xa
        bc_ab = bc / ab
        cd_bc = cd / bc
        ad_xa = ad / xa
        xc_xa = xc / xa
        cd_xc = cd / xc

        sign = 1.0 if is_bull else -1.0  # +1 artinya X low -> A high

        for spec in HARMONIC_REGISTRY:
            checks = []
            if "ab_xa" in spec:
                checks.append(_ratio_accuracy(ab_xa, spec["ab_xa"], fib_tol))
            if "bc_ab" in spec:
                checks.append(_ratio_accuracy(bc_ab, spec["bc_ab"], fib_tol))
            if "cd_bc" in spec:
                checks.append(_ratio_accuracy(cd_bc, spec["cd_bc"], fib_tol))
            if "ad_xa" in spec:
                checks.append(_ratio_accuracy(ad_xa, spec["ad_xa"], fib_tol))
            if "xc_xa" in spec:
                checks.append(_ratio_accuracy(xc_xa, spec["xc_xa"], fib_tol))
            if "cd_xc" in spec:
                checks.append(_ratio_accuracy(cd_xc, spec["cd_xc"], fib_tol))

            if not checks or not all(ok for ok, _ in checks):
                continue

            # Validasi struktural khusus
            if spec["type"] == "CYPHER":
                if is_bull and (C["price"] <= A["price"] or D["price"] <= X["price"]):
                    continue
                if is_bear and (C["price"] >= A["price"] or D["price"] >= X["price"]):
                    continue

            # PRZ Confluence Engine
            projections = []
            for r in spec.get("prz_xa", []):
                projections.append(X["price"] + sign * (1.0 - r) * xa)
            for r in spec.get("prz_xc", []):
                projections.append(X["price"] + sign * (1.0 - r) * xc)
            for r in spec.get("prz_bc", []):
                projections.append(C["price"] - sign * r * bc)

            if not projections:
                projections = [D["price"]]

            prz_raw_low = min(projections)
            prz_raw_high = max(projections)
            prz_low = snap_idx_tick(prz_raw_low)
            prz_high = snap_idx_tick(prz_raw_high)
            if prz_low > prz_high:
                prz_low, prz_high = prz_high, prz_low
            prz_center = snap_idx_tick((prz_low + prz_high) / 2.0)

            d_atr = max(D["atr"], 1e-6)
            prz_spread_atr = (prz_high - prz_low) / d_atr
            confluence_count = sum(1 for p in projections if abs(p - D["price"]) <= 0.5 * d_atr)

            # Scoring (Total 100%)
            ratio_acc = sum(acc for _, acc in checks) / len(checks)
            score_fib = 30.0 * ratio_acc
            score_prz = 25.0 * max(0.2, min(1.0, 1.0 - (prz_spread_atr / 2.5)))
            score_struct = 15.0
            dur1 = max(1, B["idx"] - X["idx"])
            dur2 = max(1, D["idx"] - B["idx"])
            sym_ratio = min(dur1, dur2) / max(dur1, dur2)
            score_sym = 10.0 * sym_ratio
            score_trend = 5.0
            score_vol = 5.0 if last_vol >= avg_vol else 2.5

            is_confirmed = (is_bull and last_close > D["price"] and last_close > last_open) or (
                is_bear and last_close < D["price"] and last_close < last_open
            )
            score_rev = 10.0 if is_confirmed else 4.0

            total_score = int(round(score_fib + score_prz + score_struct + score_sym + score_trend + score_vol + score_rev))
            if total_score < min_score:
                continue

            # Target & Stop Loss (BEI Tick Snapped)
            ad_dist = abs(A["price"] - D["price"])
            tp1 = snap_idx_tick(D["price"] + sign * 0.382 * ad_dist)
            tp2 = snap_idx_tick(D["price"] + sign * 0.618 * ad_dist)
            tp3 = snap_idx_tick(A["price"])
            sl_base = min(X["price"], D["price"]) - 0.5 * d_atr if is_bull else max(X["price"], D["price"]) + 0.5 * d_atr
            stop_loss = snap_idx_tick(sl_base)

            lbls = spec.get("labels", ["X", "A", "B", "C", "D"])
            pts_list = [X, A, B, C, D]
            pivot_seq = [
                {"label": lbls[k], "time": pts_list[k]["time"], "price": snap_idx_tick(pts_list[k]["price"])}
                for k in range(5)
            ]

            candidates.append({
                "id": f"harmonic_{spec['type'].lower()}_{D['idx']}",
                "type": spec["type"],
                "name": f"{'Bullish' if is_bull else 'Bearish'} {spec['name']}",
                "direction": "BULLISH" if is_bull else "BEARISH",
                "state": "CONFIRMED" if is_confirmed else "COMPLETED",
                "score": total_score,
                "grade": _classify_score(total_score),
                "d_idx": D["idx"],
                "pivot_seq": pivot_seq,
                "ratios": {
                    "AB_XA": round(ab_xa, 3),
                    "BC_AB": round(bc_ab, 3),
                    "CD_BC": round(cd_bc, 3),
                    "AD_XA": round(ad_xa, 3),
                },
                "prz": {
                    "low": prz_low,
                    "high": prz_high,
                    "center": prz_center,
                    "confluence_count": max(1, confluence_count),
                },
                "levels": {
                    "entry": snap_idx_tick(last_close) if is_confirmed else prz_center,
                    "stop_loss": stop_loss,
                    "tp1": tp1,
                    "tp2": tp2,
                    "tp3": tp3,
                },
            })

    # Multi-pattern ranking: hindari pola bertumpuk pada titik D yang sama
    best_by_d = {}
    for c in candidates:
        key = c["d_idx"]
        if key not in best_by_d or c["score"] > best_by_d[key]["score"]:
            best_by_d[key] = c

    ranked = sorted(best_by_d.values(), key=lambda x: (x["d_idx"], x["score"]), reverse=True)
    return ranked[:2]


def enrich_all_charts(charts_dir: str = "data/charts"):
    files = glob.glob(os.path.join(charts_dir, "*.json"))
    updated = 0
    for fpath in files:
        try:
            with open(fpath, "r", encoding="utf-8") as f:
                payload = json.load(f)

            changed = False
            for tf in ("1d", "1w", "1m"):
                tf_data = payload.get(tf)
                if not tf_data or not tf_data.get("candles"):
                    continue

                candles = tf_data["candles"]
                vols = {v["time"]: v["value"] for v in tf_data.get("volume", [])}
                df = pd.DataFrame([
                    {
                        "Date": pd.to_datetime(c["time"]),
                        "Open": c["open"],
                        "High": c["high"],
                        "Low": c["low"],
                        "Close": c["close"],
                        "Volume": vols.get(c["time"], 0),
                    }
                    for c in candles
                ]).set_index("Date")

                tf_data["inst_vwap"] = compute_institutional_vwap(df)
                tf_data["auto_harmonics"] = detect_harmonic_patterns(df, fib_tol=0.03, min_score=60)
                changed = True

            if changed:
                with open(fpath, "w", encoding="utf-8") as f:
                    json.dump(payload, f, separators=(",", ":"))
                updated += 1
        except Exception as exc:
            print(f"[WARN] Gagal memproses {fpath}: {exc}")

    print(f"[OK] harmonic_vwap.py selesai memperbarui {updated} file chart.")


if __name__ == "__main__":
    enrich_all_charts()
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
# 2. 3-CANDLE SWING EXTRACTOR (LEFT=1, RIGHT=1)
# ==========================================
def _extract_3candle_swings(df: pd.DataFrame, atr: pd.Series, min_atr_mult: float = 0.25) -> list:
    """
    Swing High / Swing Low berbasis 3 candle:
    - Candle tengah paling High (wick/body) dibanding kiri & kanan -> Swing High
    - Candle tengah paling Low (wick/body) dibanding kiri & kanan -> Swing Low
    """
    n = len(df)
    if n < 5:
        return []

    dates = [idx.strftime("%Y-%m-%d") for idx in df.index]
    highs = df["High"].values
    lows = df["Low"].values

    raw = []
    for i in range(1, n - 1):
        hv = float(highs[i])
        lv = float(lows[i])
        is_h = (hv >= float(highs[i - 1])) and (hv > float(highs[i + 1]))
        is_l = (lv <= float(lows[i - 1])) and (lv < float(lows[i + 1]))

        if is_h and is_l:
            # Outside bar: tentukan urutan berdasar close vs open
            if float(df["Close"].iloc[i]) >= float(df["Open"].iloc[i]):
                raw.append({"kind": "L", "idx": i, "time": dates[i], "price": lv, "atr": float(atr.iloc[i])})
                raw.append({"kind": "H", "idx": i, "time": dates[i], "price": hv, "atr": float(atr.iloc[i])})
            else:
                raw.append({"kind": "H", "idx": i, "time": dates[i], "price": hv, "atr": float(atr.iloc[i])})
                raw.append({"kind": "L", "idx": i, "time": dates[i], "price": lv, "atr": float(atr.iloc[i])})
        elif is_h:
            raw.append({"kind": "H", "idx": i, "time": dates[i], "price": hv, "atr": float(atr.iloc[i])})
        elif is_l:
            raw.append({"kind": "L", "idx": i, "time": dates[i], "price": lv, "atr": float(atr.iloc[i])})

    # Gabungkan swing sejenis berurutan (ambil ekstremnya) & filter noise mikro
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
            if abs(p["price"] - last["price"]) < min_atr_mult * max(p["atr"], 1e-6):
                continue
            pivots.append(p)

    return pivots


def _build_leg_c_targets(c_price: float, d_ref_price: float, d_atr: float, x_price: float, is_bull: bool) -> dict:
    """
    Target TP berbasis persentase panjang leg C -> D (25%, 50%, 75%, 100% = titik C).
    """
    sign = 1.0 if is_bull else -1.0
    leg_cd = abs(c_price - d_ref_price)

    tp25 = snap_idx_tick(d_ref_price + sign * 0.25 * leg_cd)
    tp50 = snap_idx_tick(d_ref_price + sign * 0.50 * leg_cd)
    tp75 = snap_idx_tick(d_ref_price + sign * 0.75 * leg_cd)
    tp100 = snap_idx_tick(c_price)

    sl_raw = (
        min(x_price, d_ref_price) - 0.5 * d_atr
        if is_bull
        else max(x_price, d_ref_price) + 0.5 * d_atr
    )

    return {
        "entry": snap_idx_tick(d_ref_price),
        "stop_loss": snap_idx_tick(sl_raw),
        "tp1": tp25,
        "tp2": tp50,
        "tp3": tp75,
        "tp4": tp100,
        "tp_labels": {
            "tp1": f"TP 25% ({tp25})",
            "tp2": f"TP 50% ({tp50})",
            "tp3": f"TP 75% ({tp75})",
            "tp4": f"TP MAX 100% C ({tp100})",
        },
    }


def _find_actual_d_and_b_break(sub: pd.DataFrame, C: dict, B: dict, prz_center: float, is_bull: bool):
    """
    Mengecek pergerakan harga setelah titik C:
    1. Apakah candle sudah menembus sejajar titik B (konfirmasi PRZ aktif)?
    2. Apakah titik D aktual sudah terbentuk / menyentuh PRZ?
    """
    c_idx = C["idx"]
    n = len(sub)
    after_c = sub.iloc[c_idx + 1 :]
    if after_c.empty:
        return False, None

    b_price = B["price"]
    if is_bull:
        b_broken = bool((after_c["Low"] < b_price).any())
        min_idx_rel = int(np.argmin(after_c["Low"].values))
        min_idx = c_idx + 1 + min_idx_rel
        min_low = float(sub["Low"].iloc[min_idx])
        # D aktual dianggap tercapai jika sudah menembus B dan mendekati/menyentuh PRZ
        if b_broken and min_low <= (prz_center + 0.35 * abs(C["price"] - prz_center)):
            return True, {
                "idx": min_idx,
                "time": sub.index[min_idx].strftime("%Y-%m-%d"),
                "price": min_low,
            }
    else:
        b_broken = bool((after_c["High"] > b_price).any())
        max_idx_rel = int(np.argmax(after_c["High"].values))
        max_idx = c_idx + 1 + max_idx_rel
        max_high = float(sub["High"].iloc[max_idx])
        if b_broken and max_high >= (prz_center - 0.35 * abs(C["price"] - prz_center)):
            return True, {
                "idx": max_idx,
                "time": sub.index[max_idx].strftime("%Y-%m-%d"),
                "price": max_high,
            }

    return b_broken, None


# ==========================================
# 3. CUSTOM HARMONIC ENGINE (X-A-B-C PROJECTION + VARIANTS)
# ==========================================
def detect_harmonic_patterns(df: pd.DataFrame) -> list:
    if len(df) < 25:
        return []

    sub = df.tail(260)
    n_sub = len(sub)
    atr = compute_atr(sub, 14)
    last_close = float(sub["Close"].iloc[-1])
    last_time = sub.index[-1].strftime("%Y-%m-%d")

    # Dua skala: struktur utama (0.6 ATR) & struktur tektokan mikro/medium (0.25 ATR)
    pivot_sets = [
        ("MAJOR", _extract_3candle_swings(sub, atr, min_atr_mult=0.65)),
        ("SWING", _extract_3candle_swings(sub, atr, min_atr_mult=0.25)),
    ]

    all_patterns = []

    for scale_name, pivots in pivot_sets:
        if len(pivots) < 4:
            continue

        # --------------------------------------------------
        # A. POLA 4-TITIK TERBENTUK (X - A - B - C) -> PROYEKSI D
        # --------------------------------------------------
        start_min = max(0, len(pivots) - 18)
        for i in range(start_min, len(pivots) - 3):
            X, A, B, C = pivots[i : i + 4]

            # C harus masih relevan (maksimal 35 bar dari candle terakhir)
            if (n_sub - 1 - C["idx"]) > 35:
                continue
            if (C["idx"] - X["idx"]) > 180 or (C["idx"] - X["idx"]) < 4:
                continue

            seq4 = [X["kind"], A["kind"], B["kind"], C["kind"]]
            is_bull = seq4 == ["L", "H", "L", "H"]
            is_bear = seq4 == ["H", "L", "H", "L"]
            if not (is_bull or is_bear):
                continue

            xa = abs(A["price"] - X["price"])
            ab = abs(B["price"] - A["price"])
            bc = abs(C["price"] - B["price"])
            xc = abs(C["price"] - X["price"])
            if min(xa, ab, bc) <= 1e-6:
                continue

            ab_xa = ab / xa
            bc_ab = bc / ab
            xc_xa = xc / xa
            sign = 1.0 if is_bull else -1.0  # +1: X low -> A high

            # Garis Fibo penanda tipis 0.618 XA (selalu aktif)
            fibo_guides = [
                {
                    "ratio": "0.618 XA",
                    "price": snap_idx_tick(A["price"] - sign * 0.618 * xa),
                    "style": "thin",
                }
            ]

            pattern_type = None
            pattern_name = None
            prz_zones = []
            primary_d_price = None

            # 1) SHARK (B menembus X: 1.13 - 1.618 XA, C di 0.886 - 1.130 OX/XA)
            if (1.10 <= ab_xa <= 1.65) and (0.85 <= xc_xa <= 1.15):
                pattern_type = "SHARK"
                pattern_name = "Shark"
                d_886 = snap_idx_tick(A["price"] - sign * 0.886 * xa)
                d_113 = snap_idx_tick(A["price"] - sign * 1.130 * xa)
                primary_d_price = d_886
                prz_zones.append({
                    "label": "PRZ SHARK (0.886-1.13)",
                    "low": min(d_886, d_113),
                    "high": max(d_886, d_113),
                    "center": snap_idx_tick((d_886 + d_113) / 2.0),
                })

            # 2) CYPHER (B di 0.382-0.618 XA, C menembus A ke 1.13-1.414 XA, D di 0.786 XC)
            elif (0.36 <= ab_xa <= 0.65) and (
                (is_bull and C["price"] > A["price"]) or (not is_bull and C["price"] < A["price"])
            ) and (1.10 <= xc_xa <= 1.45):
                pattern_type = "CYPHER"
                pattern_name = "Cypher"
                d_786_xc = snap_idx_tick(C["price"] - sign * 0.786 * xc)
                primary_d_price = d_786_xc
                prz_zones.append({
                    "label": "PRZ CYPHER (0.786 XC)",
                    "low": snap_idx_tick(d_786_xc - 0.15 * C["atr"]),
                    "high": snap_idx_tick(d_786_xc + 0.15 * C["atr"]),
                    "center": d_786_xc,
                })

            # 3) STANDAR X-A-B-C (B tidak menembus X, C di 0.380 - 0.886 AB dan tidak menembus A)
            else:
                b_valid_side = (B["price"] > X["price"]) if is_bull else (B["price"] < X["price"])
                c_valid_side = (C["price"] < A["price"]) if is_bull else (C["price"] > A["price"])
                if not (b_valid_side and c_valid_side):
                    continue
                if not (0.380 <= bc_ab <= 0.886):
                    continue

                if 0.382 <= ab_xa < 0.600:
                    # BAT + CRAB (Otomatis muncul kedua PRZ-nya)
                    pattern_type = "BAT_CRAB"
                    pattern_name = "Bat / Crab"
                    d_bat = snap_idx_tick(A["price"] - sign * 0.886 * xa)
                    d_crab = snap_idx_tick(A["price"] - sign * 1.618 * xa)
                    fibo_127 = snap_idx_tick(A["price"] - sign * 1.272 * xa)

                    fibo_guides.append({
                        "ratio": "1.272 XA (Crab)",
                        "price": fibo_127,
                        "style": "thin_crab",
                    })
                    primary_d_price = d_bat
                    prz_zones.append({
                        "label": "PRZ 1: BAT (0.886)",
                        "low": snap_idx_tick(d_bat - 0.15 * C["atr"]),
                        "high": snap_idx_tick(d_bat + 0.15 * C["atr"]),
                        "center": d_bat,
                    })
                    prz_zones.append({
                        "label": "PRZ 2: CRAB (1.618)",
                        "low": snap_idx_tick(d_crab - 0.20 * C["atr"]),
                        "high": snap_idx_tick(d_crab + 0.20 * C["atr"]),
                        "center": d_crab,
                    })

                elif 0.600 <= ab_xa < 0.680:
                    # GARTLEY
                    pattern_type = "GARTLEY"
                    pattern_name = "Gartley"
                    d_gar = snap_idx_tick(A["price"] - sign * 0.786 * xa)
                    primary_d_price = d_gar
                    prz_zones.append({
                        "label": "PRZ GARTLEY (0.786)",
                        "low": snap_idx_tick(d_gar - 0.15 * C["atr"]),
                        "high": snap_idx_tick(d_gar + 0.15 * C["atr"]),
                        "center": d_gar,
                    })

                elif 0.680 <= ab_xa < 0.830:
                    # BUTTERFLY
                    pattern_type = "BUTTERFLY"
                    pattern_name = "Butterfly"
                    d_127 = snap_idx_tick(A["price"] - sign * 1.272 * xa)
                    d_1618 = snap_idx_tick(A["price"] - sign * 1.618 * xa)
                    fibo_guides.append({
                        "ratio": "1.272 XA",
                        "price": d_127,
                        "style": "thin",
                    })
                    primary_d_price = d_127
                    prz_zones.append({
                        "label": "PRZ BUTTERFLY (1.272-1.618)",
                        "low": min(d_127, d_1618),
                        "high": max(d_127, d_1618),
                        "center": snap_idx_tick((d_127 + d_1618) / 2.0),
                    })

                elif 0.830 <= ab_xa <= 0.920:
                    # DEEP CRAB
                    pattern_type = "DEEP_CRAB"
                    pattern_name = "Deep Crab"
                    d_dcrab = snap_idx_tick(A["price"] - sign * 1.618 * xa)
                    fibo_127 = snap_idx_tick(A["price"] - sign * 1.272 * xa)
                    fibo_guides.append({
                        "ratio": "1.272 XA (Crab)",
                        "price": fibo_127,
                        "style": "thin_crab",
                    })
                    primary_d_price = d_dcrab
                    prz_zones.append({
                        "label": "PRZ DEEP CRAB (1.618)",
                        "low": snap_idx_tick(d_dcrab - 0.20 * C["atr"]),
                        "high": snap_idx_tick(d_dcrab + 0.20 * C["atr"]),
                        "center": d_dcrab,
                    })
                else:
                    continue

            if not pattern_type or primary_d_price is None:
                continue

            # Cek konfirmasi tembus sejajar B & titik D aktual
            b_broken, actual_d = _find_actual_d_and_b_break(sub, C, B, primary_d_price, is_bull)

            # Untuk Bat/Crab: jika PRZ 1 (Bat) sudah jebol jauh, aktifkan PRZ 2 (Crab) sebagai acuan TP
            active_d_ref = actual_d["price"] if actual_d else primary_d_price
            if pattern_type == "BAT_CRAB" and len(prz_zones) == 2:
                bat_prz = prz_zones[0]["center"]
                crab_prz = prz_zones[1]["center"]
                if (is_bull and last_close < bat_prz - 0.8 * C["atr"]) or (
                    not is_bull and last_close > bat_prz + 0.8 * C["atr"]
                ):
                    active_d_ref = actual_d["price"] if (actual_d and abs(actual_d["price"] - crab_prz) < abs(actual_d["price"] - bat_prz)) else crab_prz

            # Invalidasi jika harga sudah menjebol PRZ terjauh lebih dari 1.8 ATR
            furthest_prz = prz_zones[-1]["center"]
            if is_bull and last_close < (furthest_prz - 1.8 * C["atr"]):
                continue
            if not is_bull and last_close > (furthest_prz + 1.8 * C["atr"]):
                continue

            # Susun sequence titik untuk digambar (X-A-B-C + proyeksi/aktual D)
            d_point = {
                "label": "D" if actual_d else "D (PRZ)",
                "time": actual_d["time"] if actual_d else last_time,
                "price": snap_idx_tick(actual_d["price"]) if actual_d else active_d_ref,
                "is_projected": actual_d is None,
            }

            pivot_seq = [
                {"label": "X", "time": X["time"], "price": snap_idx_tick(X["price"]), "is_projected": False},
                {"label": "A", "time": A["time"], "price": snap_idx_tick(A["price"]), "is_projected": False},
                {"label": "B", "time": B["time"], "price": snap_idx_tick(B["price"]), "is_projected": False},
                {"label": "C", "time": C["time"], "price": snap_idx_tick(C["price"]), "is_projected": False},
                d_point,
            ]

            levels = _build_leg_c_targets(C["price"], active_d_ref, C["atr"], X["price"], is_bull)

            if actual_d:
                state = "PRZ_HIT"
            elif b_broken:
                state = "PRZ_CONFIRMED"
            else:
                state = "PROJECTED"

            all_patterns.append({
                "id": f"harm_{scale_name.lower()}_{pattern_type.lower()}_{X['idx']}_{C['idx']}",
                "scale": scale_name,
                "type": pattern_type,
                "name": f"{'Bullish' if is_bull else 'Bearish'} {pattern_name}",
                "direction": "BULLISH" if is_bull else "BEARISH",
                "state": state,
                "b_broken": b_broken,
                "b_level": snap_idx_tick(B["price"]),
                "c_idx": C["idx"],
                "pivot_seq": pivot_seq,
                "ratios": {
                    "AB_XA": round(ab_xa, 3),
                    "BC_AB": round(bc_ab, 3),
                    "XC_XA": round(xc_xa, 3),
                },
                "fibo_guides": fibo_guides,
                "prz": prz_zones[0],
                "prz_list": prz_zones,
                "levels": levels,
            })

        # --------------------------------------------------
        # B. POLA 5-0 (5 TITIK AWAL 0-X-A-B-C -> PROYEKSI D = 0.50 BC)
        # --------------------------------------------------
        if len(pivots) >= 5:
            start_min5 = max(0, len(pivots) - 16)
            for i in range(start_min5, len(pivots) - 4):
                P0, X, A, B, C = pivots[i : i + 5]
                if (n_sub - 1 - C["idx"]) > 30:
                    continue

                seq5 = [P0["kind"], X["kind"], A["kind"], B["kind"], C["kind"]]
                # Bullish 5-0: 0(H) -> X(L) -> A(H) -> B(L, tembus X) -> C(H, impuls panjang) -> D(L, 50% BC)
                is_bull_50 = seq5 == ["H", "L", "H", "L", "H"]
                is_bear_50 = seq5 == ["L", "H", "L", "H", "L"]
                if not (is_bull_50 or is_bear_50):
                    continue

                xa = abs(A["price"] - X["price"])
                ab = abs(B["price"] - A["price"])
                bc = abs(C["price"] - B["price"])
                if min(xa, ab, bc) <= 1e-6:
                    continue

                ab_xa = ab / xa
                bc_ab = bc / ab
                if not (1.10 <= ab_xa <= 1.65 and 1.55 <= bc_ab <= 2.30):
                    continue

                sign = 1.0 if is_bull_50 else -1.0
                d_50 = snap_idx_tick(C["price"] - sign * 0.50 * bc)
                b_broken, actual_d = _find_actual_d_and_b_break(sub, C, A, d_50, is_bull_50)
                active_d_ref = actual_d["price"] if actual_d else d_50

                if is_bull_50 and last_close < (d_50 - 1.5 * C["atr"]):
                    continue
                if not is_bull_50 and last_close > (d_50 + 1.5 * C["atr"]):
                    continue

                fibo_guides = [
                    {
                        "ratio": "0.618 BC",
                        "price": snap_idx_tick(C["price"] - sign * 0.618 * bc),
                        "style": "thin",
                    }
                ]
                prz_50 = {
                    "label": "PRZ 5-0 (0.50 BC)",
                    "low": snap_idx_tick(d_50 - 0.15 * C["atr"]),
                    "high": snap_idx_tick(d_50 + 0.15 * C["atr"]),
                    "center": d_50,
                }
                d_point = {
                    "label": "D" if actual_d else "D (50% BC)",
                    "time": actual_d["time"] if actual_d else last_time,
                    "price": snap_idx_tick(actual_d["price"]) if actual_d else active_d_ref,
                    "is_projected": actual_d is None,
                }
                pivot_seq = [
                    {"label": "0", "time": P0["time"], "price": snap_idx_tick(P0["price"]), "is_projected": False},
                    {"label": "X", "time": X["time"], "price": snap_idx_tick(X["price"]), "is_projected": False},
                    {"label": "A", "time": A["time"], "price": snap_idx_tick(A["price"]), "is_projected": False},
                    {"label": "B", "time": B["time"], "price": snap_idx_tick(B["price"]), "is_projected": False},
                    {"label": "C", "time": C["time"], "price": snap_idx_tick(C["price"]), "is_projected": False},
                    d_point,
                ]
                levels = _build_leg_c_targets(C["price"], active_d_ref, C["atr"], B["price"], is_bull_50)

                all_patterns.append({
                    "id": f"harm_{scale_name.lower()}_five_zero_{P0['idx']}_{C['idx']}",
                    "scale": scale_name,
                    "type": "FIVE_ZERO",
                    "name": f"{'Bullish' if is_bull_50 else 'Bearish'} 5-0",
                    "direction": "BULLISH" if is_bull_50 else "BEARISH",
                    "state": "PRZ_HIT" if actual_d else ("PRZ_CONFIRMED" if b_broken else "PROJECTED"),
                    "b_broken": b_broken,
                    "b_level": snap_idx_tick(A["price"]),
                    "c_idx": C["idx"],
                    "pivot_seq": pivot_seq,
                    "ratios": {
                        "AB_XA": round(ab_xa, 3),
                        "BC_AB": round(bc_ab, 3),
                    },
                    "fibo_guides": fibo_guides,
                    "prz": prz_50,
                    "prz_list": [prz_50],
                    "levels": levels,
                })

    # Urutkan dari titik C terbaru, namun pertahankan varian lama & baru yang berbeda titik C/arahnya (untuk tektokan)
    all_patterns.sort(key=lambda x: (x["c_idx"], x["scale"] == "MAJOR"), reverse=True)
    deduped = []
    for p in all_patterns:
        is_dup = any(
            abs(p["c_idx"] - prev["c_idx"]) <= 2 and p["direction"] == prev["direction"] and p["type"] == prev["type"]
            for prev in deduped
        )
        if not is_dup:
            deduped.append(p)
        if len(deduped) >= 5:
            break

    return deduped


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
                tf_data["auto_harmonics"] = detect_harmonic_patterns(df)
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

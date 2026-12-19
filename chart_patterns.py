import numpy as np
import pandas as pd


def _calc_atr(df, period=14):
    high = df["High"]
    low = df["Low"]
    prev_close = df["Close"].shift(1)
    tr = pd.concat(
        [
            high - low,
            (high - prev_close).abs(),
            (low - prev_close).abs(),
        ],
        axis=1,
    ).max(axis=1)
    return tr.ewm(alpha=1 / period, min_periods=period, adjust=False).mean()


def _extract_pivots(df, atr_series, left=4, right=4, min_dist_atr=0.5):
    """
    Mendeteksi Swing High dan Swing Low dengan konfirmasi bar kanan
    dan filter jarak minimum berbasis ATR.
    """
    n = len(df)
    dates = [idx.strftime("%Y-%m-%d") for idx in df.index]
    highs = df["High"].values
    lows = df["Low"].values
    atrs = atr_series.bfill().ffill().values

    raw_pivots = []
    for i in range(left, n - right):
        h_val = float(highs[i])
        l_val = float(lows[i])

        is_sh = all(h_val >= float(highs[i - k]) for k in range(1, left + 1)) and all(
            h_val > float(highs[i + k]) for k in range(1, right + 1)
        )
        is_sl = all(l_val <= float(lows[i - k]) for k in range(1, left + 1)) and all(
            l_val < float(lows[i + k]) for k in range(1, right + 1)
        )

        if is_sh:
            raw_pivots.append({
                "kind": "H",
                "idx": i,
                "time": dates[i],
                "price": round(h_val, 2),
                "atr": max(float(atrs[i]), 1e-6),
            })
        if is_sl:
            raw_pivots.append({
                "kind": "L",
                "idx": i,
                "time": dates[i],
                "price": round(l_val, 2),
                "atr": max(float(atrs[i]), 1e-6),
            })

    # Alternating pivot filter + minimum swing distance
    pivots = []
    for p in raw_pivots:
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
            if abs(p["price"] - last["price"]) >= min_dist_atr * p["atr"]:
                pivots.append(p)

    return pivots


def _score_confidence(geom_acc, swing_valid, trend_ok, vol_ok, is_confirmed, duration_bars):
    """Confidence Score 0-100 berdasarkan bobot spesifikasi master."""
    s_geom = np.clip(geom_acc, 0, 100) * 0.30
    s_swing = (100 if swing_valid else 60) * 0.20
    s_trend = (100 if trend_ok else 55) * 0.15
    s_vol = (100 if vol_ok else 50) * 0.10
    s_brk = (100 if is_confirmed else 60) * 0.15
    s_dur = (100 if 10 <= duration_bars <= 180 else 65) * 0.10
    total = int(round(s_geom + s_swing + s_trend + s_vol + s_brk + s_dur))

    if total >= 90:
        grade = "EXCELLENT"
    elif total >= 75:
        grade = "HIGH"
    elif total >= 60:
        grade = "MODERATE"
    else:
        grade = "WEAK"
    return total, grade


def _make_pattern_obj(
    pat_id,
    name,
    category,
    bias,
    status,
    confidence,
    grade,
    start_time,
    end_time,
    target_price=None,
    invalidation_price=None,
    primitives=None,
):
    return {
        "id": pat_id,
        "name": name,
        "category": category,
        "bias": bias,  # "BULL" | "BEAR" | "NEUTRAL"
        "status": status,  # "FORMING" | "COMPLETED" | "CONFIRMED"
        "confidence": confidence,
        "grade": grade,
        "start_time": start_time,
        "end_time": end_time,
        "target": round(float(target_price), 2) if target_price is not None else None,
        "invalidation": round(float(invalidation_price), 2) if invalidation_price is not None else None,
        "primitives": primitives or [],
    }


def _detect_structural_patterns(df, pivots, atr_now, vol_ratio):
    """
    Mendeteksi 23 Structural Chart Patterns (Reversal, Continuation, Wedge, Advanced)
    menggunakan ATR normalization dan mengembalikan objek drawing primitives.
    """
    patterns = []
    n = len(df)
    dates = [idx.strftime("%Y-%m-%d") for idx in df.index]
    last_time = dates[-1]
    last_close = float(df["Close"].iloc[-1])
    last_high = float(df["High"].iloc[-1])
    last_low = float(df["Low"].iloc[-1])

    ma50 = float(df["Close"].rolling(50).mean().iloc[-1]) if n >= 50 else last_close
    prior_uptrend = last_close >= ma50
    vol_ok = vol_ratio >= 1.2
    buf = 0.10 * atr_now

    # ---------------------------------------------------------
    # A. 5-PIVOT PATTERNS (H&S, Inv H&S, Triple Top/Bottom, Broadening)
    # ---------------------------------------------------------
    if len(pivots) >= 5:
        p1, p2, p3, p4, p5 = pivots[-5:]
        dur = p5["idx"] - p1["idx"]

        # 1. Head and Shoulders (H1 -> L1 -> H2 -> L2 -> H3)
        if [p1["kind"], p2["kind"], p3["kind"], p4["kind"], p5["kind"]] == ["H", "L", "H", "L", "H"]:
            h1, l1, h2, l2, h3 = p1, p2, p3, p4, p5
            sh_diff = abs(h1["price"] - h3["price"])
            if h2["price"] > h1["price"] and h2["price"] > h3["price"] and sh_diff <= 0.55 * atr_now:
                slope_nk = (l2["price"] - l1["price"]) / max(1, (l2["idx"] - l1["idx"]))
                nk_now = l2["price"] + slope_nk * ((n - 1) - l2["idx"])
                height = h2["price"] - ((l1["price"] + l2["price"]) / 2)
                if last_close <= h2["price"] + buf and height > atr_now:
                    is_conf = last_close < nk_now - buf
                    status = "CONFIRMED" if is_conf else "COMPLETED"
                    target = nk_now - height
                    geom_acc = max(50, 100 - (sh_diff / max(atr_now, 1e-6)) * 60)
                    conf, grade = _score_confidence(geom_acc, True, prior_uptrend, vol_ok, is_conf, dur)
                    prims = [
                        {"type": "polyline", "points": [h1, l1, h2, l2, h3], "color": "#ff433d", "dash": ""},
                        {"type": "line", "p1": {"time": l1["time"], "price": l1["price"]}, "p2": {"time": last_time, "price": nk_now}, "color": "#fb8b1e", "dash": "5 3", "label": "Neckline"},
                        {"type": "tag", "time": h1["time"], "price": h1["price"], "text": "LS", "pos": "above", "color": "#ff433d"},
                        {"type": "tag", "time": h2["time"], "price": h2["price"], "text": "HEAD", "pos": "above", "color": "#ff433d"},
                        {"type": "tag", "time": h3["time"], "price": h3["price"], "text": "RS", "pos": "above", "color": "#ff433d"},
                    ]
                    if is_conf:
                        prims.append({"type": "target", "time": last_time, "price": target, "color": "#ff433d", "label": f"TP {round(target)}"})
                    patterns.append(_make_pattern_obj("HS", "Head & Shoulders", "REVERSAL", "BEAR", status, conf, grade, h1["time"], last_time, target, h2["price"] + buf, prims))

            # Triple Top (H1, H2, H3 sejajar dalam 0.35 ATR)
            max_h = max(h1["price"], h2["price"], h3["price"])
            min_h = min(h1["price"], h2["price"], h3["price"])
            if (max_h - min_h) <= 0.35 * atr_now:
                res_avg = (h1["price"] + h2["price"] + h3["price"]) / 3
                nk_lvl = min(l1["price"], l2["price"])
                height = res_avg - nk_lvl
                if last_close <= res_avg + buf and height > atr_now:
                    is_conf = last_close < nk_lvl - buf
                    status = "CONFIRMED" if is_conf else "COMPLETED"
                    target = nk_lvl - height
                    conf, grade = _score_confidence(88, True, prior_uptrend, vol_ok, is_conf, dur)
                    prims = [
                        {"type": "line", "p1": {"time": h1["time"], "price": res_avg}, "p2": {"time": last_time, "price": res_avg}, "color": "#ff433d", "dash": "", "label": "Triple Res"},
                        {"type": "line", "p1": {"time": l1["time"], "price": nk_lvl}, "p2": {"time": last_time, "price": nk_lvl}, "color": "#fb8b1e", "dash": "5 3", "label": "Neckline"},
                        {"type": "polyline", "points": [h1, l1, h2, l2, h3], "color": "#ff433d88", "dash": "2 2"},
                    ]
                    if is_conf:
                        prims.append({"type": "target", "time": last_time, "price": target, "color": "#ff433d", "label": f"TP {round(target)}"})
                    patterns.append(_make_pattern_obj("TRIPLE_TOP", "Triple Top", "REVERSAL", "BEAR", status, conf, grade, h1["time"], last_time, target, res_avg + buf, prims))

        # 2. Inverse Head & Shoulders + Triple Bottom (L1 -> H1 -> L2 -> H2 -> L3)
        if [p1["kind"], p2["kind"], p3["kind"], p4["kind"], p5["kind"]] == ["L", "H", "L", "H", "L"]:
            l1, h1, l2, h2, l3 = p1, p2, p3, p4, p5
            sh_diff = abs(l1["price"] - l3["price"])
            if l2["price"] < l1["price"] and l2["price"] < l3["price"] and sh_diff <= 0.55 * atr_now:
                slope_nk = (h2["price"] - h1["price"]) / max(1, (h2["idx"] - h1["idx"]))
                nk_now = h2["price"] + slope_nk * ((n - 1) - h2["idx"])
                height = ((h1["price"] + h2["price"]) / 2) - l2["price"]
                if last_close >= l2["price"] - buf and height > atr_now:
                    is_conf = last_close > nk_now + buf
                    status = "CONFIRMED" if is_conf else "COMPLETED"
                    target = nk_now + height
                    geom_acc = max(50, 100 - (sh_diff / max(atr_now, 1e-6)) * 60)
                    conf, grade = _score_confidence(geom_acc, True, not prior_uptrend, vol_ok, is_conf, dur)
                    prims = [
                        {"type": "polyline", "points": [l1, h1, l2, h2, l3], "color": "#4af6c3", "dash": ""},
                        {"type": "line", "p1": {"time": h1["time"], "price": h1["price"]}, "p2": {"time": last_time, "price": nk_now}, "color": "#fb8b1e", "dash": "5 3", "label": "Neckline"},
                        {"type": "tag", "time": l1["time"], "price": l1["price"], "text": "LS", "pos": "below", "color": "#4af6c3"},
                        {"type": "tag", "time": l2["time"], "price": l2["price"], "text": "HEAD", "pos": "below", "color": "#4af6c3"},
                        {"type": "tag", "time": l3["time"], "price": l3["price"], "text": "RS", "pos": "below", "color": "#4af6c3"},
                    ]
                    if is_conf:
                        prims.append({"type": "target", "time": last_time, "price": target, "color": "#4af6c3", "label": f"TP {round(target)}"})
                    patterns.append(_make_pattern_obj("INV_HS", "Inverse H&S", "REVERSAL", "BULL", status, conf, grade, l1["time"], last_time, target, l2["price"] - buf, prims))

            # Triple Bottom (L1, L2, L3 sejajar dalam 0.35 ATR)
            max_l = max(l1["price"], l2["price"], l3["price"])
            min_l = min(l1["price"], l2["price"], l3["price"])
            if (max_l - min_l) <= 0.35 * atr_now:
                sup_avg = (l1["price"] + l2["price"] + l3["price"]) / 3
                nk_lvl = max(h1["price"], h2["price"])
                height = nk_lvl - sup_avg
                if last_close >= sup_avg - buf and height > atr_now:
                    is_conf = last_close > nk_lvl + buf
                    status = "CONFIRMED" if is_conf else "COMPLETED"
                    target = nk_lvl + height
                    conf, grade = _score_confidence(88, True, not prior_uptrend, vol_ok, is_conf, dur)
                    prims = [
                        {"type": "line", "p1": {"time": l1["time"], "price": sup_avg}, "p2": {"time": last_time, "price": sup_avg}, "color": "#4af6c3", "dash": "", "label": "Triple Sup"},
                        {"type": "line", "p1": {"time": h1["time"], "price": nk_lvl}, "p2": {"time": last_time, "price": nk_lvl}, "color": "#fb8b1e", "dash": "5 3", "label": "Neckline"},
                        {"type": "polyline", "points": [l1, h1, l2, h2, l3], "color": "#4af6c388", "dash": "2 2"},
                    ]
                    if is_conf:
                        prims.append({"type": "target", "time": last_time, "price": target, "color": "#4af6c3", "label": f"TP {round(target)}"})
                    patterns.append(_make_pattern_obj("TRIPLE_BOT", "Triple Bottom", "REVERSAL", "BULL", status, conf, grade, l1["time"], last_time, target, sup_avg - buf, prims))

    # ---------------------------------------------------------
    # B. 4-PIVOT GEOMETRIC PATTERNS (Triangles, Wedges, Rectangle, Broadening)
    # ---------------------------------------------------------
    if len(pivots) >= 4:
        q1, q2, q3, q4 = pivots[-4:]
        highs_p = [p for p in [q1, q2, q3, q4] if p["kind"] == "H"]
        lows_p = [p for p in [q1, q2, q3, q4] if p["kind"] == "L"]

        if len(highs_p) == 2 and len(lows_p) == 2 and ((n - 1) - q4["idx"]) <= 12:
            h1, h2 = highs_p[0], highs_p[1]
            l1, l2 = lows_p[0], lows_p[1]
            dur = max(h2["idx"], l2["idx"]) - min(h1["idx"], l1["idx"])

            if dur >= 10:
                slope_u = (h2["price"] - h1["price"]) / max(1, (h2["idx"] - h1["idx"]))
                slope_l = (l2["price"] - l1["price"]) / max(1, (l2["idx"] - l1["idx"]))
                proj_u = h2["price"] + slope_u * ((n - 1) - h2["idx"])
                proj_l = l2["price"] + slope_l * ((n - 1) - l2["idx"])

                diff_u = h2["price"] - h1["price"]
                diff_l = l2["price"] - l1["price"]
                init_height = max(h1["price"], h2["price"]) - min(l1["price"], l2["price"])

                if init_height > 0.8 * atr_now:
                    u_flat = abs(diff_u) <= 0.30 * atr_now
                    l_flat = abs(diff_l) <= 0.30 * atr_now
                    u_down = diff_u < -0.30 * atr_now
                    l_up = diff_l > 0.30 * atr_now
                    u_up = diff_u > 0.30 * atr_now
                    l_down = diff_l < -0.30 * atr_now

                    pat_code, pat_name, pat_cat, bias = None, None, "CONTINUATION", "NEUTRAL"

                    # 1. Rectangle (both flat)
                    if u_flat and l_flat:
                        pat_code, pat_name, pat_cat, bias = "RECTANGLE", "Rectangle Range", "CONTINUATION", "NEUTRAL"
                    # 2. Ascending Triangle (upper flat, lower rising)
                    elif u_flat and l_up:
                        pat_code, pat_name, pat_cat, bias = "ASC_TRI", "Ascending Triangle", "CONTINUATION", "BULL"
                    # 3. Descending Triangle (lower flat, upper falling)
                    elif l_flat and u_down:
                        pat_code, pat_name, pat_cat, bias = "DESC_TRI", "Descending Triangle", "CONTINUATION", "BEAR"
                    # 4. Symmetrical Triangle (upper falling, lower rising, converging)
                    elif u_down and l_up and proj_u > proj_l:
                        pat_code, pat_name, pat_cat, bias = "SYM_TRI", "Symmetrical Triangle", "CONTINUATION", "NEUTRAL"
                    # 5. Rising Wedge (both rising, lower steeper than upper, converging)
                    elif u_up and l_up and slope_l > slope_u and proj_u > proj_l:
                        pat_code, pat_name, pat_cat, bias = "RISE_WEDGE", "Rising Wedge", "WEDGE", "BEAR"
                    # 6. Falling Wedge (both falling, upper steeper downward than lower, converging)
                    elif u_down and l_down and abs(slope_u) > abs(slope_l) and proj_u > proj_l:
                        pat_code, pat_name, pat_cat, bias = "FALL_WEDGE", "Falling Wedge", "WEDGE", "BULL"
                    # 7. Broadening / Megaphone (upper rising, lower falling, diverging)
                    elif u_up and l_down:
                        pat_code, pat_name, pat_cat, bias = "BROADENING", "Broadening Megaphone", "ADVANCED", "NEUTRAL"

                    if pat_code:
                        brk_up = last_close > proj_u + buf
                        brk_dn = last_close < proj_l - buf
                        is_conf = brk_up or brk_dn
                        if brk_up:
                            bias = "BULL"
                            target = proj_u + init_height
                            inval = proj_l - buf
                        elif brk_dn:
                            bias = "BEAR"
                            target = proj_l - init_height
                            inval = proj_u + buf
                        else:
                            target = (proj_u + init_height) if bias == "BULL" else ((proj_l - init_height) if bias == "BEAR" else proj_u + init_height)
                            inval = proj_l - buf if bias == "BULL" else proj_u + buf

                        col = "#4af6c3" if bias == "BULL" else ("#ff433d" if bias == "BEAR" else "#0068ff")
                        status = "CONFIRMED" if is_conf else "FORMING"
                        conf, grade = _score_confidence(84, True, True, vol_ok, is_conf, dur)
                        start_t = h1["time"] if h1["idx"] < l1["idx"] else l1["time"]
                        prims = [
                            {
                                "type": "polygon",
                                "points": [
                                    {"time": h1["time"], "price": h1["price"]},
                                    {"time": last_time, "price": proj_u},
                                    {"time": last_time, "price": proj_l},
                                    {"time": l1["time"], "price": l1["price"]},
                                ],
                                "color": col,
                            },
                            {"type": "line", "p1": {"time": h1["time"], "price": h1["price"]}, "p2": {"time": last_time, "price": proj_u}, "color": col, "dash": ""},
                            {"type": "line", "p1": {"time": l1["time"], "price": l1["price"]}, "p2": {"time": last_time, "price": proj_l}, "color": col, "dash": ""},
                        ]
                        if is_conf:
                            prims.append({"type": "target", "time": last_time, "price": target, "color": col, "label": f"TP {round(target)}"})
                        patterns.append(_make_pattern_obj(pat_code, pat_name, pat_cat, bias, status, conf, grade, start_t, last_time, target, inval, prims))

    # ---------------------------------------------------------
    # C. 3-PIVOT PATTERNS (Double Top & Double Bottom)
    # ---------------------------------------------------------
    if len(pivots) >= 3:
        r1, r2, r3 = pivots[-3:]
        dur = r3["idx"] - r1["idx"]

        # Double Top (H1 -> L1 -> H2)
        if [r1["kind"], r2["kind"], r3["kind"]] == ["H", "L", "H"] and ((n - 1) - r3["idx"]) <= 10:
            h1, l1, h2 = r1, r2, r3
            diff_h = abs(h1["price"] - h2["price"])
            height = ((h1["price"] + h2["price"]) / 2) - l1["price"]
            if diff_h <= 0.28 * atr_now and height >= 0.8 * atr_now and last_close <= max(h1["price"], h2["price"]) + buf:
                is_conf = last_close < l1["price"] - buf
                status = "CONFIRMED" if is_conf else "COMPLETED"
                target = l1["price"] - height
                geom_acc = max(60, 100 - (diff_h / max(atr_now, 1e-6)) * 100)
                conf, grade = _score_confidence(geom_acc, True, prior_uptrend, vol_ok, is_conf, dur)
                res_y = (h1["price"] + h2["price"]) / 2
                prims = [
                    {"type": "line", "p1": {"time": h1["time"], "price": res_y}, "p2": {"time": last_time, "price": res_y}, "color": "#ff433d", "dash": "", "label": "Res"},
                    {"type": "line", "p1": {"time": l1["time"], "price": l1["price"]}, "p2": {"time": last_time, "price": l1["price"]}, "color": "#fb8b1e", "dash": "5 3", "label": "Neckline"},
                    {"type": "polyline", "points": [h1, l1, h2], "color": "#ff433d99", "dash": "2 2"},
                ]
                if is_conf:
                    prims.append({"type": "target", "time": last_time, "price": target, "color": "#ff433d", "label": f"TP {round(target)}"})
                patterns.append(_make_pattern_obj("DBL_TOP", "Double Top", "REVERSAL", "BEAR", status, conf, grade, h1["time"], last_time, target, res_y + buf, prims))

        # Double Bottom (L1 -> H1 -> L2)
        if [r1["kind"], r2["kind"], r3["kind"]] == ["L", "H", "L"] and ((n - 1) - r3["idx"]) <= 10:
            l1, h1, l2 = r1, r2, r3
            diff_l = abs(l1["price"] - l2["price"])
            height = h1["price"] - ((l1["price"] + l2["price"]) / 2)
            if diff_l <= 0.28 * atr_now and height >= 0.8 * atr_now and last_close >= min(l1["price"], l2["price"]) - buf:
                is_conf = last_close > h1["price"] + buf
                status = "CONFIRMED" if is_conf else "COMPLETED"
                target = h1["price"] + height
                geom_acc = max(60, 100 - (diff_l / max(atr_now, 1e-6)) * 100)
                conf, grade = _score_confidence(geom_acc, True, not prior_uptrend, vol_ok, is_conf, dur)
                sup_y = (l1["price"] + l2["price"]) / 2
                prims = [
                    {"type": "line", "p1": {"time": l1["time"], "price": sup_y}, "p2": {"time": last_time, "price": sup_y}, "color": "#4af6c3", "dash": "", "label": "Sup"},
                    {"type": "line", "p1": {"time": h1["time"], "price": h1["price"]}, "p2": {"time": last_time, "price": h1["price"]}, "color": "#fb8b1e", "dash": "5 3", "label": "Neckline"},
                    {"type": "polyline", "points": [l1, h1, l2], "color": "#4af6c399", "dash": "2 2"},
                ]
                if is_conf:
                    prims.append({"type": "target", "time": last_time, "price": target, "color": "#4af6c3", "label": f"TP {round(target)}"})
                patterns.append(_make_pattern_obj("DBL_BOT", "Double Bottom", "REVERSAL", "BULL", status, conf, grade, l1["time"], last_time, target, sup_y - buf, prims))

    # ---------------------------------------------------------
    # D. POLE + CONSOLIDATION (Bull/Bear Flag & Bull/Bear Pennant)
    # ---------------------------------------------------------
    if n >= 25:
        for flag_len in (8, 12):
            pole_end = n - 1 - flag_len
            pole_start = max(0, pole_end - 8)
            if pole_end <= pole_start + 2:
                continue

            pole_low = float(df["Low"].iloc[pole_start : pole_end + 1].min())
            pole_high = float(df["High"].iloc[pole_start : pole_end + 1].max())
            pole_height = pole_high - pole_low

            if pole_height < 2.2 * atr_now:
                continue

            c_start = float(df["Close"].iloc[pole_start])
            c_peak = float(df["Close"].iloc[pole_end])
            flag_df = df.iloc[pole_end:]
            f_hi_start = float(flag_df["High"].iloc[:3].max())
            f_hi_end = float(flag_df["High"].iloc[-3:].max())
            f_lo_start = float(flag_df["Low"].iloc[:3].min())
            f_lo_end = float(flag_df["Low"].iloc[-3:].min())

            # Bull Flag / Bull Pennant
            if c_peak > c_start + 1.8 * atr_now:
                retrace = (pole_high - float(flag_df["Low"].min())) / pole_height
                if 0.15 <= retrace <= 0.52 and f_hi_end <= f_hi_start + 0.15 * atr_now:
                    is_pennant = (f_hi_start - f_lo_start) > 1.4 * max(0.1, (f_hi_end - f_lo_end)) and f_lo_end > f_lo_start
                    p_name = "Bullish Pennant" if is_pennant else "Bull Flag"
                    p_id = "BULL_PENNANT" if is_pennant else "BULL_FLAG"
                    is_conf = last_close > f_hi_end + buf
                    target = last_close + pole_height
                    conf, grade = _score_confidence(82, True, True, vol_ok, is_conf, flag_len + 6)
                    prims = [
                        {"type": "line", "p1": {"time": dates[pole_start], "price": pole_low}, "p2": {"time": dates[pole_end], "price": pole_high}, "color": "#4af6c3", "dash": "", "label": "Pole"},
                        {"type": "line", "p1": {"time": dates[pole_end], "price": f_hi_start}, "p2": {"time": last_time, "price": f_hi_end}, "color": "#fb8b1e", "dash": "4 2"},
                        {"type": "line", "p1": {"time": dates[pole_end], "price": f_lo_start}, "p2": {"time": last_time, "price": f_lo_end}, "color": "#fb8b1e", "dash": "4 2"},
                    ]
                    if is_conf:
                        prims.append({"type": "target", "time": last_time, "price": target, "color": "#4af6c3", "label": f"TP {round(target)}"})
                    patterns.append(_make_pattern_obj(p_id, p_name, "CONTINUATION", "BULL", "CONFIRMED" if is_conf else "FORMING", conf, grade, dates[pole_start], last_time, target, float(flag_df["Low"].min()) - buf, prims))
                    break

            # Bear Flag / Bear Pennant
            if c_start > c_peak + 1.8 * atr_now:
                retrace = (float(flag_df["High"].max()) - pole_low) / pole_height
                if 0.15 <= retrace <= 0.52 and f_lo_end >= f_lo_start - 0.15 * atr_now:
                    is_pennant = (f_hi_start - f_lo_start) > 1.4 * max(0.1, (f_hi_end - f_lo_end)) and f_hi_end < f_hi_start
                    p_name = "Bearish Pennant" if is_pennant else "Bear Flag"
                    p_id = "BEAR_PENNANT" if is_pennant else "BEAR_FLAG"
                    is_conf = last_close < f_lo_end - buf
                    target = last_close - pole_height
                    conf, grade = _score_confidence(82, True, True, vol_ok, is_conf, flag_len + 6)
                    prims = [
                        {"type": "line", "p1": {"time": dates[pole_start], "price": pole_high}, "p2": {"time": dates[pole_end], "price": pole_low}, "color": "#ff433d", "dash": "", "label": "Pole"},
                        {"type": "line", "p1": {"time": dates[pole_end], "price": f_hi_start}, "p2": {"time": last_time, "price": f_hi_end}, "color": "#fb8b1e", "dash": "4 2"},
                        {"type": "line", "p1": {"time": dates[pole_end], "price": f_lo_start}, "p2": {"time": last_time, "price": f_lo_end}, "color": "#fb8b1e", "dash": "4 2"},
                    ]
                    if is_conf:
                        prims.append({"type": "target", "time": last_time, "price": target, "color": "#ff433d", "label": f"TP {round(target)}"})
                    patterns.append(_make_pattern_obj(p_id, p_name, "CONTINUATION", "BEAR", "CONFIRMED" if is_conf else "FORMING", conf, grade, dates[pole_start], last_time, target, float(flag_df["High"].max()) + buf, prims))
                    break

    # ---------------------------------------------------------
    # E. QUADRATIC CURVES (Rounding Bottom/Top & Cup and Handle)
    # ---------------------------------------------------------
    if n >= 35:
        sub_c = df.tail(35)
        y = sub_c["Close"].values
        x = np.linspace(-1, 1, len(y))
        y_min, y_max = float(y.min()), float(y.max())
        if (y_max - y_min) > 1.5 * atr_now:
            y_norm = (y - y_min) / (y_max - y_min)
            coef = np.polyfit(x, y_norm, 2)
            a_quad = coef[0]
            vertex_x = -coef[1] / (2 * a_quad) if abs(a_quad) > 1e-6 else 99
            sub_dates = [idx.strftime("%Y-%m-%d") for idx in sub_c.index]
            mid_date = sub_dates[len(sub_dates) // 2]

            # Rounding Bottom / Cup & Handle (a_quad > 0.65, vertex near center)
            if a_quad > 0.65 and -0.35 <= vertex_x <= 0.35:
                left_rim = float(sub_c["High"].iloc[:5].max())
                right_rim = float(sub_c["High"].iloc[-6:].max())
                if abs(left_rim - right_rim) <= 0.6 * atr_now:
                    rim_avg = (left_rim + right_rim) / 2
                    depth = rim_avg - y_min
                    # Cek apakah ada handle kecil di 5 bar terakhir
                    handle_low = float(sub_c["Low"].iloc[-5:].min())
                    has_handle = 0.08 * depth <= (rim_avg - handle_low) <= 0.45 * depth
                    p_id = "CUP_HANDLE" if has_handle else "ROUND_BOT"
                    p_name = "Cup & Handle" if has_handle else "Rounding Bottom"
                    is_conf = last_close > rim_avg + buf
                    target = rim_avg + depth
                    conf, grade = _score_confidence(80, True, True, vol_ok, is_conf, 35)
                    prims = [
                        {"type": "curve", "p1": {"time": sub_dates[0], "price": left_rim}, "ctrl": {"time": mid_date, "price": y_min}, "p2": {"time": sub_dates[-1], "price": right_rim}, "color": "#4af6c3"},
                        {"type": "line", "p1": {"time": sub_dates[0], "price": rim_avg}, "p2": {"time": last_time, "price": rim_avg}, "color": "#fb8b1e", "dash": "5 3", "label": "Rim"},
                    ]
                    if is_conf:
                        prims.append({"type": "target", "time": last_time, "price": target, "color": "#4af6c3", "label": f"TP {round(target)}"})
                    patterns.append(_make_pattern_obj(p_id, p_name, "ADVANCED" if has_handle else "REVERSAL", "BULL", "CONFIRMED" if is_conf else "FORMING", conf, grade, sub_dates[0], last_time, target, y_min - buf, prims))

            # Rounding Top / Inverted Cup & Handle (a_quad < -0.65)
            elif a_quad < -0.65 and -0.35 <= vertex_x <= 0.35:
                left_rim = float(sub_c["Low"].iloc[:5].min())
                right_rim = float(sub_c["Low"].iloc[-6:].min())
                if abs(left_rim - right_rim) <= 0.6 * atr_now:
                    rim_avg = (left_rim + right_rim) / 2
                    depth = y_max - rim_avg
                    handle_high = float(sub_c["High"].iloc[-5:].max())
                    has_handle = 0.08 * depth <= (handle_high - rim_avg) <= 0.45 * depth
                    p_id = "INV_CUP_HANDLE" if has_handle else "ROUND_TOP"
                    p_name = "Inverted Cup & Handle" if has_handle else "Rounding Top"
                    is_conf = last_close < rim_avg - buf
                    target = rim_avg - depth
                    conf, grade = _score_confidence(80, True, True, vol_ok, is_conf, 35)
                    prims = [
                        {"type": "curve", "p1": {"time": sub_dates[0], "price": left_rim}, "ctrl": {"time": mid_date, "price": y_max}, "p2": {"time": sub_dates[-1], "price": right_rim}, "color": "#ff433d"},
                        {"type": "line", "p1": {"time": sub_dates[0], "price": rim_avg}, "p2": {"time": last_time, "price": rim_avg}, "color": "#fb8b1e", "dash": "5 3", "label": "Neckline"},
                    ]
                    if is_conf:
                        prims.append({"type": "target", "time": last_time, "price": target, "color": "#ff433d", "label": f"TP {round(target)}"})
                    patterns.append(_make_pattern_obj(p_id, p_name, "ADVANCED" if has_handle else "REVERSAL", "BEAR", "CONFIRMED" if is_conf else "FORMING", conf, grade, sub_dates[0], last_time, target, y_max + buf, prims))

    # ---------------------------------------------------------
    # F. DIAMOND TOP & DIAMOND BOTTOM (Expansion -> Contraction)
    # ---------------------------------------------------------
    if len(pivots) >= 5:
        d1, d2, d3, d4, d5 = pivots[-5:]
        if (d5["idx"] - d1["idx"]) >= 12 and ((n - 1) - d5["idx"]) <= 8:
            # Expansion di kiri (d1..d3 melebar) lalu contraction di kanan (d3..d5 menyempit)
            span_left = abs(d2["price"] - d1["price"])
            span_mid = abs(d3["price"] - d2["price"])
            span_right = abs(d5["price"] - d4["price"])
            if span_mid > span_left * 1.25 and span_mid > span_right * 1.25:
                sub_d = df.iloc[d1["idx"] :]
                dia_hi = float(sub_d["High"].max())
                dia_lo = float(sub_d["Low"].min())
                dia_h = dia_hi - dia_lo
                mid_t = d3["time"]
                mid_p = (dia_hi + dia_lo) / 2
                if prior_uptrend:
                    is_conf = last_close < d4["price"] - buf
                    target = dia_lo - dia_h
                    conf, grade = _score_confidence(78, True, True, vol_ok, is_conf, d5["idx"] - d1["idx"])
                    prims = [{
                        "type": "polygon",
                        "points": [
                            {"time": d1["time"], "price": mid_p},
                            {"time": mid_t, "price": dia_hi},
                            {"time": last_time, "price": mid_p},
                            {"time": mid_t, "price": dia_lo},
                        ],
                        "color": "#ff433d",
                    }]
                    patterns.append(_make_pattern_obj("DIAMOND_TOP", "Diamond Top", "REVERSAL", "BEAR", "CONFIRMED" if is_conf else "FORMING", conf, grade, d1["time"], last_time, target, dia_hi + buf, prims))
                else:
                    is_conf = last_close > d4["price"] + buf
                    target = dia_hi + dia_h
                    conf, grade = _score_confidence(78, True, True, vol_ok, is_conf, d5["idx"] - d1["idx"])
                    prims = [{
                        "type": "polygon",
                        "points": [
                            {"time": d1["time"], "price": mid_p},
                            {"time": mid_t, "price": dia_hi},
                            {"time": last_time, "price": mid_p},
                            {"time": mid_t, "price": dia_lo},
                        ],
                        "color": "#4af6c3",
                    }]
                    patterns.append(_make_pattern_obj("DIAMOND_BOT", "Diamond Bottom", "REVERSAL", "BULL", "CONFIRMED" if is_conf else "FORMING", conf, grade, d1["time"], last_time, target, dia_lo - buf, prims))

    return patterns


def _detect_candlestick_patterns(df, atr_now):
    """
    Mendeteksi 12 Candlestick Patterns pada bar terakhir (c2) & konteks 1-2 bar sebelumnya
    menggunakan normalisasi Range, Body, UpperWick, LowerWick terhadap ATR.
    """
    patterns = []
    if len(df) < 15:
        return patterns

    dates = [idx.strftime("%Y-%m-%d") for idx in df.index]
    c0 = df.iloc[-3]
    c1 = df.iloc[-2]
    c2 = df.iloc[-1]
    t0, t1, t2 = dates[-3], dates[-2], dates[-1]

    def _metrics(row):
        o, h, l, c = float(row["Open"]), float(row["High"]), float(row["Low"]), float(row["Close"])
        rng = max(h - l, 1e-6)
        body = abs(c - o)
        u_wick = h - max(o, c)
        l_wick = min(o, c) - l
        return o, h, l, c, rng, body, u_wick, l_wick

    o0, h0, l0, cl0, r0, b0, uw0, lw0 = _metrics(c0)
    o1, h1, l1, cl1, r1, b1, uw1, lw1 = _metrics(c1)
    o2, h2, l2, cl2, r2, b2, uw2, lw2 = _metrics(c2)

    avg_body = float((df["Close"] - df["Open"]).abs().tail(10).mean())
    ma20 = float(df["Close"].rolling(20).mean().iloc[-1]) if len(df) >= 20 else cl2
    is_downtrend = cl2 < ma20
    is_uptrend = cl2 > ma20

    def _add_candle_pat(pid, name, bias, t_start, t_end, hi_box, lo_box, score=76):
        col = "#4af6c3" if bias == "BULL" else ("#ff433d" if bias == "BEAR" else "#fb8b1e")
        prims = [
            {"type": "zone", "p1": {"time": t_start, "price": hi_box}, "p2": {"time": t_end, "price": lo_box}, "color": col},
            {"type": "tag", "time": t_end, "price": lo_box if bias == "BULL" else hi_box, "text": name, "pos": "below" if bias == "BULL" else "above", "color": col},
        ]
        patterns.append(_make_pattern_obj(pid, name, "CANDLESTICK", bias, "CONFIRMED", score, "HIGH" if score >= 75 else "MODERATE", t_start, t_end, None, lo_box if bias == "BULL" else hi_box, prims))

    # 24 & 25. Bullish / Bearish Engulfing
    if cl1 < o1 and cl2 > o2 and o2 <= cl1 and cl2 >= o1 and b2 > b1:
        _add_candle_pat("BULL_ENGULF", "Bullish Engulfing", "BULL", t1, t2, max(h1, h2), min(l1, l2), 84 if is_downtrend else 74)
    elif cl1 > o1 and cl2 < o2 and o2 >= cl1 and cl2 <= o1 and b2 > b1:
        _add_candle_pat("BEAR_ENGULF", "Bearish Engulfing", "BEAR", t1, t2, max(h1, h2), min(l1, l2), 84 if is_uptrend else 74)

    # 26 & 27. Hammer & Shooting Star
    if r2 >= 0.5 * atr_now and b2 > 0:
        if lw2 >= 2.0 * b2 and uw2 <= 0.5 * b2 and (min(o2, cl2) - l2) / r2 >= 0.60:
            _add_candle_pat("HAMMER", "Hammer", "BULL", t2, t2, h2, l2, 82 if is_downtrend else 70)
        elif uw2 >= 2.0 * b2 and lw2 <= 0.5 * b2 and (h2 - max(o2, cl2)) / r2 >= 0.60:
            _add_candle_pat("SHOOT_STAR", "Shooting Star", "BEAR", t2, t2, h2, l2, 82 if is_uptrend else 70)

    # 28 & 29. Morning Star & Evening Star (3-candle)
    if cl0 < o0 and b0 >= avg_body * 0.8 and b1 <= avg_body * 0.5 and cl2 > o2 and cl2 >= (o0 + cl0) / 2:
        _add_candle_pat("MORN_STAR", "Morning Star", "BULL", t0, t2, max(h0, h1, h2), min(l0, l1, l2), 86 if is_downtrend else 76)
    elif cl0 > o0 and b0 >= avg_body * 0.8 and b1 <= avg_body * 0.5 and cl2 < o2 and cl2 <= (o0 + cl0) / 2:
        _add_candle_pat("EVEN_STAR", "Evening Star", "BEAR", t0, t2, max(h0, h1, h2), min(l0, l1, l2), 86 if is_uptrend else 76)

    # 30 & 31. Three White Soldiers & Three Black Crows
    if cl0 > o0 and cl1 > o1 and cl2 > o2 and cl2 > cl1 > cl0 and min(b0, b1, b2) >= avg_body * 0.7:
        _add_candle_pat("3_SOLDIERS", "Three White Soldiers", "BULL", t0, t2, h2, l0, 85)
    elif cl0 < o0 and cl1 < o1 and cl2 < o2 and cl2 < cl1 < cl0 and min(b0, b1, b2) >= avg_body * 0.7:
        _add_candle_pat("3_CROWS", "Three Black Crows", "BEAR", t0, t2, h0, l2, 85)

    # 32 & 33. Inside Bar & Outside Bar
    if h2 < h1 and l2 > l1:
        _add_candle_pat("INSIDE_BAR", "Inside Bar", "NEUTRAL", t1, t2, h1, l1, 75)
    elif h2 > h1 and l2 < l1:
        bias_out = "BULL" if cl2 > o2 else "BEAR"
        _add_candle_pat("OUTSIDE_BAR", "Outside Bar", bias_out, t1, t2, h2, l2, 78)

    # 34. Doji (Standard, Dragonfly, Gravestone, Long-Legged)
    if r2 >= 0.4 * atr_now and (b2 / r2) <= 0.10:
        if lw2 >= 0.65 * r2 and uw2 <= 0.15 * r2:
            _add_candle_pat("DOJI_DRAGON", "Dragonfly Doji", "BULL", t2, t2, h2, l2, 78 if is_downtrend else 70)
        elif uw2 >= 0.65 * r2 and lw2 <= 0.15 * r2:
            _add_candle_pat("DOJI_GRAVE", "Gravestone Doji", "BEAR", t2, t2, h2, l2, 78 if is_uptrend else 70)
        elif uw2 >= 0.35 * r2 and lw2 >= 0.35 * r2:
            _add_candle_pat("DOJI_LONG", "Long-Legged Doji", "NEUTRAL", t2, t2, h2, l2, 72)
        else:
            _add_candle_pat("DOJI", "Doji", "NEUTRAL", t2, t2, h2, l2, 70)

    # 35. Tweezer Top & Tweezer Bottom
    if abs(h2 - h1) <= 0.15 * atr_now and cl1 > o1 and cl2 < o2:
        _add_candle_pat("TWEEZER_TOP", "Tweezer Top", "BEAR", t1, t2, max(h1, h2), min(l1, l2), 80 if is_uptrend else 72)
    elif abs(l2 - l1) <= 0.15 * atr_now and cl1 < o1 and cl2 > o2:
        _add_candle_pat("TWEEZER_BOT", "Tweezer Bottom", "BULL", t1, t2, max(h1, h2), min(l1, l2), 80 if is_downtrend else 72)

    return patterns


def compute_auto_fib_and_patterns(df):
    """
    Entry point utama untuk menghitung:
      1. Auto-Fibonacci (swing high/low mayor terbaru dalam 65 bar)
      2. Seluruh 35 Chart & Candlestick Patterns beserta confidence score & primitives
    """
    if len(df) < 25:
        return {"fibo": None, "patterns": [], "primary_pattern": ""}

    atr_s = _calc_atr(df, period=14)
    atr_now = float(atr_s.iloc[-1]) if pd.notna(atr_s.iloc[-1]) else float((df["High"] - df["Low"]).mean())
    atr_now = max(atr_now, 1e-6)

    vol_ma20 = df["Volume"].rolling(20).mean().iloc[-1]
    vol_ratio = float(df["Volume"].iloc[-1] / vol_ma20) if pd.notna(vol_ma20) and vol_ma20 > 0 else 1.0

    # 1. Auto-Fibonacci
    sub_f = df.tail(65)
    hi_idx = sub_f["High"].idxmax()
    lo_idx = sub_f["Low"].idxmin()
    hi_val = round(float(sub_f.loc[hi_idx, "High"]), 2)
    lo_val = round(float(sub_f.loc[lo_idx, "Low"]), 2)

    fibo_obj = None
    if hi_val > lo_val and hi_idx != lo_idx:
        is_up = lo_idx < hi_idx
        fibo_obj = {
            "direction": "UP_RETRACE" if is_up else "DOWN_RETRACE",
            "p1": {"time": hi_idx.strftime("%Y-%m-%d"), "price": hi_val} if is_up else {"time": lo_idx.strftime("%Y-%m-%d"), "price": lo_val},
            "p2": {"time": lo_idx.strftime("%Y-%m-%d"), "price": lo_val} if is_up else {"time": hi_idx.strftime("%Y-%m-%d"), "price": hi_val},
        }

    # 2. Structural + Candlestick Patterns
    pivots = _extract_pivots(df.tail(140), atr_s.tail(140), left=4, right=4, min_dist_atr=0.5)
    struct_pats = _detect_structural_patterns(df.tail(140), pivots, atr_now, vol_ratio)
    candle_pats = _detect_candlestick_patterns(df, atr_now)

    all_pats = struct_pats + candle_pats
    # Urutkan: Structural patterns & Confidence tertinggi di depan
    all_pats.sort(key=lambda x: (0 if x["category"] != "CANDLESTICK" else 1, -x["confidence"]))

    # Ambil maksimal 2 pola teratas agar chart tidak bertumpuk penuh garis
    selected_pats = all_pats[:2]
    primary_label = f"{selected_pats[0]['name']} (fit {selected_pats[0]['confidence']}/100)" if selected_pats else ""

    return {
        "fibo": fibo_obj,
        "patterns": selected_pats,
        "primary_pattern": primary_label,
    }

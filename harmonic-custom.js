/* ==========================================================================
   GOZI TERMINAL - CLEAN & DEEP AUTO-HARMONIC ENGINE (SINGLE-SOURCE RENDERER)
   ========================================================================== */
(function () {
  const STORAGE_KEY = "gozi_custom_harmonic_cfg_v4";

  const defaultSettings = {
    bullColor: "#4af6c3",
    bearColor: "#ff433d",
    przColor: "#fb8b1e",
    fiboColor: "#94a3b8",
    crabFiboColor: "#f59e0b",
    latestOnly: true,
    minScore: 75,
    swingStrength: 3,
  };

  let customSettings = { ...defaultSettings };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && typeof saved === "object") {
      customSettings = { ...defaultSettings, ...saved };
    }
  } catch (e) {}

  function triggerOverlayRedraw() {
    if (typeof indConfig !== "undefined" && indConfig.autoHarmonic) {
      indConfig.autoHarmonic.bullColor = customSettings.bullColor;
      indConfig.autoHarmonic.bearColor = customSettings.bearColor;
      indConfig.autoHarmonic.przColor = customSettings.przColor;
    }
    if (typeof renderAutoAndDivergenceOverlays === "function") {
      renderAutoAndDivergenceOverlays();
    } else if (typeof renderOverlays === "function") {
      renderOverlays();
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customSettings));
    } catch (e) {}
    triggerOverlayRedraw();
  }

  function snapIdxTick(price) {
    let tick = 25;
    if (price < 200) tick = 1;
    else if (price < 500) tick = 2;
    else if (price < 2000) tick = 5;
    else if (price < 5000) tick = 10;
    return Math.round(Math.round(price / tick) * tick * 100) / 100;
  }

  function computeATR(candles, period = 14) {
    const atr = new Array(candles.length).fill(0);
    if (!candles.length) return atr;
    let sum = 0;
    for (let i = 0; i < candles.length; i++) {
      const h = candles[i].high;
      const l = candles[i].low;
      const prevC = i > 0 ? candles[i - 1].close : candles[i].open;
      const tr = Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC));
      if (i < period) {
        sum += tr;
        atr[i] = sum / (i + 1);
      } else {
        atr[i] = (atr[i - 1] * (period - 1) + tr) / period;
      }
    }
    return atr;
  }

  function extractStructuralPivots(sub, strength) {
    const n = sub.length;
    const atr = computeATR(sub, 14);
    const raw = [];

    for (let i = strength; i < n - strength; i++) {
      const h = sub[i].high;
      const l = sub[i].low;
      let isHigh = true;
      let isLow = true;

      for (let k = 1; k <= strength; k++) {
        if (sub[i - k].high > h || sub[i + k].high >= h) isHigh = false;
        if (sub[i - k].low < l || sub[i + k].low <= l) isLow = false;
      }

      if (isHigh) raw.push({ kind: "H", idx: i, time: sub[i].time, price: h });
      if (isLow) raw.push({ kind: "L", idx: i, time: sub[i].time, price: l });
    }

    const pivots = [];
    for (const p of raw) {
      if (!pivots.length) {
        pivots.push(p);
        continue;
      }
      const last = pivots[pivots.length - 1];
      if (p.kind === last.kind) {
        if ((p.kind === "H" && p.price > last.price) || (p.kind === "L" && p.price < last.price)) {
          pivots[pivots.length - 1] = p;
        }
      } else {
        const move = Math.abs(p.price - last.price);
        const minMove = (atr[p.idx] || 0) * 0.9;
        if (move >= minMove || p.idx - last.idx >= strength + 2) {
          pivots.push(p);
        }
      }
    }
    return pivots;
  }

  function calcHarmonicScore(pairs) {
    let totalPenalty = 0;
    for (const [actual, ideal, tol] of pairs) {
      const err = Math.abs(actual - ideal) / tol;
      totalPenalty += Math.min(1, err) * (26 / pairs.length);
    }
    return Math.max(70, Math.min(99, Math.round(100 - totalPenalty)));
  }

  function computeClientCustomHarmonics(candles) {
    if (!Array.isArray(candles) || candles.length < 30) return [];
    const sub = candles.slice(-280);
    const n = sub.length;
    const strength = Math.max(2, Math.min(5, Number(customSettings.swingStrength) || 3));
    const pivots = extractStructuralPivots(sub, strength);

    if (pivots.length < 4) return [];
    const out = [];
    const lastBar = sub[n - 1];
    const lastTime = lastBar.time;
    const lastClose = lastBar.close;

    for (let i = Math.max(0, pivots.length - 14); i < pivots.length - 3; i++) {
      const [X, A, B, C] = pivots.slice(i, i + 4);
      if (n - 1 - C.idx > 40 || C.idx - X.idx < 6) continue;

      const isBull = X.kind === "L" && A.kind === "H" && B.kind === "L" && C.kind === "H";
      const isBear = X.kind === "H" && A.kind === "L" && B.kind === "H" && C.kind === "L";
      if (!isBull && !isBear) continue;

      const xa = Math.abs(A.price - X.price);
      const ab = Math.abs(B.price - A.price);
      const bc = Math.abs(C.price - B.price);
      const xc = Math.abs(C.price - X.price);
      if (Math.min(xa, ab, bc) <= 0) continue;

      const ab_xa = ab / xa;
      const bc_ab = bc / ab;
      const xc_xa = xc / xa;
      const sign = isBull ? 1 : -1;

      const fibo_guides = [
        { ratio: "0.618 XA", price: snapIdxTick(A.price - sign * 0.618 * xa), style: "thin" },
      ];

      let type = null;
      let name = null;
      let score = 75;
      const prz_list = [];

      if (ab_xa >= 1.1 && ab_xa <= 1.65 && xc_xa >= 0.85 && xc_xa <= 1.15) {
        type = "SHARK";
        name = "Shark";
        score = calcHarmonicScore([
          [ab_xa, 1.35, 0.3],
          [xc_xa, 1.0, 0.15],
        ]);
        const d1 = snapIdxTick(A.price - sign * 0.886 * xa);
        const d2 = snapIdxTick(A.price - sign * 1.13 * xa);
        prz_list.push({
          label: "PRZ SHARK",
          low: Math.min(d1, d2),
          high: Math.max(d1, d2),
          center: snapIdxTick((d1 + d2) / 2),
        });
      } else if (
        ab_xa >= 0.36 &&
        ab_xa <= 0.65 &&
        ((isBull && C.price > A.price) || (!isBull && C.price < A.price)) &&
        xc_xa >= 1.1 &&
        xc_xa <= 1.45
      ) {
        type = "CYPHER";
        name = "Cypher";
        score = calcHarmonicScore([
          [ab_xa, 0.5, 0.15],
          [xc_xa, 1.272, 0.18],
        ]);
        const d = snapIdxTick(C.price - sign * 0.786 * xc);
        prz_list.push({ label: "PRZ CYPHER (0.786)", low: d, high: d, center: d });
      } else {
        const bOk = isBull ? B.price > X.price : B.price < X.price;
        const cOk = isBull ? C.price < A.price : C.price > A.price;
        if (!bOk || !cOk || bc_ab < 0.38 || bc_ab > 0.886) continue;

        if (ab_xa >= 0.382 && ab_xa < 0.6) {
          type = "BAT_CRAB";
          name = "Bat / Crab";
          score = calcHarmonicScore([
            [ab_xa, 0.5, 0.12],
            [bc_ab, 0.618, 0.27],
          ]);
          const dBat = snapIdxTick(A.price - sign * 0.886 * xa);
          const dCrab = snapIdxTick(A.price - sign * 1.618 * xa);
          fibo_guides.push({
            ratio: "1.272 XA",
            price: snapIdxTick(A.price - sign * 1.272 * xa),
            style: "thin_crab",
          });
          prz_list.push({ label: "PRZ 1: BAT (0.886)", low: dBat, high: dBat, center: dBat });
          prz_list.push({ label: "PRZ 2: CRAB (1.618)", low: dCrab, high: dCrab, center: dCrab });
        } else if (ab_xa >= 0.6 && ab_xa < 0.68) {
          type = "GARTLEY";
          name = "Gartley";
          score = calcHarmonicScore([
            [ab_xa, 0.618, 0.06],
            [bc_ab, 0.618, 0.27],
          ]);
          const d = snapIdxTick(A.price - sign * 0.786 * xa);
          prz_list.push({ label: "PRZ GARTLEY (0.786)", low: d, high: d, center: d });
        } else if (ab_xa >= 0.68 && ab_xa < 0.83) {
          type = "BUTTERFLY";
          name = "Butterfly";
          score = calcHarmonicScore([
            [ab_xa, 0.786, 0.08],
            [bc_ab, 0.618, 0.27],
          ]);
          const d1 = snapIdxTick(A.price - sign * 1.272 * xa);
          const d2 = snapIdxTick(A.price - sign * 1.618 * xa);
          fibo_guides.push({ ratio: "1.272 XA", price: d1, style: "thin" });
          prz_list.push({
            label: "PRZ BUTTERFLY",
            low: Math.min(d1, d2),
            high: Math.max(d1, d2),
            center: snapIdxTick((d1 + d2) / 2),
          });
        } else if (ab_xa >= 0.83 && ab_xa <= 0.92) {
          type = "DEEP_CRAB";
          name = "Deep Crab";
          score = calcHarmonicScore([
            [ab_xa, 0.886, 0.06],
            [bc_ab, 0.618, 0.27],
          ]);
          const d = snapIdxTick(A.price - sign * 1.618 * xa);
          fibo_guides.push({
            ratio: "1.272 XA",
            price: snapIdxTick(A.price - sign * 1.272 * xa),
            style: "thin_crab",
          });
          prz_list.push({ label: "PRZ DEEP CRAB (1.618)", low: d, high: d, center: d });
        } else {
          continue;
        }
      }

      if (score < (Number(customSettings.minScore) || 70)) continue;

      const afterC = sub.slice(C.idx + 1);
      const deepestPrz = prz_list[prz_list.length - 1].center;
      const primaryPrz = prz_list[0].center;
      const slLimit = deepestPrz - sign * 0.22 * xa;

      const invalidated = isBull
        ? afterC.some((bar) => bar.close < slLimit)
        : afterC.some((bar) => bar.close > slLimit);
      if (invalidated) continue;

      const cViolatedBeforePrz = isBull
        ? afterC.some((bar) => bar.close > C.price)
        : afterC.some((bar) => bar.close < C.price);
      if (cViolatedBeforePrz) continue;

      const bBroken = isBull
        ? afterC.some((bar) => bar.low < B.price)
        : afterC.some((bar) => bar.high > B.price);

      const touchedPrz = isBull
        ? afterC.some((bar) => bar.low <= primaryPrz * 1.005)
        : afterC.some((bar) => bar.high >= primaryPrz * 0.995);

      const legCd = Math.abs(C.price - primaryPrz);
      const tp1 = snapIdxTick(primaryPrz + sign * 0.25 * legCd);
      const tp2 = snapIdxTick(primaryPrz + sign * 0.50 * legCd);
      const tp3 = snapIdxTick(primaryPrz + sign * 0.75 * legCd);
      const tp4 = snapIdxTick(C.price);

      let lifecycleState = "FORMING";
      if (touchedPrz) {
        const hitTp2 = isBull ? lastClose >= tp2 : lastClose <= tp2;
        lifecycleState = hitTp2 ? "TP_HIT" : "IN_PRZ";
      } else if (bBroken) {
        lifecycleState = "B_BROKEN";
      }

      out.push({
        type,
        name: `${isBull ? "Bullish" : "Bearish"} ${name}`,
        direction: isBull ? "BULLISH" : "BEARISH",
        state: lifecycleState,
        score,
        b_broken: bBroken,
        touched_prz: touchedPrz,
        b_level: snapIdxTick(B.price),
        c_idx: C.idx,
        fibo_guides,
        prz: prz_list[0],
        prz_list,
        pivot_seq: [
          { label: "X", time: X.time, price: snapIdxTick(X.price), is_projected: false },
          { label: "A", time: A.time, price: snapIdxTick(A.price), is_projected: false },
          { label: "B", time: B.time, price: snapIdxTick(B.price), is_projected: false },
          { label: "C", time: C.time, price: snapIdxTick(C.price), is_projected: false },
          { label: "D (PRZ)", time: lastTime, price: primaryPrz, is_projected: true },
        ],
        levels: {
          entry: primaryPrz,
          sl: snapIdxTick(slLimit),
          tp1,
          tp2,
          tp3,
          tp4,
        },
      });
    }

    return customSettings.latestOnly ? out.slice(-1) : out.slice(-2);
  }

  window.computeClientHarmonics = function (candles) {
    return computeClientCustomHarmonics(candles);
  };

  function createSvgEl(tag, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  // Helper label dengan pill background gelap agar tulisan selalu terbaca tajam
  function createPillLabel(x, y, text, textColor, borderColor) {
    const g = createSvgEl("g", {});
    const approxW = text.length * 6.1 + 8;
    g.appendChild(
      createSvgEl("rect", {
        x: x,
        y: y - 10,
        width: approxW,
        height: 13,
        rx: 2,
        fill: "rgba(11, 15, 22, 0.88)",
        stroke: borderColor || "rgba(255,255,255,0.12)",
        "stroke-width": 0.7,
      })
    );
    const t = createSvgEl("text", {
      x: x + 4,
      y: y,
      fill: textColor,
      "font-family": "monospace",
      "font-size": 10,
      "font-weight": "bold",
    });
    t.textContent = text;
    g.appendChild(t);
    return g;
  }

  // SVG Native Renderer dengan Anti-Collision Layout
  window.drawCustomHarmonicExtras = function (targetSvgOrCtx, hm, pts, timeToLogicalIdx, mainChart, candleSeries) {
    const svg =
      targetSvgOrCtx && typeof targetSvgOrCtx.appendChild === "function"
        ? targetSvgOrCtx
        : document.getElementById("autoOverlaySvg");

    if (!svg || !hm || !Array.isArray(pts) || pts.length < 4 || !candleSeries) return;

    // Bersihkan PRZ bawaan index.html yang dobel di dalam SVG agar tidak bertumpuk
    svg.querySelectorAll("rect").forEach((r) => {
      if (!r.closest(".custom-harmonic-extras")) {
        const stroke = (r.getAttribute("stroke") || "").toLowerCase();
        if (stroke.includes("fb8b1e") || stroke.includes("f59e0b") || stroke.includes("orange")) {
          r.style.display = "none";
        }
      }
    });
    svg.querySelectorAll("text").forEach((t) => {
      if (!t.closest(".custom-harmonic-extras")) {
        const txt = t.textContent || "";
        if (txt.startsWith("PRZ ") || txt.startsWith("SL ")) {
          t.style.display = "none";
        }
      }
    });

    const batchIdx = svg.querySelectorAll(".custom-harmonic-extras").length;
    const isBull = hm.direction === "BULLISH";
    const mainCol = isBull ? customSettings.bullColor : customSettings.bearColor;
    const przCol = customSettings.przColor;
    const xStart = pts[0].x;
    const xC = pts[pts.length - 2].x;
    const xLast = pts[pts.length - 1].x;
    const xEnd = xLast + 45 + batchIdx * 125;

    const grp = createSvgEl("g", { class: "custom-harmonic-extras" });

    // 1. Garis Fibo Tipis (label ditaruh di KIRI garis supaya tidak tabrakan dengan TP di kanan)
    (hm.fibo_guides || []).forEach((fg) => {
      const yF = candleSeries.priceToCoordinate(fg.price);
      if (yF === null || yF === undefined || Number.isNaN(yF)) return;
      const strokeCol = fg.style === "thin_crab" ? customSettings.crabFiboColor : customSettings.fiboColor;

      grp.appendChild(
        createSvgEl("line", {
          x1: xStart,
          y1: yF,
          x2: xLast + 15,
          y2: yF,
          stroke: strokeCol,
          "stroke-width": 1,
          "stroke-dasharray": "3 4",
          opacity: 0.7,
        })
      );

      grp.appendChild(
        createPillLabel(xStart, yF - 3, `${fg.ratio} (${fg.price})`, strokeCol, "transparent")
      );
    });

    // 2. Dual PRZ Zones (Bat 0.886 + Crab 1.618) dengan Pill Badge rapi
    const przList =
      Array.isArray(hm.prz_list) && hm.prz_list.length ? hm.prz_list : hm.prz ? [hm.prz] : [];

    przList.forEach((z, idx) => {
      const yTop = candleSeries.priceToCoordinate(z.high);
      const yBot = candleSeries.priceToCoordinate(z.low);
      if (yTop === null || yBot === null || Number.isNaN(yTop) || Number.isNaN(yBot)) return;

      const boxH = Math.max(8, Math.abs(yBot - yTop));
      const topY = Math.min(yTop, yBot) - (Math.abs(yBot - yTop) < 8 ? 4 : 0);
      const boxW = Math.max(30, xLast + 25 - xC);

      grp.appendChild(
        createSvgEl("rect", {
          x: xC,
          y: topY,
          width: boxW,
          height: boxH,
          fill: idx === 0 ? "rgba(251, 139, 30, 0.16)" : "rgba(245, 158, 11, 0.12)",
          stroke: przCol,
          "stroke-width": 1.1,
          "stroke-dasharray": hm.b_broken ? "none" : "4 3",
          rx: 2,
        })
      );

      const statusTag =
        hm.state === "TP_HIT"
          ? "TP HIT"
          : hm.state === "IN_PRZ"
          ? "IN PRZ"
          : hm.b_broken
          ? "B BROKEN"
          : "WAIT B";

      grp.appendChild(
        createPillLabel(
          xC + 4,
          topY - 3,
          `${z.label}: ${z.center} [${statusTag}]`,
          przCol,
          "rgba(251, 139, 30, 0.45)"
        )
      );
    });

    // 3. Target TP berbasis Leg C (25%, 50%, 75%, 100%) di kolom kanan
    if (hm.levels) {
      const tps = [
        { key: "tp1", pct: "25%" },
        { key: "tp2", pct: "50%" },
        { key: "tp3", pct: "75%" },
        { key: "tp4", pct: "100% (C)" },
      ];
      tps.forEach((t) => {
        const val = hm.levels[t.key];
        if (!val) return;
        const yT = candleSeries.priceToCoordinate(val);
        if (yT === null || yT === undefined || Number.isNaN(yT)) return;

        grp.appendChild(
          createSvgEl("line", {
            x1: xLast,
            y1: yT,
            x2: xEnd,
            y2: yT,
            stroke: mainCol,
            "stroke-width": 1,
            "stroke-dasharray": "2 3",
            opacity: 0.85,
          })
        );

        grp.appendChild(
          createPillLabel(xEnd + 4, yT + 3, `TP ${t.pct}: ${val}`, mainCol, "rgba(255,255,255,0.1)")
        );
      });
    }

    svg.appendChild(grp);
  };

  // AUTO-PATCHER:
  // Memastikan `renderAutoAndDivergenceOverlays` memakai engine baru & selalu menyaring 1 Terakhir
  function patchIndexHarmonicCall() {
    if (typeof window.renderAutoAndDivergenceOverlays !== "function") return;
    let src = window.renderAutoAndDivergenceOverlays.toString();
    if (src.includes("__goziResolveHarmonics")) return;

    window.__goziResolveHarmonics = function (jsonHarmonics, candles) {
      // Selalu prioritaskan engine client terbaru agar score & dual-PRZ terhitung konsisten
      let list =
        Array.isArray(candles) && candles.length >= 30
          ? computeClientCustomHarmonics(candles)
          : Array.isArray(jsonHarmonics)
          ? jsonHarmonics.map((h) => ({ ...h, score: h.score ?? 82 }))
          : [];

      if (customSettings.latestOnly && list.length > 1) {
        list = list.slice(-1);
      }
      return list;
    };

    src = src.replace(/drawCustomHarmonicExtras\(\s*ctx\s*,/g, "drawCustomHarmonicExtras(autoSvg,");

    // Ganti sumber array harmonics di dalam renderAutoAndDivergenceOverlays
    src = src.replace(
      /(const|let|var)\s+harmonics\s*=\s*[^;]+;/,
      "$1 harmonics = window.__goziResolveHarmonics(typeof chartData !== 'undefined' ? chartData?.harmonics : null, typeof candles !== 'undefined' ? candles : (typeof currentCandles !== 'undefined' ? currentCandles : []));"
    );

    try {
      window.renderAutoAndDivergenceOverlays = new Function("return (" + src + ")")();
      triggerOverlayRedraw();
    } catch (err) {
      console.warn("[Gozi Harmonic] Auto-patch fallback:", err);
    }
  }

  // UI Floating Widget
  function injectHarmonicColorWidget() {
    if (document.getElementById("gozi-harmonic-palette")) return;
    const box = document.createElement("div");
    box.id = "gozi-harmonic-palette";
    box.style.cssText = `
      position: fixed; bottom: 14px; right: 14px; z-index: 9999;
      background: rgba(13, 17, 23, 0.95); border: 1px solid #30363d;
      border-radius: 6px; padding: 7px 11px; font-family: monospace;
      font-size: 11px; color: #e6edf3; display: none; gap: 9px;
      align-items: center; flex-wrap: wrap; box-shadow: 0 4px 16px rgba(0,0,0,0.55);
    `;
    box.innerHTML = `
      <span style="color:#8b949e;font-weight:bold;">HARMONIC:</span>
      <label style="display:flex;align-items:center;gap:5px;cursor:pointer;background:#161b22;border:1px solid #30363d;padding:2px 7px;border-radius:4px;color:#58a6ff;font-weight:bold;" title="Centang untuk hanya menampilkan 1 pola harmonic terbaru">
        <input type="checkbox" id="hm-only-latest" ${customSettings.latestOnly ? "checked" : ""} style="cursor:pointer;accent-color:#fb8b1e;">
        1 Terakhir
      </label>
      <label style="display:flex;align-items:center;gap:4px;color:#8b949e;" title="Sensitivitas Swing Pivot">
        Swing
        <select id="hm-swing-str" style="background:#161b22;color:#e6edf3;border:1px solid #30363d;border-radius:4px;padding:1px 4px;font-size:10px;cursor:pointer;">
          <option value="2" ${customSettings.swingStrength == 2 ? "selected" : ""}>Halus (2)</option>
          <option value="3" ${customSettings.swingStrength == 3 ? "selected" : ""}>Normal (3)</option>
          <option value="4" ${customSettings.swingStrength == 4 ? "selected" : ""}>Major (4)</option>
        </select>
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        Bull <input type="color" id="hm-col-bull" value="${customSettings.bullColor}" style="width:18px;height:16px;border:none;background:none;cursor:pointer;">
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        Bear <input type="color" id="hm-col-bear" value="${customSettings.bearColor}" style="width:18px;height:16px;border:none;background:none;cursor:pointer;">
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        PRZ <input type="color" id="hm-col-prz" value="${customSettings.przColor}" style="width:18px;height:16px;border:none;background:none;cursor:pointer;">
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        Fibo <input type="color" id="hm-col-fibo" value="${customSettings.fiboColor}" style="width:18px;height:16px;border:none;background:none;cursor:pointer;">
      </label>
      <button id="hm-col-reset" title="Reset Pengaturan" style="background:#21262d;color:#c9d1d9;border:1px solid #30363d;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:10px;">Reset</button>
    `;
    document.body.appendChild(box);

    document.getElementById("hm-only-latest").addEventListener("change", (e) => {
      customSettings.latestOnly = e.target.checked;
      saveSettings();
    });

    document.getElementById("hm-swing-str").addEventListener("change", (e) => {
      customSettings.swingStrength = Number(e.target.value) || 3;
      saveSettings();
    });

    document.getElementById("hm-col-bull").addEventListener("input", (e) => {
      customSettings.bullColor = e.target.value;
      saveSettings();
    });
    document.getElementById("hm-col-bear").addEventListener("input", (e) => {
      customSettings.bearColor = e.target.value;
      saveSettings();
    });
    document.getElementById("hm-col-prz").addEventListener("input", (e) => {
      customSettings.przColor = e.target.value;
      saveSettings();
    });
    document.getElementById("hm-col-fibo").addEventListener("input", (e) => {
      customSettings.fiboColor = e.target.value;
      saveSettings();
    });
    document.getElementById("hm-col-reset").addEventListener("click", () => {
      customSettings = { ...defaultSettings };
      document.getElementById("hm-only-latest").checked = customSettings.latestOnly;
      document.getElementById("hm-swing-str").value = String(customSettings.swingStrength);
      document.getElementById("hm-col-bull").value = customSettings.bullColor;
      document.getElementById("hm-col-bear").value = customSettings.bearColor;
      document.getElementById("hm-col-prz").value = customSettings.przColor;
      document.getElementById("hm-col-fibo").value = customSettings.fiboColor;
      saveSettings();
    });

    setInterval(() => {
      const active = typeof isIndShown === "function" && isIndShown("autoHarmonic");
      box.style.display = active ? "flex" : "none";
    }, 500);
  }

function syncTimeframeButtons() {
    // 1. Ambil timeframe aktif dari badge pane di chart (misal badge "1W" di samping BBCA)
    let activeTf = "";
    const paneBadges = document.querySelectorAll(".pane-tf, .tf-badge, [class*='pane'] span, [class*='header'] span");
    for (const el of paneBadges) {
      const val = el.textContent.trim().toLowerCase();
      if (val === "1d" || val === "1w" || val === "1m") {
        activeTf = val;
        break;
      }
    }

    // 2. Fallback ke variabel global jika ada
    if (!activeTf) {
      activeTf = (
        (typeof currentTF !== "undefined" && currentTF) ||
        (typeof activeTF !== "undefined" && activeTF) ||
        (typeof panes !== "undefined" && panes[0]?.tf) ||
        "1d"
      ).toLowerCase();
    }

    // 3. Sinkronkan warna highlight tombol 1D / 1W / 1M
    document.querySelectorAll("button").forEach((btn) => {
      const txt = btn.textContent.trim().toLowerCase();
      if (txt === "1d" || txt === "1w" || txt === "1m") {
        const isMatch = txt === activeTf;
        btn.classList.toggle("active", isMatch);
        btn.style.background = isMatch ? "#fb8b1e" : "";
        btn.style.color = isMatch ? "#000000" : "";
        btn.style.fontWeight = isMatch ? "bold" : "";
      }
    });
  }

  function boot() {
    patchIndexHarmonicCall();
    injectHarmonicColorWidget();
    triggerOverlayRedraw();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  setInterval(syncTimeframeButtons, 300);
})();

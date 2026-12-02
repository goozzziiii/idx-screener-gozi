/* ==========================================================================
   GOZI TERMINAL - CUSTOM HARMONIC PROJECTION & DUAL-PRZ ENGINE
   ========================================================================== */
(function () {
  const STORAGE_KEY = "gozi_custom_harmonic_colors_v1";

  const defaultColors = {
    bullColor: "#4af6c3",
    bearColor: "#ff433d",
    przColor: "#fb8b1e",
    fiboColor: "#94a3b8",
    crabFiboColor: "#f59e0b",
  };

  let customColors = { ...defaultColors };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && typeof saved === "object") {
      customColors = { ...defaultColors, ...saved };
    }
  } catch (e) {}

  function saveColors() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customColors));
    } catch (e) {}
    if (typeof indConfig !== "undefined" && indConfig.autoHarmonic) {
      indConfig.autoHarmonic.bullColor = customColors.bullColor;
      indConfig.autoHarmonic.bearColor = customColors.bearColor;
      indConfig.autoHarmonic.przColor = customColors.przColor;
    }
    if (typeof renderOverlayCanvas === "function") renderOverlayCanvas();
    else if (typeof drawOverlays === "function") drawOverlays();
  }

  function snapIdxTick(price) {
    let tick = 25;
    if (price < 200) tick = 1;
    else if (price < 500) tick = 2;
    else if (price < 2000) tick = 5;
    else if (price < 5000) tick = 10;
    return Math.round(Math.round(price / tick) * tick * 100) / 100;
  }

  // Client-side fallback jika JSON chart belum di-update GitHub Actions
  function computeClientCustomHarmonics(candles) {
    if (!Array.isArray(candles) || candles.length < 25) return [];
    const sub = candles.slice(-260);
    const n = sub.length;

    // 3-candle fractal swing
    const raw = [];
    for (let i = 1; i < n - 1; i++) {
      const h = sub[i].high;
      const l = sub[i].low;
      if (h >= sub[i - 1].high && h > sub[i + 1].high) {
        raw.push({ kind: "H", idx: i, time: sub[i].time, price: h });
      }
      if (l <= sub[i - 1].low && l < sub[i + 1].low) {
        raw.push({ kind: "L", idx: i, time: sub[i].time, price: l });
      }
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
        pivots.push(p);
      }
    }

    if (pivots.length < 4) return [];
    const out = [];
    const lastTime = sub[n - 1].time;
    const lastClose = sub[n - 1].close;

    for (let i = Math.max(0, pivots.length - 16); i < pivots.length - 3; i++) {
      const [X, A, B, C] = pivots.slice(i, i + 4);
      if (n - 1 - C.idx > 35 || C.idx - X.idx < 4) continue;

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
      const prz_list = [];

      if (ab_xa >= 1.1 && ab_xa <= 1.65 && xc_xa >= 0.85 && xc_xa <= 1.15) {
        type = "SHARK";
        name = "Shark";
        const d1 = snapIdxTick(A.price - sign * 0.886 * xa);
        const d2 = snapIdxTick(A.price - sign * 1.13 * xa);
        prz_list.push({ label: "PRZ SHARK", low: Math.min(d1, d2), high: Math.max(d1, d2), center: snapIdxTick((d1 + d2) / 2) });
      } else if (ab_xa >= 0.36 && ab_xa <= 0.65 && ((isBull && C.price > A.price) || (!isBull && C.price < A.price)) && xc_xa >= 1.1 && xc_xa <= 1.45) {
        type = "CYPHER";
        name = "Cypher";
        const d = snapIdxTick(C.price - sign * 0.786 * xc);
        prz_list.push({ label: "PRZ CYPHER (0.786 XC)", low: d, high: d, center: d });
      } else {
        const bOk = isBull ? B.price > X.price : B.price < X.price;
        const cOk = isBull ? C.price < A.price : C.price > A.price;
        if (!bOk || !cOk || bc_ab < 0.38 || bc_ab > 0.886) continue;

        if (ab_xa >= 0.382 && ab_xa < 0.6) {
          type = "BAT_CRAB";
          name = "Bat / Crab";
          const dBat = snapIdxTick(A.price - sign * 0.886 * xa);
          const dCrab = snapIdxTick(A.price - sign * 1.618 * xa);
          fibo_guides.push({ ratio: "1.272 XA (Crab)", price: snapIdxTick(A.price - sign * 1.272 * xa), style: "thin_crab" });
          prz_list.push({ label: "PRZ 1: BAT (0.886)", low: dBat, high: dBat, center: dBat });
          prz_list.push({ label: "PRZ 2: CRAB (1.618)", low: dCrab, high: dCrab, center: dCrab });
        } else if (ab_xa >= 0.6 && ab_xa < 0.68) {
          type = "GARTLEY";
          name = "Gartley";
          const d = snapIdxTick(A.price - sign * 0.786 * xa);
          prz_list.push({ label: "PRZ GARTLEY (0.786)", low: d, high: d, center: d });
        } else if (ab_xa >= 0.68 && ab_xa < 0.83) {
          type = "BUTTERFLY";
          name = "Butterfly";
          const d1 = snapIdxTick(A.price - sign * 1.272 * xa);
          const d2 = snapIdxTick(A.price - sign * 1.618 * xa);
          fibo_guides.push({ ratio: "1.272 XA", price: d1, style: "thin" });
          prz_list.push({ label: "PRZ BUTTERFLY (1.272-1.618)", low: Math.min(d1, d2), high: Math.max(d1, d2), center: snapIdxTick((d1 + d2) / 2) });
        } else if (ab_xa >= 0.83 && ab_xa <= 0.92) {
          type = "DEEP_CRAB";
          name = "Deep Crab";
          const d = snapIdxTick(A.price - sign * 1.618 * xa);
          fibo_guides.push({ ratio: "1.272 XA (Crab)", price: snapIdxTick(A.price - sign * 1.272 * xa), style: "thin_crab" });
          prz_list.push({ label: "PRZ DEEP CRAB (1.618)", low: d, high: d, center: d });
        } else {
          continue;
        }
      }

      const afterC = sub.slice(C.idx + 1);
      const bBroken = isBull ? afterC.some(bar => bar.low < B.price) : afterC.some(bar => bar.high > B.price);
      const dRef = prz_list[0].center;
      const legCd = Math.abs(C.price - dRef);

      out.push({
        type,
        name: `${isBull ? "Bullish" : "Bearish"} ${name}`,
        direction: isBull ? "BULLISH" : "BEARISH",
        state: bBroken ? "PRZ_CONFIRMED" : "PROJECTED",
        b_broken: bBroken,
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
          { label: "D (PRZ)", time: lastTime, price: dRef, is_projected: true },
        ],
        levels: {
          entry: dRef,
          tp1: snapIdxTick(dRef + sign * 0.25 * legCd),
          tp2: snapIdxTick(dRef + sign * 0.50 * legCd),
          tp3: snapIdxTick(dRef + sign * 0.75 * legCd),
          tp4: snapIdxTick(C.price),
        },
      });
    }
    return out.slice(-4);
  }

  // Override global computeClientHarmonics agar otomatis pakai aturan baru
  window.computeClientHarmonics = function (candles) {
    return computeClientCustomHarmonics(candles);
  };

  // UI Floating Color Picker untuk Harmonic
  function injectHarmonicColorWidget() {
    if (document.getElementById("gozi-harmonic-palette")) return;
    const box = document.createElement("div");
    box.id = "gozi-harmonic-palette";
    box.style.cssText = `
      position: fixed; bottom: 14px; right: 14px; z-index: 9999;
      background: rgba(13, 17, 23, 0.94); border: 1px solid #30363d;
      border-radius: 6px; padding: 8px 10px; font-family: monospace;
      font-size: 11px; color: #e6edf3; display: none; gap: 10px;
      align-items: center; box-shadow: 0 4px 16px rgba(0,0,0,0.5);
    `;
    box.innerHTML = `
      <span style="color:#8b949e;font-weight:bold;">HARMONIC:</span>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        Bull <input type="color" id="hm-col-bull" value="${customColors.bullColor}" style="width:20px;height:18px;border:none;background:none;cursor:pointer;">
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        Bear <input type="color" id="hm-col-bear" value="${customColors.bearColor}" style="width:20px;height:18px;border:none;background:none;cursor:pointer;">
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        PRZ <input type="color" id="hm-col-prz" value="${customColors.przColor}" style="width:20px;height:18px;border:none;background:none;cursor:pointer;">
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        Fibo <input type="color" id="hm-col-fibo" value="${customColors.fiboColor}" style="width:20px;height:18px;border:none;background:none;cursor:pointer;">
      </label>
      <button id="hm-col-reset" title="Reset Warna" style="background:#21262d;color:#c9d1d9;border:1px solid #30363d;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:10px;">Reset</button>
    `;
    document.body.appendChild(box);

    document.getElementById("hm-col-bull").addEventListener("input", (e) => {
      customColors.bullColor = e.target.value;
      saveColors();
    });
    document.getElementById("hm-col-bear").addEventListener("input", (e) => {
      customColors.bearColor = e.target.value;
      saveColors();
    });
    document.getElementById("hm-col-prz").addEventListener("input", (e) => {
      customColors.przColor = e.target.value;
      saveColors();
    });
    document.getElementById("hm-col-fibo").addEventListener("input", (e) => {
      customColors.fiboColor = e.target.value;
      saveColors();
    });
    document.getElementById("hm-col-reset").addEventListener("click", () => {
      customColors = { ...defaultColors };
      document.getElementById("hm-col-bull").value = customColors.bullColor;
      document.getElementById("hm-col-bear").value = customColors.bearColor;
      document.getElementById("hm-col-prz").value = customColors.przColor;
      document.getElementById("hm-col-fibo").value = customColors.fiboColor;
      saveColors();
    });

    // Tampilkan color picker otomatis hanya saat indikator autoHarmonic sedang aktif
    setInterval(() => {
      const active = typeof isIndShown === "function" && isIndShown("autoHarmonic");
      box.style.display = active ? "flex" : "none";
    }, 500);
  }

  // Renderer tambahan untuk garis Fibo 0.618 / 1.272, Dual PRZ Bat+Crab, & TP 25/50/75/100%
  window.drawCustomHarmonicExtras = function (ctx, hm, pts, timeToLogicalIdx, mainChart, candleSeries) {
    if (!ctx || !hm || pts.length < 4) return;
    const isBull = hm.direction === "BULLISH";
    const mainCol = isBull ? customColors.bullColor : customColors.bearColor;
    const przCol = customColors.przColor;
    const xStart = pts[0].x;
    const xEnd = pts[pts.length - 1].x + 70;

    ctx.save();

    // 1. Garis Fibo Tipis (0.618 XA & 1.272 XA khusus Crab)
    (hm.fibo_guides || []).forEach((fg) => {
      const yF = candleSeries.priceToCoordinate(fg.price);
      if (yF === null) return;
      ctx.beginPath();
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = fg.style === "thin_crab" ? customColors.crabFiboColor : customColors.fiboColor;
      ctx.moveTo(xStart, yF);
      ctx.lineTo(xEnd, yF);
      ctx.stroke();

      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = "10px monospace";
      ctx.fillText(`${fg.ratio} (${fg.price})`, xEnd + 4, yF + 3);
    });

    // 2. Dual PRZ Zones (Bat 0.886 + Crab 1.618)
    const przList = Array.isArray(hm.prz_list) && hm.prz_list.length ? hm.prz_list : hm.prz ? [hm.prz] : [];
    przList.forEach((z, idx) => {
      const yTop = candleSeries.priceToCoordinate(z.high);
      const yBot = candleSeries.priceToCoordinate(z.low);
      if (yTop === null || yBot === null) return;
      const boxH = Math.max(4, Math.abs(yBot - yTop));
      const topY = Math.min(yTop, yBot);

      ctx.fillStyle = idx === 0 ? "rgba(251, 139, 30, 0.14)" : "rgba(245, 158, 11, 0.10)";
      ctx.fillRect(pts[pts.length - 2].x, topY, xEnd - pts[pts.length - 2].x, boxH);

      ctx.setLineDash(hm.b_broken ? [] : [4, 3]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = przCol;
      ctx.strokeRect(pts[pts.length - 2].x, topY, xEnd - pts[pts.length - 2].x, boxH);

      ctx.fillStyle = przCol;
      ctx.font = "bold 10px monospace";
      const statusTag = hm.b_broken ? "CONFIRMED" : "WAIT BREAK B";
      ctx.fillText(`${z.label} [${statusTag}]`, pts[pts.length - 2].x + 4, topY - 4);
    });

    // 3. Target TP berbasis Leg C (25%, 50%, 75%, 100%)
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
        if (yT === null) return;
        ctx.beginPath();
        ctx.setLineDash([2, 3]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = mainCol;
        ctx.moveTo(pts[pts.length - 1].x, yT);
        ctx.lineTo(xEnd, yT);
        ctx.stroke();

        ctx.fillStyle = mainCol;
        ctx.font = "10px monospace";
        ctx.fillText(`TP ${t.pct}: ${val}`, xEnd + 4, yT + 3);
      });
    }

    ctx.restore();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", injectHarmonicColorWidget);
  } else {
    injectHarmonicColorWidget();
  }
   
// Sinkronisasi otomatis highlight tombol timeframe (1D / 1W / 1M) dengan pane aktif
  function syncTimeframeButtons() {
    const activeTf = (
      (typeof currentTF !== "undefined" && currentTF) ||
      (typeof panes !== "undefined" && panes[0]?.tf) ||
      "1d"
    ).toLowerCase();

    document.querySelectorAll("button").forEach((btn) => {
      const txt = btn.textContent.trim().toLowerCase();
      if (txt === "1d" || txt === "1w" || txt === "1m") {
        if (txt === activeTf) {
          btn.classList.add("active");
          btn.style.background = "#fb8b1e";
          btn.style.color = "#000000";
          btn.style.fontWeight = "bold";
        } else {
          btn.classList.remove("active");
          btn.style.background = "";
          btn.style.color = "";
          btn.style.fontWeight = "";
        }
      }
    });
  }

  setInterval(syncTimeframeButtons, 300);
})();

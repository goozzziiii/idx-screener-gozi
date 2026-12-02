/* ==========================================================================
   GOZI TERMINAL - CUSTOM HARMONIC PROJECTION & DUAL-PRZ ENGINE (SVG NATIVE)
   ========================================================================== */
(function () {
  const STORAGE_KEY = "gozi_custom_harmonic_colors_v2";

  const defaultSettings = {
    bullColor: "#4af6c3",
    bearColor: "#ff433d",
    przColor: "#fb8b1e",
    fiboColor: "#94a3b8",
    crabFiboColor: "#f59e0b",
    latestOnly: true, // Default dicentang: hanya tampilkan 1 harmonic terakhir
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

  // Client-side engine untuk mendeteksi XABCD + Dual PRZ Bat/Crab + Fibo Guides + TP 25/50/75/100%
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

    for (let i = Math.max(0, pivots.length - 18); i < pivots.length - 3; i++) {
      const [X, A, B, C] = pivots.slice(i, i + 4);
      if (n - 1 - C.idx > 45 || C.idx - X.idx < 4) continue;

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
      let score = 82;
      const prz_list = [];

      if (ab_xa >= 1.1 && ab_xa <= 1.65 && xc_xa >= 0.85 && xc_xa <= 1.15) {
        type = "SHARK";
        name = "Shark";
        score = Math.round(92 - Math.abs(xc_xa - 1.0) * 30);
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
        score = Math.round(94 - Math.abs(xc_xa - 1.272) * 35);
        const d = snapIdxTick(C.price - sign * 0.786 * xc);
        prz_list.push({ label: "PRZ CYPHER (0.786 XC)", low: d, high: d, center: d });
      } else {
        const bOk = isBull ? B.price > X.price : B.price < X.price;
        const cOk = isBull ? C.price < A.price : C.price > A.price;
        if (!bOk || !cOk || bc_ab < 0.38 || bc_ab > 0.886) continue;

        if (ab_xa >= 0.382 && ab_xa < 0.6) {
          type = "BAT_CRAB";
          name = "Bat / Crab";
          score = Math.round(95 - Math.abs(ab_xa - 0.5) * 40);
          const dBat = snapIdxTick(A.price - sign * 0.886 * xa);
          const dCrab = snapIdxTick(A.price - sign * 1.618 * xa);
          fibo_guides.push({
            ratio: "1.272 XA (Crab)",
            price: snapIdxTick(A.price - sign * 1.272 * xa),
            style: "thin_crab",
          });
          prz_list.push({ label: "PRZ 1: BAT (0.886)", low: dBat, high: dBat, center: dBat });
          prz_list.push({ label: "PRZ 2: CRAB (1.618)", low: dCrab, high: dCrab, center: dCrab });
        } else if (ab_xa >= 0.6 && ab_xa < 0.68) {
          type = "GARTLEY";
          name = "Gartley";
          score = Math.round(96 - Math.abs(ab_xa - 0.618) * 60);
          const d = snapIdxTick(A.price - sign * 0.786 * xa);
          prz_list.push({ label: "PRZ GARTLEY (0.786)", low: d, high: d, center: d });
        } else if (ab_xa >= 0.68 && ab_xa < 0.83) {
          type = "BUTTERFLY";
          name = "Butterfly";
          score = Math.round(94 - Math.abs(ab_xa - 0.786) * 50);
          const d1 = snapIdxTick(A.price - sign * 1.272 * xa);
          const d2 = snapIdxTick(A.price - sign * 1.618 * xa);
          fibo_guides.push({ ratio: "1.272 XA", price: d1, style: "thin" });
          prz_list.push({
            label: "PRZ BUTTERFLY (1.272-1.618)",
            low: Math.min(d1, d2),
            high: Math.max(d1, d2),
            center: snapIdxTick((d1 + d2) / 2),
          });
        } else if (ab_xa >= 0.83 && ab_xa <= 0.92) {
          type = "DEEP_CRAB";
          name = "Deep Crab";
          score = Math.round(93 - Math.abs(ab_xa - 0.886) * 50);
          const d = snapIdxTick(A.price - sign * 1.618 * xa);
          fibo_guides.push({
            ratio: "1.272 XA (Crab)",
            price: snapIdxTick(A.price - sign * 1.272 * xa),
            style: "thin_crab",
          });
          prz_list.push({ label: "PRZ DEEP CRAB (1.618)", low: d, high: d, center: d });
        } else {
          continue;
        }
      }

      const afterC = sub.slice(C.idx + 1);
      const bBroken = isBull
        ? afterC.some((bar) => bar.low < B.price)
        : afterC.some((bar) => bar.high > B.price);
      const dRef = prz_list[0].center;
      const legCd = Math.abs(C.price - dRef);

      out.push({
        type,
        name: `${isBull ? "Bullish" : "Bearish"} ${name}`,
        direction: isBull ? "BULLISH" : "BEARISH",
        state: bBroken ? "PRZ_CONFIRMED" : "PROJECTED",
        score: Math.max(70, Math.min(99, score)),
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

    // Jika checkbox "Hanya 1 Terakhir" aktif, kembalikan hanya 1 pola paling baru
    if (customSettings.latestOnly) {
      return out.slice(-1);
    }
    return out.slice(-4);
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

  // SVG Native Renderer untuk Fibo Guides, Dual PRZ Bat+Crab, & Target TP 25/50/75/100%
  window.drawCustomHarmonicExtras = function (targetSvgOrCtx, hm, pts, timeToLogicalIdx, mainChart, candleSeries) {
    const svg =
      targetSvgOrCtx && typeof targetSvgOrCtx.appendChild === "function"
        ? targetSvgOrCtx
        : document.getElementById("autoOverlaySvg");

    if (!svg || !hm || !Array.isArray(pts) || pts.length < 4 || !candleSeries) return;

    const isBull = hm.direction === "BULLISH";
    const mainCol = isBull ? customSettings.bullColor : customSettings.bearColor;
    const przCol = customSettings.przColor;
    const xStart = pts[0].x;
    const xC = pts[pts.length - 2].x;
    const xLast = pts[pts.length - 1].x;
    const xEnd = xLast + 75;

    const grp = createSvgEl("g", { class: "custom-harmonic-extras" });

    // 1. Garis Fibo Tipis (0.618 XA & 1.272 XA khusus Crab)
    (hm.fibo_guides || []).forEach((fg) => {
      const yF = candleSeries.priceToCoordinate(fg.price);
      if (yF === null || yF === undefined || Number.isNaN(yF)) return;
      const strokeCol = fg.style === "thin_crab" ? customSettings.crabFiboColor : customSettings.fiboColor;

      grp.appendChild(
        createSvgEl("line", {
          x1: xStart,
          y1: yF,
          x2: xEnd,
          y2: yF,
          stroke: strokeCol,
          "stroke-width": 1,
          "stroke-dasharray": "3 4",
          opacity: 0.85,
        })
      );

      const txt = createSvgEl("text", {
        x: xEnd + 4,
        y: yF + 3,
        fill: strokeCol,
        "font-family": "monospace",
        "font-size": 10,
      });
      txt.textContent = `${fg.ratio} (${fg.price})`;
      grp.appendChild(txt);
    });

    // 2. Dual PRZ Zones (Bat 0.886 + Crab 1.618)
    const przList =
      Array.isArray(hm.prz_list) && hm.prz_list.length ? hm.prz_list : hm.prz ? [hm.prz] : [];

    przList.forEach((z, idx) => {
      const yTop = candleSeries.priceToCoordinate(z.high);
      const yBot = candleSeries.priceToCoordinate(z.low);
      if (yTop === null || yBot === null || Number.isNaN(yTop) || Number.isNaN(yBot)) return;

      const boxH = Math.max(6, Math.abs(yBot - yTop));
      const topY = Math.min(yTop, yBot) - (Math.abs(yBot - yTop) < 6 ? 3 : 0);
      const boxW = Math.max(24, xEnd - xC);

      grp.appendChild(
        createSvgEl("rect", {
          x: xC,
          y: topY,
          width: boxW,
          height: boxH,
          fill: idx === 0 ? "rgba(251, 139, 30, 0.16)" : "rgba(245, 158, 11, 0.12)",
          stroke: przCol,
          "stroke-width": 1,
          "stroke-dasharray": hm.b_broken ? "none" : "4 3",
          rx: 2,
        })
      );

      const statusTag = hm.b_broken ? "CONFIRMED" : "WAIT BREAK B";
      const lbl = createSvgEl("text", {
        x: xC + 4,
        y: topY - 4,
        fill: przCol,
        "font-family": "monospace",
        "font-size": 10,
        "font-weight": "bold",
      });
      lbl.textContent = `${z.label} [${statusTag}]`;
      grp.appendChild(lbl);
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
            opacity: 0.9,
          })
        );

        const tpTxt = createSvgEl("text", {
          x: xEnd + 4,
          y: yT + 3,
          fill: mainCol,
          "font-family": "monospace",
          "font-size": 10,
        });
        tpTxt.textContent = `TP ${t.pct}: ${val}`;
        grp.appendChild(tpTxt);
      });
    }

    svg.appendChild(grp);
  };

  // AUTO-PATCHER:
  // 1) Fix `ReferenceError: ctx` -> `autoSvg`
  // 2) Filter data harmonic dari JSON agar ikut mematuhi centang "Hanya 1 Terakhir"
  function patchIndexHarmonicCall() {
    if (typeof window.renderAutoAndDivergenceOverlays !== "function") return;
    let src = window.renderAutoAndDivergenceOverlays.toString();
    let changed = false;

    if (src.includes("drawCustomHarmonicExtras(ctx,")) {
      src = src.replace(/drawCustomHarmonicExtras\(\s*ctx\s*,/g, "drawCustomHarmonicExtras(autoSvg,");
      changed = true;
    }

    // Jika renderer membaca array harmonics dari JSON, potong jadi 1 terakhir saat latestOnly aktif
    if (!src.includes("__goziFilterHarmonics") && src.includes("harmonics")) {
      window.__goziFilterHarmonics = function (arr) {
        if (!Array.isArray(arr)) return arr;
        return customSettings.latestOnly ? arr.slice(-1) : arr;
      };
      src = src.replace(
        /(const\s+harmonics\s*=\s*)([^;]+);/,
        "$1window.__goziFilterHarmonics($2);"
      );
      changed = true;
    }

    if (changed) {
      try {
        window.renderAutoAndDivergenceOverlays = new Function("return (" + src + ")")();
        triggerOverlayRedraw();
      } catch (err) {
        console.warn("[Gozi Harmonic] Gagal auto-patch:", err);
      }
    }
  }

  // UI Floating Widget: Checkbox "1 Terakhir" + Color Picker
  function injectHarmonicColorWidget() {
    if (document.getElementById("gozi-harmonic-palette")) return;
    const box = document.createElement("div");
    box.id = "gozi-harmonic-palette";
    box.style.cssText = `
      position: fixed; bottom: 14px; right: 14px; z-index: 9999;
      background: rgba(13, 17, 23, 0.95); border: 1px solid #30363d;
      border-radius: 6px; padding: 7px 11px; font-family: monospace;
      font-size: 11px; color: #e6edf3; display: none; gap: 10px;
      align-items: center; box-shadow: 0 4px 16px rgba(0,0,0,0.55);
    `;
    box.innerHTML = `
      <span style="color:#8b949e;font-weight:bold;">HARMONIC:</span>
      <label style="display:flex;align-items:center;gap:5px;cursor:pointer;background:#161b22;border:1px solid #30363d;padding:2px 7px;border-radius:4px;color:#58a6ff;font-weight:bold;" title="Centang untuk hanya menampilkan 1 pola harmonic terbaru">
        <input type="checkbox" id="hm-only-latest" ${customSettings.latestOnly ? "checked" : ""} style="cursor:pointer;accent-color:#fb8b1e;">
        1 Terakhir
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        Bull <input type="color" id="hm-col-bull" value="${customSettings.bullColor}" style="width:20px;height:18px;border:none;background:none;cursor:pointer;">
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        Bear <input type="color" id="hm-col-bear" value="${customSettings.bearColor}" style="width:20px;height:18px;border:none;background:none;cursor:pointer;">
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        PRZ <input type="color" id="hm-col-prz" value="${customSettings.przColor}" style="width:20px;height:18px;border:none;background:none;cursor:pointer;">
      </label>
      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
        Fibo <input type="color" id="hm-col-fibo" value="${customSettings.fiboColor}" style="width:20px;height:18px;border:none;background:none;cursor:pointer;">
      </label>
      <button id="hm-col-reset" title="Reset Pengaturan" style="background:#21262d;color:#c9d1d9;border:1px solid #30363d;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:10px;">Reset</button>
    `;
    document.body.appendChild(box);

    document.getElementById("hm-only-latest").addEventListener("change", (e) => {
      customSettings.latestOnly = e.target.checked;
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

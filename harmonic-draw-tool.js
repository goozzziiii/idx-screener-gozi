/* ==========================================================================
   GOZI TERMINAL - SEMI-AUTO INTERACTIVE XABCD HARMONIC DRAWING TOOL
   Klik 4 titik (X -> A -> B -> C) -> Auto-Detect Pola, Dual PRZ & TP Levels
   Mendukung Ctrl + Hover/Click untuk Candle High/Low Magnet Snap
   ========================================================================== */
(function initGoziHarmonicDrawTool() {
  const STORAGE_KEY = "gozi_manual_harmonics_v1";

  let isDrawing = false;
  let draftPoints = []; // [{ time, price, x, y }]
  let hoverPoint = null;
  let ctrlPressed = false;
  let savedPatterns = {}; // { "BBCA_1d": [ { id, pattern, points } ] }

  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") savedPatterns = raw;
  } catch (e) {}

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedPatterns));
    } catch (e) {}
  }

  function getActiveContext() {
    const pane = (Array.isArray(window.panes) && window.panes[0]) || null;
    const chart = (pane && pane.chart) || window.mainChart || null;
    const series = (pane && pane.candleSeries) || window.candleSeries || null;
    const candles =
      (pane && Array.isArray(pane.candles) && pane.candles) ||
      (Array.isArray(window.currentCandles) && window.currentCandles) ||
      [];
    const ticker =
      (pane && pane.ticker) ||
      (typeof window.activeTicker === "string" && window.activeTicker) ||
      "IDX";
    const tf =
      (pane && pane.tf) ||
      (typeof window.currentTF === "string" && window.currentTF) ||
      "1d";

    return { pane, chart, series, candles, ticker, tf, key: `${ticker}_${tf}` };
  }

  function snapIdxTick(price) {
    let tick = 25;
    if (price < 200) tick = 1;
    else if (price < 500) tick = 2;
    else if (price < 2000) tick = 5;
    else if (price < 5000) tick = 10;
    return Math.round(Math.round(price / tick) * tick * 100) / 100;
  }

  // Hitung klasifikasi pola & proyeksi D + TP dari 4 titik X, A, B, C
  function evaluateXABCD(pts) {
    if (!Array.isArray(pts) || pts.length < 4) return null;
    const [X, A, B, C] = pts;

    const isBull = A.price > X.price && B.price < A.price && C.price > B.price;
    const isBear = A.price < X.price && B.price > A.price && C.price < B.price;
    if (!isBull && !isBear) {
      return {
        valid: false,
        reason: "Struktur zig-zag X-A-B-C tidak valid",
      };
    }

    const xa = Math.abs(A.price - X.price);
    const ab = Math.abs(B.price - A.price);
    const bc = Math.abs(C.price - B.price);
    const xc = Math.abs(C.price - X.price);
    if (Math.min(xa, ab, bc) <= 0) return { valid: false, reason: "Range 0" };

    const ab_xa = ab / xa;
    const bc_ab = bc / ab;
    const xc_xa = xc / xa;
    const sign = isBull ? 1 : -1;

    let name = "Custom XABCD";
    let type = "CUSTOM";
    const przList = [];
    const fiboGuides = [
      { ratio: "0.618 XA", price: snapIdxTick(A.price - sign * 0.618 * xa), color: "#94a3b8" },
    ];

    if (ab_xa >= 1.1 && ab_xa <= 1.68 && xc_xa >= 0.85 && xc_xa <= 1.18) {
      type = "SHARK";
      name = "Shark";
      const d1 = snapIdxTick(A.price - sign * 0.886 * xa);
      const d2 = snapIdxTick(A.price - sign * 1.13 * xa);
      przList.push({
        label: "PRZ SHARK (0.886-1.13)",
        low: Math.min(d1, d2),
        high: Math.max(d1, d2),
        center: snapIdxTick((d1 + d2) / 2),
      });
    } else if (
      ab_xa >= 0.35 &&
      ab_xa <= 0.65 &&
      ((isBull && C.price > A.price) || (!isBull && C.price < A.price)) &&
      xc_xa >= 1.1 &&
      xc_xa <= 1.48
    ) {
      type = "CYPHER";
      name = "Cypher";
      const d = snapIdxTick(C.price - sign * 0.786 * xc);
      przList.push({ label: "PRZ CYPHER (0.786 XC)", low: d, high: d, center: d });
    } else if (ab_xa >= 0.36 && ab_xa < 0.6) {
      type = "BAT_CRAB";
      name = "Bat / Crab";
      const dBat = snapIdxTick(A.price - sign * 0.886 * xa);
      const dCrab = snapIdxTick(A.price - sign * 1.618 * xa);
      fiboGuides.push({
        ratio: "1.272 XA",
        price: snapIdxTick(A.price - sign * 1.272 * xa),
        color: "#f59e0b",
      });
      przList.push({ label: "PRZ 1: BAT (0.886)", low: dBat, high: dBat, center: dBat });
      przList.push({ label: "PRZ 2: CRAB (1.618)", low: dCrab, high: dCrab, center: dCrab });
    } else if (ab_xa >= 0.6 && ab_xa < 0.69) {
      type = "GARTLEY";
      name = "Gartley";
      const d = snapIdxTick(A.price - sign * 0.786 * xa);
      przList.push({ label: "PRZ GARTLEY (0.786)", low: d, high: d, center: d });
    } else if (ab_xa >= 0.69 && ab_xa < 0.83) {
      type = "BUTTERFLY";
      name = "Butterfly";
      const d1 = snapIdxTick(A.price - sign * 1.272 * xa);
      const d2 = snapIdxTick(A.price - sign * 1.618 * xa);
      przList.push({
        label: "PRZ BUTTERFLY (1.272-1.618)",
        low: Math.min(d1, d2),
        high: Math.max(d1, d2),
        center: snapIdxTick((d1 + d2) / 2),
      });
    } else if (ab_xa >= 0.83 && ab_xa <= 0.95) {
      type = "DEEP_CRAB";
      name = "Deep Crab";
      const d = snapIdxTick(A.price - sign * 1.618 * xa);
      przList.push({ label: "PRZ DEEP CRAB (1.618)", low: d, high: d, center: d });
    } else {
      // Fallback generic projection 0.786 XA
      const d = snapIdxTick(A.price - sign * 0.786 * xa);
      przList.push({ label: `PRZ EST (0.786 XA)`, low: d, high: d, center: d });
    }

    const dRef = przList[0].center;
    const legCd = Math.abs(C.price - dRef);

    return {
      valid: true,
      direction: isBull ? "BULLISH" : "BEARISH",
      label: `${isBull ? "Bullish" : "Bearish"} ${name}`,
      ratios: {
        ab_xa: ab_xa.toFixed(3),
        bc_ab: bc_ab.toFixed(3),
        xc_xa: xc_xa.toFixed(3),
      },
      przList,
      fiboGuides,
      dPrice: dRef,
      levels: {
        tp1: snapIdxTick(dRef + sign * 0.25 * legCd),
        tp2: snapIdxTick(dRef + sign * 0.50 * legCd),
        tp3: snapIdxTick(dRef + sign * 0.75 * legCd),
        tp4: snapIdxTick(C.price),
      },
    };
  }

  // Konversi koordinat mouse pada chart menjadi { time, price, x, y } + Ctrl magnet snap
  function resolveChartCoord(clientX, clientY) {
    const { chart, series, candles } = getActiveContext();
    const container = document.getElementById("mainChartContainer") || document.querySelector(".chart-pane");
    if (!chart || !series || !container) return null;

    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;

    let price = series.coordinateToPrice(y);
    const time = chart.timeScale().coordinateToTime(x);
    if (price === null || price === undefined) return null;

    // Ctrl Candle Magnet Snap ke High/Low candle terdekat
    if (ctrlPressed && candles.length > 0 && time !== null) {
      const targetBar = candles.find((c) => String(c.time) === String(time));
      if (targetBar) {
        const distHigh = Math.abs(price - targetBar.high);
        const distLow = Math.abs(price - targetBar.low);
        price = distHigh < distLow ? targetBar.high : targetBar.low;
      }
    }

    price = snapIdxTick(price);
    const snappedY = series.priceToCoordinate(price);
    return {
      time,
      price,
      x,
      y: snappedY !== null ? snappedY : y,
    };
  }

  // SVG Overlay khusus untuk gambar manual
  function ensureOverlaySvg() {
    const container = document.getElementById("mainChartContainer") || document.querySelector(".chart-pane");
    if (!container) return null;
    let svg = document.getElementById("goziManualHarmonicSvg");
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.id = "goziManualHarmonicSvg";
      svg.style.cssText = `
        position: absolute; inset: 0; width: 100%; height: 100%;
        pointer-events: none; z-index: 25; overflow: visible;
      `;
      container.appendChild(svg);
    }
    return svg;
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function renderManualHarmonics() {
    const svg = ensureOverlaySvg();
    if (!svg) return;
    svg.innerHTML = "";

    const { chart, series, key } = getActiveContext();
    if (!chart || !series) return;

    const list = savedPatterns[key] || [];
    const pointNames = ["X", "A", "B", "C"];

    // 1. Render pola tersimpan
    list.forEach((item) => {
      const coords = item.points.map((p) => {
        const cx = p.time !== null ? chart.timeScale().timeToCoordinate(p.time) : p.fallbackX;
        const cy = series.priceToCoordinate(p.price);
        return { x: cx ?? p.fallbackX, y: cy ?? p.fallbackY, price: p.price };
      });
      if (coords.some((c) => c.x === null || c.y === null || Number.isNaN(c.x) || Number.isNaN(c.y))) return;

      const res = item.evalResult;
      const isBull = res && res.direction === "BULLISH";
      const mainCol = isBull ? "#4af6c3" : "#ff433d";
      const przCol = "#fb8b1e";
      const dY = res ? series.priceToCoordinate(res.dPrice) : null;
      const dX = coords[3].x + 48;

      const g = svgEl("g", {});

      // Arsir segitiga XAB dan BCD
      g.appendChild(
        svgEl("polygon", {
          points: `${coords[0].x},${coords[0].y} ${coords[1].x},${coords[1].y} ${coords[2].x},${coords[2].y}`,
          fill: isBull ? "rgba(74, 246, 195, 0.12)" : "rgba(255, 67, 61, 0.12)",
        })
      );
      if (dY !== null) {
        g.appendChild(
          svgEl("polygon", {
            points: `${coords[2].x},${coords[2].y} ${coords[3].x},${coords[3].y} ${dX},${dY}`,
            fill: isBull ? "rgba(74, 246, 195, 0.10)" : "rgba(255, 67, 61, 0.10)",
          })
        );
      }

      // Garis X-A-B-C
      for (let i = 0; i < 3; i++) {
        g.appendChild(
          svgEl("line", {
            x1: coords[i].x,
            y1: coords[i].y,
            x2: coords[i + 1].x,
            y2: coords[i + 1].y,
            stroke: mainCol,
            "stroke-width": 1.8,
          })
        );
      }

      // Garis Proyeksi C -> D
      if (dY !== null) {
        g.appendChild(
          svgEl("line", {
            x1: coords[3].x,
            y1: coords[3].y,
            x2: dX,
            y2: dY,
            stroke: przCol,
            "stroke-width": 1.6,
            "stroke-dasharray": "4 3",
          })
        );
      }

      // Titik & Label X, A, B, C
      coords.forEach((pt, idx) => {
        g.appendChild(svgEl("circle", { cx: pt.x, cy: pt.y, r: 3.5, fill: mainCol }));
        const lbl = svgEl("text", {
          x: pt.x - 4,
          y: pt.y - 7,
          fill: "#ffffff",
          "font-family": "monospace",
          "font-size": 11,
          "font-weight": "bold",
        });
        lbl.textContent = `${pointNames[idx]} (${pt.price})`;
        g.appendChild(lbl);
      });

      // Badge Nama Pola & Rasio di atas C
      if (res && res.valid) {
        const title = svgEl("text", {
          x: coords[3].x + 6,
          y: coords[3].y - 10,
          fill: mainCol,
          "font-family": "monospace",
          "font-size": 11,
          "font-weight": "bold",
        });
        title.textContent = `${res.label} [AB:${res.ratios.ab_xa} | BC:${res.ratios.bc_ab}]`;
        g.appendChild(title);

        // PRZ Box + Label
        const xEnd = dX + 65;
        (res.przList || []).forEach((z) => {
          const y1 = series.priceToCoordinate(z.high);
          const y2 = series.priceToCoordinate(z.low);
          if (y1 === null || y2 === null) return;
          const topY = Math.min(y1, y2) - 3;
          const h = Math.max(6, Math.abs(y2 - y1));

          g.appendChild(
            svgEl("rect", {
              x: coords[3].x,
              y: topY,
              width: xEnd - coords[3].x,
              height: h,
              fill: "rgba(251, 139, 30, 0.16)",
              stroke: przCol,
              "stroke-width": 1,
              "stroke-dasharray": "4 2",
            })
          );
          const zLbl = svgEl("text", {
            x: dX + 4,
            y: topY - 3,
            fill: przCol,
            "font-family": "monospace",
            "font-size": 10,
            "font-weight": "bold",
          });
          zLbl.textContent = `${z.label}: ${z.center}`;
          g.appendChild(zLbl);
        });

        // Target TP 25%, 50%, 75%, 100%
        [
          { k: "tp1", t: "25%" },
          { k: "tp2", t: "50%" },
          { k: "tp3", t: "75%" },
          { k: "tp4", t: "100% (C)" },
        ].forEach((tp) => {
          const val = res.levels[tp.k];
          const yTp = series.priceToCoordinate(val);
          if (yTp === null) return;
          g.appendChild(
            svgEl("line", {
              x1: dX,
              y1: yTp,
              x2: xEnd,
              y2: yTp,
              stroke: mainCol,
              "stroke-width": 1,
              "stroke-dasharray": "2 3",
              opacity: 0.85,
            })
          );
          const tpTxt = svgEl("text", {
            x: xEnd + 4,
            y: yTp + 3,
            fill: mainCol,
            "font-family": "monospace",
            "font-size": 10,
          });
          tpTxt.textContent = `TP ${tp.t}: ${val}`;
          g.appendChild(tpTxt);
        });
      }

      svg.appendChild(g);
    });

    // 2. Render Live Preview saat sedang menggambar (klik X -> A -> B -> C)
    if (isDrawing && draftPoints.length > 0) {
      const previewPts = hoverPoint ? [...draftPoints, hoverPoint] : [...draftPoints];
      const coords = previewPts.map((p) => {
        const cx = p.time !== null ? chart.timeScale().timeToCoordinate(p.time) : p.x;
        const cy = series.priceToCoordinate(p.price);
        return { x: cx ?? p.x, y: cy ?? p.y, price: p.price };
      });

      const pg = svgEl("g", {});
      for (let i = 0; i < coords.length - 1; i++) {
        pg.appendChild(
          svgEl("line", {
            x1: coords[i].x,
            y1: coords[i].y,
            x2: coords[i + 1].x,
            y2: coords[i + 1].y,
            stroke: "#38bdf8",
            "stroke-width": 1.6,
            "stroke-dasharray": i === coords.length - 2 && hoverPoint ? "4 3" : "none",
          })
        );
      }

      coords.forEach((pt, idx) => {
        pg.appendChild(svgEl("circle", { cx: pt.x, cy: pt.y, r: 4, fill: "#38bdf8" }));
        const lbl = svgEl("text", {
          x: pt.x + 6,
          y: pt.y - 6,
          fill: "#38bdf8",
          "font-family": "monospace",
          "font-size": 11,
          "font-weight": "bold",
        });
        lbl.textContent = `${pointNames[idx] || "C"} (${pt.price})`;
        pg.appendChild(lbl);
      });

      // Live classification badge saat kursor mengarah ke titik C
      if (coords.length === 4) {
        const liveEval = evaluateXABCD(previewPts);
        const statusTxt = svgEl("text", {
          x: coords[3].x + 10,
          y: coords[3].y + 16,
          fill: liveEval && liveEval.valid ? "#4af6c3" : "#fbbf24",
          "font-family": "monospace",
          "font-size": 11,
          "font-weight": "bold",
        });
        statusTxt.textContent =
          liveEval && liveEval.valid
            ? `Auto-Detect: ${liveEval.label} → PRZ ${liveEval.dPrice}`
            : liveEval?.reason || "Geser titik C...";
        pg.appendChild(statusTxt);
      }

      svg.appendChild(pg);
    }
  }

  // Toolbar Kontrol Floating untuk Semi-Auto Harmonic
  function injectControlBar() {
    if (document.getElementById("gozi-manual-hm-bar")) return;
    const bar = document.createElement("div");
    bar.id = "gozi-manual-hm-bar";
    bar.style.cssText = `
      position: fixed; bottom: 14px; left: 14px; z-index: 9999;
      display: flex; align-items: center; gap: 6px;
      background: rgba(13, 17, 23, 0.94); border: 1px solid #30363d;
      border-radius: 6px; padding: 6px 10px; font-family: monospace;
      font-size: 11px; color: #e6edf3; box-shadow: 0 4px 16px rgba(0,0,0,0.5);
    `;
    bar.innerHTML = `
      <button id="gmh-btn-draw" title="Gambar X-A-B-C Manual (Alt+H)" style="background:#1f6feb;color:#fff;border:none;border-radius:4px;padding:4px 9px;font-weight:bold;cursor:pointer;">
        ✦ Draw XABCD
      </button>
      <span id="gmh-status" style="color:#8b949e;">Klik 4 titik (Ctrl = Magnet)</span>
      <button id="gmh-btn-undo" title="Hapus pola terakhir" style="background:#21262d;color:#c9d1d9;border:1px solid #30363d;border-radius:4px;padding:3px 7px;cursor:pointer;">Undo</button>
      <button id="gmh-btn-clear" title="Hapus semua pola di ticker ini" style="background:#21262d;color:#f87171;border:1px solid #30363d;border-radius:4px;padding:3px 7px;cursor:pointer;">Clear</button>
    `;
    document.body.appendChild(bar);

    const btnDraw = document.getElementById("gmh-btn-draw");
    const statusEl = document.getElementById("gmh-status");

    function setDrawMode(active) {
      isDrawing = active;
      draftPoints = [];
      hoverPoint = null;
      btnDraw.style.background = active ? "#fb8b1e" : "#1f6feb";
      btnDraw.style.color = active ? "#000" : "#fff";
      btnDraw.textContent = active ? "✕ Batal (Esc)" : "✦ Draw XABCD";
      statusEl.textContent = active ? "Klik titik X..." : "Klik 4 titik (Ctrl = Magnet)";
      renderManualHarmonics();
    }

    btnDraw.addEventListener("click", () => setDrawMode(!isDrawing));

    document.getElementById("gmh-btn-undo").addEventListener("click", () => {
      const { key } = getActiveContext();
      if (Array.isArray(savedPatterns[key]) && savedPatterns[key].length > 0) {
        savedPatterns[key].pop();
        persist();
        renderManualHarmonics();
      }
    });

    document.getElementById("gmh-btn-clear").addEventListener("click", () => {
      const { key } = getActiveContext();
      savedPatterns[key] = [];
      persist();
      renderManualHarmonics();
    });

    // Keyboard shortcuts: Alt+H toggle mode, Esc batal, Ctrl magnet
    window.addEventListener("keydown", (e) => {
      if (e.key === "Control") ctrlPressed = true;
      if (e.altKey && e.key.toLowerCase() === "h") {
        e.preventDefault();
        setDrawMode(!isDrawing);
      }
      if (e.key === "Escape" && isDrawing) {
        setDrawMode(false);
      }
    });
    window.addEventListener("keyup", (e) => {
      if (e.key === "Control") ctrlPressed = false;
    });

    // Pointer listeners pada container chart
    document.addEventListener("mousemove", (e) => {
      if (!isDrawing) return;
      const pt = resolveChartCoord(e.clientX, e.clientY);
      if (pt) {
        hoverPoint = pt;
        renderManualHarmonics();
      }
    });

    document.addEventListener("click", (e) => {
      if (!isDrawing) return;
      if (bar.contains(e.target)) return;
      const pt = resolveChartCoord(e.clientX, e.clientY);
      if (!pt) return;

      draftPoints.push(pt);
      const nextLabels = ["X", "A", "B", "C"];
      if (draftPoints.length < 4) {
        statusEl.textContent = `Klik titik ${nextLabels[draftPoints.length]}...`;
        renderManualHarmonics();
      } else {
        // Selesai 4 titik -> Auto-Detect & Simpan
        const evalResult = evaluateXABCD(draftPoints);
        const { key } = getActiveContext();
        if (!Array.isArray(savedPatterns[key])) savedPatterns[key] = [];
        savedPatterns[key].push({
          id: Date.now(),
          points: draftPoints.map((p) => ({
            time: p.time,
            price: p.price,
            fallbackX: p.x,
            fallbackY: p.y,
          })),
          evalResult,
        });
        persist();
        setDrawMode(false);
        statusEl.textContent =
          evalResult && evalResult.valid
            ? `Terdeteksi: ${evalResult.label}`
            : "Pola disimpan";
      }
    });
  }

  function boot() {
    injectControlBar();
    // Sync ulang posisi garis saat chart di-zoom/pan/ganti ticker
    setInterval(renderManualHarmonics, 250);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();

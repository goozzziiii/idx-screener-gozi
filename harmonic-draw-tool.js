/* ==========================================================================
   GOZI TERMINAL - SEMI-AUTO INTERACTIVE XABCD HARMONIC DRAWING TOOL (FIXED)
   Klik 4 titik (X -> A -> B -> C) -> Auto-Detect Pola, Dual PRZ & TP Levels
   Mendukung Ctrl + Hover/Click untuk Candle High/Low Magnet Snap
   ========================================================================== */
(function initGoziHarmonicDrawTool() {
  const STORAGE_KEY = "gozi_manual_harmonics_v1";

  let isDrawing = false;
  let draftPoints = [];
  let hoverPoint = null;
  let ctrlPressed = false;
  let savedPatterns = {};

  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") savedPatterns = raw;
  } catch (e) {}

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedPatterns));
    } catch (e) {}
  }

  // Auto-discover active Lightweight Charts instance, series, and DOM wrapper
  function getActiveContext() {
    let chart = null;
    let series = null;
    let candles = [];
    let container = null;

    // 1. Cek array panes umum
    if (Array.isArray(window.panes) && window.panes.length > 0) {
      const idx = typeof window.activePaneIdx === "number" ? window.activePaneIdx : 0;
      const p = window.panes[idx] || window.panes[0];
      if (p) {
        chart = p.chart || p.chartObj || p.lwChart || null;
        series = p.candleSeries || p.mainSeries || p.series || null;
        candles = p.candles || p.data || [];
        container = p.container || p.el || null;
      }
    }

    // 2. Fallback ke variabel global umum
    if (!chart) chart = window.mainChart || window.chart || window.lwChart || null;
    if (!series) series = window.candleSeries || window.mainSeries || window.candlestickSeries || null;
    if (!candles.length) {
      candles = window.currentCandles || window.chartData || window.ohlcData || [];
    }

    // 3. Fallback deep-scan properti window jika nama variabel berbeda
    if (!chart || !series) {
      for (const k of Object.keys(window)) {
        try {
          const val = window[k];
          if (!val || typeof val !== "object") continue;
          if (!chart && typeof val.timeScale === "function" && typeof val.addCandlestickSeries === "function") {
            chart = val;
          }
          if (!series && typeof val.priceToCoordinate === "function" && typeof val.coordinateToPrice === "function") {
            series = val;
          }
        } catch (e) {}
      }
    }

    // 4. Temukan elemen pembungkus chart dari canvas Lightweight Charts terbesar
    if (!container || !(container instanceof HTMLElement)) {
      const canvases = Array.from(document.querySelectorAll("canvas"));
      let bestCanvas = null;
      let maxArea = 0;
      for (const cv of canvases) {
        const r = cv.getBoundingClientRect();
        const area = r.width * r.height;
        if (r.width > 200 && r.height > 150 && area > maxArea) {
          maxArea = area;
          bestCanvas = cv;
        }
      }
      if (bestCanvas) {
        // Naik ke parent wrapper chart (biasanya div posisi relative di atas table/canvas)
        container = bestCanvas.closest(".chart-pane, .pane-chart, [id*='chart' i], [class*='chart' i]") || bestCanvas.parentElement;
      }
    }

    const ticker =
      (typeof window.activeTicker === "string" && window.activeTicker) ||
      (typeof window.currentTicker === "string" && window.currentTicker) ||
      (document.querySelector("[id*='ticker' i], .ticker-name")?.textContent || "IDX").trim().split(/\s+/)[0];

    const tf =
      (typeof window.currentTF === "string" && window.currentTF) ||
      (Array.isArray(window.panes) && window.panes[0]?.tf) ||
      "1d";

    return { chart, series, candles, container, ticker, tf, key: `${ticker}_${tf}` };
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
      return { valid: false, reason: "Zig-zag X-A-B-C belum valid" };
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
    const przList = [];

    if (ab_xa >= 1.1 && ab_xa <= 1.68 && xc_xa >= 0.85 && xc_xa <= 1.18) {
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
      name = "Cypher";
      const d = snapIdxTick(C.price - sign * 0.786 * xc);
      przList.push({ label: "PRZ CYPHER (0.786 XC)", low: d, high: d, center: d });
    } else if (ab_xa >= 0.36 && ab_xa < 0.6) {
      name = "Bat / Crab";
      const dBat = snapIdxTick(A.price - sign * 0.886 * xa);
      const dCrab = snapIdxTick(A.price - sign * 1.618 * xa);
      przList.push({ label: "PRZ 1: BAT (0.886)", low: dBat, high: dBat, center: dBat });
      przList.push({ label: "PRZ 2: CRAB (1.618)", low: dCrab, high: dCrab, center: dCrab });
    } else if (ab_xa >= 0.6 && ab_xa < 0.69) {
      name = "Gartley";
      const d = snapIdxTick(A.price - sign * 0.786 * xa);
      przList.push({ label: "PRZ GARTLEY (0.786)", low: d, high: d, center: d });
    } else if (ab_xa >= 0.69 && ab_xa < 0.83) {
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
      name = "Deep Crab";
      const d = snapIdxTick(A.price - sign * 1.618 * xa);
      przList.push({ label: "PRZ DEEP CRAB (1.618)", low: d, high: d, center: d });
    } else {
      const d = snapIdxTick(A.price - sign * 0.786 * xa);
      przList.push({ label: "PRZ EST (0.786 XA)", low: d, high: d, center: d });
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
      },
      przList,
      dPrice: dRef,
      levels: {
        tp1: snapIdxTick(dRef + sign * 0.25 * legCd),
        tp2: snapIdxTick(dRef + sign * 0.50 * legCd),
        tp3: snapIdxTick(dRef + sign * 0.75 * legCd),
        tp4: snapIdxTick(C.price),
      },
    };
  }

  // Konversi posisi klik/hover mouse ke koordinat chart
  function resolveChartCoord(clientX, clientY) {
    const { chart, series, candles, container } = getActiveContext();
    if (!chart || !series || !container) return null;

    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;

    let price = series.coordinateToPrice(y);
    if (price === null || price === undefined || Number.isNaN(price)) return null;

    const ts = chart.timeScale();
    const time = typeof ts.coordinateToTime === "function" ? ts.coordinateToTime(x) : null;
    const logical = typeof ts.coordinateToLogical === "function" ? ts.coordinateToLogical(x) : null;

    // Ctrl Candle Magnet Snap ke High/Low candle terdekat
    if (ctrlPressed && Array.isArray(candles) && candles.length > 0) {
      let targetBar = null;
      if (time !== null) {
        targetBar = candles.find((c) => String(c.time) === String(time));
      }
      if (!targetBar && logical !== null) {
        const idx = Math.max(0, Math.min(candles.length - 1, Math.round(logical)));
        targetBar = candles[idx];
      }
      if (targetBar && targetBar.high != null && targetBar.low != null) {
        price = Math.abs(price - targetBar.high) < Math.abs(price - targetBar.low)
          ? targetBar.high
          : targetBar.low;
      }
    }

    price = snapIdxTick(price);
    const snappedY = series.priceToCoordinate(price);
    return {
      time,
      logical,
      price,
      x,
      y: snappedY !== null && !Number.isNaN(snappedY) ? snappedY : y,
    };
  }

  function pointToScreen(pt, chart, series) {
    const ts = chart.timeScale();
    let sx = null;
    if (pt.time !== null && pt.time !== undefined && typeof ts.timeToCoordinate === "function") {
      sx = ts.timeToCoordinate(pt.time);
    }
    if ((sx === null || sx === undefined || Number.isNaN(sx)) && pt.logical !== null && pt.logical !== undefined && typeof ts.logicalToCoordinate === "function") {
      sx = ts.logicalToCoordinate(pt.logical);
    }
    if (sx === null || sx === undefined || Number.isNaN(sx)) {
      sx = pt.x ?? pt.fallbackX;
    }

    let sy = series.priceToCoordinate(pt.price);
    if (sy === null || sy === undefined || Number.isNaN(sy)) {
      sy = pt.y ?? pt.fallbackY;
    }
    return { x: sx, y: sy, price: pt.price };
  }

  function ensureOverlaySvg(container) {
    if (!container) return null;
    const computedPos = window.getComputedStyle(container).position;
    if (computedPos === "static") {
      container.style.position = "relative";
    }
    let svg = container.querySelector("#goziManualHarmonicSvg");
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.id = "goziManualHarmonicSvg";
      svg.style.cssText = `
        position: absolute; inset: 0; width: 100%; height: 100%;
        pointer-events: none; z-index: 40; overflow: visible;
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
    const { chart, series, container, key } = getActiveContext();
    if (!chart || !series || !container) return;

    const svg = ensureOverlaySvg(container);
    if (!svg) return;
    svg.innerHTML = "";

    const list = savedPatterns[key] || [];
    const pointNames = ["X", "A", "B", "C"];

    // 1. Render pola tersimpan
    list.forEach((item) => {
      const coords = item.points.map((p) => pointToScreen(p, chart, series));
      if (coords.some((c) => c.x === null || c.y === null || Number.isNaN(c.x) || Number.isNaN(c.y))) return;

      const res = item.evalResult;
      const isBull = res && res.direction === "BULLISH";
      const mainCol = isBull ? "#4af6c3" : "#ff433d";
      const przCol = "#fb8b1e";
      const dY = res ? series.priceToCoordinate(res.dPrice) : null;
      const dX = coords[3].x + 52;

      const g = svgEl("g", {});

      g.appendChild(
        svgEl("polygon", {
          points: `${coords[0].x},${coords[0].y} ${coords[1].x},${coords[1].y} ${coords[2].x},${coords[2].y}`,
          fill: isBull ? "rgba(74, 246, 195, 0.13)" : "rgba(255, 67, 61, 0.13)",
        })
      );
      if (dY !== null && !Number.isNaN(dY)) {
        g.appendChild(
          svgEl("polygon", {
            points: `${coords[2].x},${coords[2].y} ${coords[3].x},${coords[3].y} ${dX},${dY}`,
            fill: isBull ? "rgba(74, 246, 195, 0.10)" : "rgba(255, 67, 61, 0.10)",
          })
        );
      }

      for (let i = 0; i < 3; i++) {
        g.appendChild(
          svgEl("line", {
            x1: coords[i].x,
            y1: coords[i].y,
            x2: coords[i + 1].x,
            y2: coords[i + 1].y,
            stroke: mainCol,
            "stroke-width": 2,
          })
        );
      }

      if (dY !== null && !Number.isNaN(dY)) {
        g.appendChild(
          svgEl("line", {
            x1: coords[3].x,
            y1: coords[3].y,
            x2: dX,
            y2: dY,
            stroke: przCol,
            "stroke-width": 1.8,
            "stroke-dasharray": "4 3",
          })
        );
      }

      coords.forEach((pt, idx) => {
        g.appendChild(svgEl("circle", { cx: pt.x, cy: pt.y, r: 4, fill: mainCol }));
        const lbl = svgEl("text", {
          x: pt.x - 4,
          y: pt.y - 8,
          fill: "#ffffff",
          "font-family": "monospace",
          "font-size": 11,
          "font-weight": "bold",
        });
        lbl.textContent = `${pointNames[idx]} (${pt.price})`;
        g.appendChild(lbl);
      });

      if (res && res.valid) {
        const title = svgEl("text", {
          x: coords[3].x + 6,
          y: coords[3].y - 12,
          fill: mainCol,
          "font-family": "monospace",
          "font-size": 11,
          "font-weight": "bold",
        });
        title.textContent = `${res.label} [AB:${res.ratios.ab_xa} | BC:${res.ratios.bc_ab}]`;
        g.appendChild(title);

        const xEnd = dX + 70;
        (res.przList || []).forEach((z) => {
          const y1 = series.priceToCoordinate(z.high);
          const y2 = series.priceToCoordinate(z.low);
          if (y1 === null || y2 === null || Number.isNaN(y1) || Number.isNaN(y2)) return;
          const topY = Math.min(y1, y2) - 4;
          const h = Math.max(8, Math.abs(y2 - y1));

          g.appendChild(
            svgEl("rect", {
              x: coords[3].x,
              y: topY,
              width: xEnd - coords[3].x,
              height: h,
              fill: "rgba(251, 139, 30, 0.18)",
              stroke: przCol,
              "stroke-width": 1.2,
              "stroke-dasharray": "4 2",
            })
          );
          const zLbl = svgEl("text", {
            x: dX + 4,
            y: topY - 4,
            fill: przCol,
            "font-family": "monospace",
            "font-size": 10,
            "font-weight": "bold",
          });
          zLbl.textContent = `${z.label}: ${z.center}`;
          g.appendChild(zLbl);
        });

        [
          { k: "tp1", t: "25%" },
          { k: "tp2", t: "50%" },
          { k: "tp3", t: "75%" },
          { k: "tp4", t: "100% (C)" },
        ].forEach((tp) => {
          const val = res.levels[tp.k];
          const yTp = series.priceToCoordinate(val);
          if (yTp === null || Number.isNaN(yTp)) return;
          g.appendChild(
            svgEl("line", {
              x1: dX,
              y1: yTp,
              x2: xEnd,
              y2: yTp,
              stroke: mainCol,
              "stroke-width": 1,
              "stroke-dasharray": "2 3",
              opacity: 0.9,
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
      const coords = previewPts.map((p) => pointToScreen(p, chart, series));

      const pg = svgEl("g", {});
      for (let i = 0; i < coords.length - 1; i++) {
        pg.appendChild(
          svgEl("line", {
            x1: coords[i].x,
            y1: coords[i].y,
            x2: coords[i + 1].x,
            y2: coords[i + 1].y,
            stroke: "#38bdf8",
            "stroke-width": 2,
            "stroke-dasharray": i === coords.length - 2 && hoverPoint ? "4 3" : "none",
          })
        );
      }

      coords.forEach((pt, idx) => {
        pg.appendChild(svgEl("circle", { cx: pt.x, cy: pt.y, r: 4.5, fill: "#38bdf8" }));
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

  function injectControlBar() {
    if (document.getElementById("gozi-manual-hm-bar")) return;
    const bar = document.createElement("div");
    bar.id = "gozi-manual-hm-bar";
    bar.style.cssText = `
      position: fixed; bottom: 14px; left: 54px; z-index: 9999;
      display: flex; align-items: center; gap: 6px;
      background: rgba(13, 17, 23, 0.95); border: 1px solid #30363d;
      border-radius: 6px; padding: 6px 10px; font-family: monospace;
      font-size: 11px; color: #e6edf3; box-shadow: 0 4px 16px rgba(0,0,0,0.6);
    `;
    bar.innerHTML = `
      <button id="gmh-btn-draw" type="button" title="Gambar X-A-B-C Manual (Alt+H)" style="background:#1f6feb;color:#fff;border:none;border-radius:4px;padding:4px 9px;font-weight:bold;cursor:pointer;">
        ✦ Draw XABCD
      </button>
      <span id="gmh-status" style="color:#8b949e;">Klik 4 titik (Ctrl = Magnet)</span>
      <button id="gmh-btn-undo" type="button" title="Hapus pola terakhir" style="background:#21262d;color:#c9d1d9;border:1px solid #30363d;border-radius:4px;padding:3px 7px;cursor:pointer;">Undo</button>
      <button id="gmh-btn-clear" type="button" title="Hapus semua pola di ticker ini" style="background:#21262d;color:#f87171;border:1px solid #30363d;border-radius:4px;padding:3px 7px;cursor:pointer;">Clear</button>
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
      document.body.style.cursor = active ? "crosshair" : "";
      renderManualHarmonics();
    }

    btnDraw.addEventListener("click", (e) => {
      e.stopPropagation();
      setDrawMode(!isDrawing);
    });

    document.getElementById("gmh-btn-undo").addEventListener("click", (e) => {
      e.stopPropagation();
      const { key } = getActiveContext();
      if (Array.isArray(savedPatterns[key]) && savedPatterns[key].length > 0) {
        savedPatterns[key].pop();
        persist();
        renderManualHarmonics();
      }
    });

    document.getElementById("gmh-btn-clear").addEventListener("click", (e) => {
      e.stopPropagation();
      const { key } = getActiveContext();
      savedPatterns[key] = [];
      persist();
      renderManualHarmonics();
    });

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

    window.addEventListener(
      "pointermove",
      (e) => {
        if (!isDrawing) return;
        const pt = resolveChartCoord(e.clientX, e.clientY);
        if (pt) {
          hoverPoint = pt;
          renderManualHarmonics();
        }
      },
      true
    );

    // Gunakan pointerdown capture phase agar tidak diblokir event canvas Lightweight Charts
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (!isDrawing || e.button !== 0) return;
        if (bar.contains(e.target)) return;

        const pt = resolveChartCoord(e.clientX, e.clientY);
        if (!pt) {
          statusEl.textContent = "Klik tepat di area candle chart...";
          return;
        }

        e.stopPropagation();
        e.preventDefault();

        draftPoints.push(pt);
        const nextLabels = ["X", "A", "B", "C"];
        if (draftPoints.length < 4) {
          statusEl.textContent = `Titik ${nextLabels[draftPoints.length - 1]} OK → Klik ${nextLabels[draftPoints.length]}...`;
          renderManualHarmonics();
        } else {
          const evalResult = evaluateXABCD(draftPoints);
          const { key } = getActiveContext();
          if (!Array.isArray(savedPatterns[key])) savedPatterns[key] = [];
          savedPatterns[key].push({
            id: Date.now(),
            points: draftPoints.map((p) => ({
              time: p.time,
              logical: p.logical,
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
      },
      true
    );
  }

  function boot() {
    injectControlBar();
    setInterval(renderManualHarmonics, 200);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();

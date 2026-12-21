# Technical analysis · v1.4.1

## v1.5 research consumers

[Graphite Intelligence](graphite-intelligence.md) documents rule evaluation, event selection, full precision defaults, coverage thresholds, sentiment, relative rotation and percentile ranking. The chart and screener share the same harmonicTargets helper. No strategy execution changes.

## Precision and replay

Data & validation → Indicators switches the primary chart and both testers between legacy and GOZI-TA-1.4.1. For closes 10 and 11 the two-period seed is 10.5 in precision mode. EMA uses SMA initialization then α = 2/(n+1). Wilder RSI uses α = 1/n on gains and losses and returns 50 for a flat series. MACD subtracts slow EMA from fast EMA and seeds the signal on available MACD values. Stochastic RSI scales RSI over the window then smooths K and D. Range below 1e-12 maps to 50. Missing or nonpositive closes restart warm-up. Historical screener values remain unchanged.

tests/reference.py compares aligned outputs with pandas/NumPy, absolute tolerance 1e-8 and relative 1e-10 including warm-up masks for five classics and 31 studies. tests/accuracy.cjs checks dedicated KAMA, SuperTrend and SAR cases. These fixtures do not establish vendor parity on arbitrary data. A period label is only usable once the source confirms closure. Do not backfill a later revision into an earlier point-in-time experiment.

## Levels and patterns

KDE evaluates mean exp(−0.5((p−close)/h)²)/(h√(2π)) over trailing observed closes. h is a user percentage of the latest close. Search 64–1024 intervals and refine local maxima with 22 ternary steps. Rank by density and display closes within h over total observations. Very narrow peaks can be missed. tests/levels_reference.py compares Python NormalDist densities within 1e-10 and checks neighboring values.

Fibonacci uses consecutive confirmed swings A,B at two scales, deduplicated by endpoint dates. Retracement B−r(B−A), extension A+r(B−A). Sort positive levels and group from the lowest remaining price within a percentage of that price or a multiple of trailing ATR. Require two distinct swing pairs. Report bounds, midpoint, sources and swing count. Adjacent legs can share a pivot. Both overlays describe the current cutoff and are recomputed during replay. Use asOf to avoid reading present levels as historical signals.

Strict 5-0 adds an eleventh family. In the rising XA orientation B falls beyond X, C rises beyond A, D retraces within BC. Mirror for the opposite direction. Require absolute AB/XA 1.13–1.618, BC/AB 1.618–2.24, CD/BC 0.5 and CD/AB 1 simultaneously. Expand bands by dividing lower and multiplying upper by 1+tolerance. The overlapping CD projections define the zone. This restricts eligible BC lengths. The 3% directed reference grid accepts 12 of 180 cases. tests/pro.cjs exercises mirrored streams. Triple tops and bottoms use repeated pivot tests and a later neckline breakout. tests/shapes.cjs covers reversal, continuation and compression fixtures. Other variants remain experimental. A confirmed geometry offers no profitability guarantee.

## Positions and execution

Gann Fan uses AB as the 1×1 slope in the displayed chart. Rays multiply that slope by 1/8, 1/4, 1/3, 1/2, 1, 2, 3, 4 and 8. Calibrate on a linear price scale with distinct prices and bars. Zoom changes apparent angles. Nonlinear scales and different timeframes change interpretation. Long and short drawings display gross reward divided by risk using absolute distances from entry. One lot is 100 shares. No borrow, fees or execution implied.

Legacy defaults to the strategy price with prior fee fallback. Next open accepts explicit zero fees. Signals use the closed bar label signalTime. Entry occurs only on the next observed bar with valid open inside stop and target and sufficient size. Zero volume cancels pending entry and prevents exits. Duplicate volume, absent OHLCV or invalid candles reject the run. Missing exchange sessions cannot be inferred. Slippage of b basis points uses buy × (1+b/10000) and sell × (1−b/10000) before fees. A stop gap fills at open, favorable gaps at target, otherwise stop wins ambiguous collisions including the entry bar. OPEN/END closes at the last tradable final bar close if eligible. The model uses realized equity, excludes liquidity and queue effects, and cannot reconstruct intrabar order. No corporate action correction or historical universe membership. Survivorship, stale prices and missing point-in-time data limit inference. Strategy JS must be trusted. tests/swings.cjs and tests/desk.py check execution and Quick/Full parity.

## Prior v1.4 baseline


## Compatibility audit

- Legacy chart and strategy SMA and first-close EMA round to rupiah, unlike pandas floating-point series. On closes 10,11 the two-bar chart SMA remains 11 vs raw 10.5. Wilder RSI on a flat 15-bar fixture remains 100 in JS vs 50 in Python. Python uses recursive initial gain/loss, JS uses a 14-delta seed. Stoch RSI inherits this difference. Legacy MACD uses browser EMA, pandas MACD uses ewm. ATR/DMI use pandas ewm seeds. Do not combine these series across runtimes without calibration.
- CRT requires closed-bar session semantics. SMC uses latest three-bar FVG, trailing inversion and sweep windows, heuristic MSS/CHoCH and block taps. No independent BOS validation. Divergence, legacy automatic geometry, auto Fib and confluence are snapshot annotations. Volume Flow is a proxy. None is a historical confirmation log. Legacy screen scores are filters, not probabilities. Daily anchored VWAP uses daily aggregates.
- Before replay correction, a 20-bar cut of 50 candles retained all 50 precomputed VWAP rows and final CRT, divergences and patterns. Now only candle, volume and flow prefixes survive. VWAP is recalculated. Snapshot annotations unavailable at the cursor are withheld. Strategy arrays at index 19 now contain 20 instead of 50 entries. This API limits accidental look-ahead, not arbitrary user JS. Existing entry at strategy-supplied tick price, stop before target on ambiguous next bars, buy/sell fees, no slippage, no corporate-action correction. Missing volume is legacy zero. Quick and full share evaluateStrategy.
- Swing stream tracks high and low extremes. A later close reversing by the configured fraction of the extreme or Wilder ATR multiple confirms it. ATR starts with mean TR including first range. Equal extremes retain first time. Opposite candidates restart on confirmation bar. Internal/external thresholds use 1×/2×. Pivot index/time denotes occurrence. confirmationIndex/confirmedAt is earliest availability. Only confirmed pivots participate in HH/LH/HL/LL comparisons. Rebuild for revised history. Prefix parity uses tests/swings.cjs.

## Study definitions

Aligned series have one entry per candle. Null is whitespace, including missing volume, zero ratio denominators and incomplete rolling windows. Positive finite source prices are required. Gaps reset recursive averages. Default source is close. Chart periods are bars. A missing session without a row cannot be inferred from the chart alone.

| Study | Computation |
|---|---|
| WMA, RMA, HMA | Increasing weights 1…n. RMA seeds with n-bar mean then alpha 1/n. Hull uses WMA of twice the floor(n/2) WMA minus n WMA, length round(sqrt n). |
| DEMA, TEMA, KAMA, ALMA | SMA-seeded EMA E with alpha 2/(n+1). DEMA 2E−E², TEMA 3E−3E²+E³, powers denote repeated smoothing. KAMA starts at prior price and squares the efficiency-weighted interpolation between 2/31 and 2/3. ALMA Gaussian center 0.85(n−1), width n/6. |
| VWMA, Donchian, SuperTrend | Sum(price × volume)/sum(volume). Donchian uses trailing high, low and midpoint. SuperTrend starts bearish with trailing midpoint ±3 ATR, switches on close crossing the band. |
| SAR, Ichimoku | SAR two-close initialization, prior two extremes constrain stop, acceleration 0.02 through 0.20. Ichimoku uses 9/26 midranges and spans A/B (52) displaced forward 26 within observed timestamps. No future candles or lagging plot. |
| ATR, ADX/DMI | True range includes prior close where present. Wilder mean starts at first full window. DI compares smoothed directional moves against smoothed range after first difference. ADX smooths 100 times absolute DI difference over sum. |
| Bollinger, width, KC, HV | SMA ±2 population σ. Width 400σ/mean in percent. Keltner EMA ±2 ATR. HV sample standard deviation of log returns ×100√252 intended for daily equities. |
| Stochastic, Williams, CCI, ROC, AO | %K 100(C−L)/(H−L), %D SMA3. Williams %R = K−100. CCI uses typical price and 0.015 times mean absolute deviation. ROC 100(x/x[n]−1). AO SMA5 minus SMA34 of HL2 by default. |
| Squeeze variant | Compression flag 1 when 2 population σ < 1.5 mean true range. Momentum is fitted endpoint of close minus mean of midrange and SMA. No assertion of vendor parity. |
| Volume | OBV starts at zero, signed volume by close change. ADL accumulates V(2C−H−L)/(H−L), flat candles contribute zero. CMF divides rolling flow by volume. MFI divides positive typical-price flow by total absolute signed flow ×100. Volume SMA includes current bar, RVOL uses previous n. |
| Statistics | Population σ, Z=(x−mean)/σ and OLS fitted final value with intercept. Relative strength divides close by IHSG close on the same timestamp. No forward filling. |

## Harmonic Pro

Turn on Auto Harmonic in the catalog, open Info and expand Harmonic Explorer. Choose a row to locate it. Settings also live in the indicator legend. Save a configuration in Indicator Manager for reuse. The overlay uses main-chart history only. Manual patterns stay in the drawing archive.

Consecutive confirmed alternating pivots at two scales provide XABC or ABC. All lengths are absolute. For a bullish completion D lies below C and below B. Mirror for bearish. Shark letters are OXABC. No forced endpoint. Default minimum 1 bar, maximum 100 per leg, 4% and 8% swings. ATR option uses 14 bars. Equal IDs across scales retain first detection.

| Family | AB/XA | BC/AB | CD/BC | AD/XA |
|---|---|---|---|---|
| ABCD | — | .382–.886 | 1.13–2.618 | CD/AB = 1 |
| Alternate ABCD | — | .382–.886 | 1.27–4.236 | CD/AB = 1.27–1.618 |
| Gartley | .618 | .382–.886 | 1.13–1.618 | .786 |
| Bat | .382–.50 | .382–.886 | 1.618–2.618 | .886 |
| Alternate Bat | .382 | .382–.886 | 2–3.618 | 1.13 |
| Butterfly | .786 | .382–.886 | 1.618–2.24 | 1.27–1.41 |
| Crab | .382–.618 | .382–.886 | 2.618–3.618 | 1.618 |
| Deep Crab | .886 | .382–.886 | 2–3.618 | 1.618 |
| Cypher | .382–.618 | XC/XA 1.272–1.414 | 1.13–2.618 | CD/XC .786 |
| Shark | XA/OX .382–.886 | AB/XA 1.13–1.618 | BC/AB 1.618–2.24 | XC/OX .886–1.13 |

Bands expand multiplicatively from L/(1+t) to U(1+t), default t=.03. The two final ratios each project a price interval from their own base. PRZ is their positive intersection, midpoint gives projected price. Dashed time extension is for layout only. Optional horizontal lines show the far invalidation edge and 38.2% reference toward the previous pivot. No trading promises.

- FORMING starts when the last pre-completion pivot is confirmed and a valid intersection exists.
- PRZ_REACHED records observed candle range intersection. A gap through the far edge invalidates.
- CONFIRMED requires the next opposite pivot inside the zone and its later directional confirmation. Occurrence date is not signal date. Confirmation is terminal.
- INVALIDATED follows an extreme beyond the far edge or next pivot outside the zone. EXPIRED follows a timeout measured from the last anchor. Timeout takes precedence. Rescanning changed settings or revised history can change results. Scrolling and overlay limits can hide old results.
- Score is rounded 100 × (0.55 ratio fit + 0.20 convergence + 0.10 geometry + 0.15 timing). Fit is 1 minus mean absolute log distance to nearest permitted ratio divided by log(1+t), zero error inside a band. Convergence is 1/(1 + width / completion length). Geometry is 1 for admitted anchors. Timing is shortest/longest pre-completion leg in bars. Projections use estimated terminal ratios until confirmation. No sample frequencies or win probabilities.

## Chart geometry

Double reversals require two similar extremes (2% default). Head and shoulders uses five pivots with matched shoulders and a head exceeding both by tolerance. Breaks use close beyond the intervening pivot or sloped neckline. Geometry uses three highs and three lows, lines through outer touches and interior residual within tolerance. Flatness uses endpoint drift within tolerance times latest pivot price. Triangle slopes converge with zero or opposite signs. Same-slope narrowing below 80% initial width is a wedge. Widening above 120% is broadening. Remaining parallel and flat cases are channels or rectangles. A preceding pole over twice channel width with consolidation duration up to three pole durations admits countertrend flags or convergent pennants. Score is 100 minus up to 50 for normalized touch residual. First close outside during observation confirms, or invalidates on wrong side. Crossing lines or exceeding initial span capped at 80 bars expires. Recent non-overlapping setups take priority. These are GOZI heuristics. Legacy snapshot mode is separate.

## Evidence and limits

Run tests/swings.cjs, studies.cjs, pro.cjs, shapes.cjs, harmonics.cjs and benchmark.cjs in Node. Run tests/parity.py with pandas and Node for population deviation, Z-score, WMA, regression, ROC and bandwidth at 1e−9 absolute tolerance. Use tests/advanced.py on a generated demo via GOZI_DEMO_URL. tests/private_browser.py accepts GOZI_PYTHON for a separate backend interpreter. Screenshots use simulated prices.

Synthetic 320-bar medians over 21 runs on this workspace were 14.26 ms for 34 studies, 0.99 ms for harmonic evaluation and 0.30 ms for chart shapes including pivots. Chromium smoke at 1440/1920/390 measured 979/747/665 ms to initial data, 209/155/99 ms to switch, 22.88/32.05/24.73 ms per replay step. These single-run figures are not guarantees. Existing multi-chart lifecycle test held 28 canvases and 756 listeners over repeated changes. Additional panes consume vertical space. Only the main chart has full studies. Replay currently rebuilds bounded history. Sector RS, KDE, independent Fibonacci clusters, 5-0, triple reversals, automated wave counts, Gann and expanded position tools remain open. Full reference parity for all legacy and new indicators, adjusted returns and slippage are unresolved.

## K2 measurement limits

Screener ranks ATR14 as a percentage of close on available snapshots. The 52-week panel requires the full window against observed IHSG sessions. Calendar results use aligned observations. Neither ranking nor calendar summaries are entry rules.

# Graphite Intelligence · v1.5

## Research navigation from v1.6.0-a

Use the global menu for Advanced Screener, Symbols Explorer or Watchlist. In Chart the right rail has separate actions for all three. Select the funnel, type in Find preset and choose a matching setup. Use Columns to edit the table and Scope & settings to change universe, membership, ranking horizon or stale inclusion. Snapshot RVOL uses the archive’s vol_ratio field. The separate calculated relative-volume study retains its own parameters.

Maximize and Chart + scan move the same view. Basket restrictions survive this trip. Remove a basket using its × chip to return to the wider universe. A reload restores saved rules and columns. Temporary search text, the current basket and selected result belong to the open view. Personal CSV export remains local. The screenshots below document the previous release.

## Research workflow

Open **Advanced Screener** or type FILTER in Ctrl+K. Choose a preset, edit it in Filter Builder, and press Run scan after changing conditions. Search the field library or choose a field in a rule. Enter a number, two comma-separated bounds or a literal text value. Use + Group to nest OR within AND or vice versa. Click column titles to sort. Results include daily snapshot columns and daily rule fields. Select a row for the inspector and matching conditions with the evaluated timeframe. Open chart navigates to the daily chart. Classic filters below the workspace and the compact chart drawer retain the original signal families.

Symbols and Watchlist can stay open independently. Use stars to edit the current list and Screen list to restrict the universe. Existing chart-side controls manage named lists. Click the basket chip to clear the restriction. Resize side panels from their lower corner on desktop. Saved filters, layout and basket edits stay in browser preferences. CSV export is for personal snapshots only and uses the currently filtered and sorted results across pages.

Ctrl+K commands include SYMBOLS, LISTS, FILTER, SECTORS, THEMES, HEAT, MOOD and SCAN.MOMENTUM. HELP lists all preset commands. The original SCAN shortcut remains available.

## Screening contract

A rule tree contains join AND or OR and at most 16 children per group, with up to two nested group levels. Leaf keys must exist in the field registry. No code evaluation. For example

```json
{"join":"AND","rules":[
  {"tf":"1d","key":"rsi","op":"cross above","value":"50"},
  {"join":"OR","rules":[
    {"tf":"1w","key":"state","op":"is","value":"CONFIRMED"},
    {"tf":"1m","key":"rsi","op":"between","value":"50,75"}
  ]}
]}
```

- Available frames are 1d, 1w and 1m. Every run requires a daily row. By default each requested frame must match the corresponding IHSG label. Include stale permits older observations. Aggregate frame dates can be period labels and do not independently prove closure. Relative ranks always require current daily observations.
- Missing inputs evaluate to unknown. AND fails on any false condition. OR succeeds on any true condition. Remaining unknowns are excluded. Coverage reports stale, missing and unavailable cases separately. A zero is a value. Snapshot flags and confluence retain historical compatibility semantics. Market cap and ratios are profile snapshots with unverified effective dates.
- Canonical calculations use GOZI-TA-1.4.1 and default parameters. Select the same math mode and inputs on the chart. Study fields use the first plot except compression, which uses the second Squeeze plot. Warm-up follows the underlying series, including 20 closes for SMA20, 15 closes for RSI14 and 20 preceding volumes for RVOL. Crosses require both adjacent outputs and use fixed thresholds. No forward fill. Classic filters and archived columns may differ from recomputation.
- Harmonics and shapes use results detected in the trailing 250 bars. Conditions on one type and timeframe must hold on the same occurrence. Equivalent truth vectors collapse before searching up to 4096 tuples. Unresolved combinations are excluded. Results expose the latest matching event, which can be historical. Conformity is geometric. PRZ distance is 100 × max(0, low − price, price − high) / price. Target references reuse final-leg 33%, 66% and 100% projections. KDE and Fib columns select the closest of the default four levels over 150 bars. Structure uses the latest confirmed internal label.
- Daily rankings use 5, 21, 63, 126 benchmark bars or the last available prior-year close. Require exact endpoint dates. Excess return is simple return minus IHSG or equal-weight sector return, in percentage points. Percentile is 100 × (strictly lower count + half ties) / eligible population. Sector statistics require at least two members. Ranks are computed before filtering. Sparse history and corporate actions can distort returns.

## Market session and sentiment

The previous Overview read IHSG from market_macro.json (17 December 2026). The main IHSG history and coverage were already dated 18 December. Overview now derives domestic level, prior close and performance from charts/IHSG.json and accepts breadth only when coverage.as_of matches. International observations retain their original dates. The turnover proxy sums available tx_miliar values, not an official exchange total. Heatmap groups profile sectors. Tile growth is proportional to square root of size within a group with a readable minimum. RVOL coloring centers on one. Missing size receives minimum space.

Calculate breadth & sentiment loads local histories in batches. Exact benchmark-date joins require a current observation and previous session. New highs and lows compare high and low to the preceding 20 complete bars. The advance–decline line accumulates eligible daily net advances. The last confirmed structure distribution counts internal HH, HL, LH, LL and equal pivots when available.

|Component|Observation|
|---|---|
|Momentum|IHSG simple return over 20 sessions|
|Breadth|(Advancing − declining) / paired observations|
|Price strength|(New highs − new lows) / eligible 20-bar histories|
|Volume|(Up volume − down volume) / total directional volume|
|Inverse risk|Negative population standard deviation of 20 IHSG log returns|

Each component receives 20% after midrank normalization against at least 60 valid prior sessions in the previous 120 slots. No current observation enters its reference sample. Paired counts, volume counts and high/low coverage must each reach max(20, half of membership rounded up). Zero directional volume or any missing component prevents publication. Score bands start at 0, 20, 40, 60 and 80 for Extreme Fear through Extreme Greed. Basket scores retain IHSG momentum and risk, with local breadth, price strength and volume. They describe participation in a market context. No predictive calibration or external index equivalence. Charts omit unavailable samples. Historical membership is reconstructed from today's archive, with survivorship and coverage bias.

## Sector Intelligence

Choose a universe and use Calculate rotation to compute local trails. Original archived trails are shown separately by default for proxy groups where available. The selected interval and return window apply to recalculated results. The constituent list always identifies its daily session. Positive breadth in the matrix uses the chosen return window. Select the matrix, graph or tile to inspect members and launch a restricted scan.

For each benchmark endpoint, use the same members with exact prices at t, t−w, t−4 and t−4−w. Require at least half of the basket. Growth is the arithmetic mean of member end/start ratios. RS = 100 × growth / IHSG growth. Momentum = 100 × RS(t) / RS(t−4) on the same member set. Quadrants split at 100. Only trails reaching the requested last benchmark date appear in calculated rankings. This is equal-weight research, without official sector index or proprietary JdK parity.

|Universe|Baskets|Unique symbols|
|---|---:|---:|
|Archived IDX proxy samples|11|39|
|Profile sectors|11|912|
|Profile industries|112|912|
|Archived themes|4|21|
|Archived groups|10|47|
|Profile-derived themes|31|770|

Membership comes from archived market_macro.json member lists and screener_idx.json profiles. Effective dates and official complete IDX or subindustry mappings are unavailable. No inference from ticker names. The fixed industry matching rules in src/analysis/breadth.js allow overlapping groups, for example shipping and logistics. No separate digital bank, battery chemistry, SOE or similar tag without supporting membership. Personal baskets accept only available equity symbols and are local to the browser. No foreign-flow series.

## Validation

Run the Node suites, then `node tests/intelligence.js SNAPSHOT/data` for an offline aggregate benchmark. With a local synthetic build served at GOZI_DEMO_URL, run tests/research15.py and tests/markets_demo.py using Python Playwright. tests/scan_export.py checks the three-frame result count and temporary CSV. tests/market15.py uses the recovered initial snapshot on loopback port 8787. It does not capture market data. The two-symbol public demo cannot meet minimum sentiment coverage. Rotation screenshots use explicitly marked in-memory synthetic memberships.

|View|Before|After|
|---|---|---|
|Screener|[Classic](screenshots/v1.5/before-screener.png)|[Full](screenshots/v1.5/screener-1440.png) · [Mobile](screenshots/v1.5/screener-390.png)|
|Chart drawer|[Chart](screenshots/v1.5/before-chart.png)|[Compact](screenshots/v1.5/compact-1440.png)|
|New panels|—|[Builder](screenshots/v1.5/builder-1440.png) · [Lists](screenshots/v1.5/lists-1440.png)|
|Overview|[Previous](screenshots/v1.5/before-overview.png)|[Overview](screenshots/v1.5/overview-1440.png)|
|Rotation|[Previous](screenshots/v1.5/before-rotation.png)|[Rotation](screenshots/v1.5/rotation-1440.png) · [Themes](screenshots/v1.5/themes-1440.png) · [Mobile](screenshots/v1.5/rotation-390.png)|
|Disclosure coverage|—|[Dividends](screenshots/v1.5/dividends-1440.png) · [News](screenshots/v1.5/news-1440.png)|

## v1.6 A · Synthetic UI evidence

These permanent images reproduce the builds locally. Separate live evidence is available in the deployment test artifacts for 30 days.

[Legacy rail](screenshots/v1.6/before.png) · [Compact](screenshots/v1.6/compact.png) · [Advanced](screenshots/v1.6/advanced.png) · [Builder and inspector](screenshots/v1.6/builder.png) · [Symbols](screenshots/v1.6/symbols.png) · [Watchlist](screenshots/v1.6/watchlist.png) · [Settings](screenshots/v1.6/settings.png) · [Chart](screenshots/v1.6/chart.png)

## RC2 navigation

Use Presentation in Advanced Screener to change views. Choose comparison and seasonality in Workbench. Open Tools in Chart for sizing and recent symbols. Personal adds notes and alerts. Compact Summary and Filter Builder share one slot. Settings exports selected preferences. See [coverage](../NEXT_SPRINT.md).

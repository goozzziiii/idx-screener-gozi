# GOZI Graphite Pro — Master UI/UX Design Blueprint

Owner-approved design direction, RC4. This is the UI/UX implementation contract. Preserve existing engines, numerical contracts, privacy boundaries and supported capabilities. No new analytical engines or operational activation in this sprint. Baseline RC4 app c5b0ca72, docs e0c41d94; inspect current checkout before editing.

## 1. Product principles
Discoverable, contextual, progressive, connected, data-driven, professional, responsive, transparent. Premium means precision, density, readability and fluidity, not decoration. Vela-inspired workspace ergonomics, TradingView-inspired chart usability, institutional research presentation; no framework migration or copied branding.

## 2. Design system
- Canvas #101318; surface #161B23; elevated #202630; border #303844; primary amber #F5AD32; analytical blue #8CB8E0; positive #26A69A; negative #EF5350; neutral #9CA3AF.
- Inter or existing equivalent; tabular numerals. Workspace heading 20–24px; section 15–18px; body 13–14px; table 12–13px; metadata 11–12px. Maintain accessible contrast.
- Spacing 4/8/12/16/24/32px; radius 4–8px; desktop toolbar 32–40px; mobile targets >=44px; transitions 100–180ms, reduced motion supported.
- Restrained borders, minimal shadows, no excessive cards, gradients, glow, glassmorphism or oversized headings. Consistent buttons, tabs, inputs, menus, tooltips, tables, dialogs, focus states and numerical formatting.

## 3. Application shell
Desktop: global topbar (search, symbol, workspace, system controls), collapsible navigation, main workspace, optional resizable contextual right panel, bottom status bar (market status, freshness, build). Preserve chart space and dual chart toolbars. Mobile: Market / Chart / Discover / News / More bottom navigation; Research and System accessible through More and search. Use full-screen panels or bottom sheets for complex controls. No horizontal page overflow; tables may scroll within their own region.

Navigation groups: Market (Overview, Sector Rotation, Dividend Calendar, Economic Calendar); Chart (Chart, Symbols Explorer, Watchlist); Discover (Advanced Screener, Financials); Research (Research Center, Backtest, Correlations, Market Network, Seasonality); News (News Intelligence); System (Settings, Feature Directory). Registry is source of truth; reconcile all supported routes, avoid duplicate/orphaned controls.

## 4. Market Overview
Desktop layout: first row IHSG quote and sparkline, sentiment gauge, breadth; next row readable Daily Market Brief and sector leadership; then sector heatmap, opportunities, breadth history/statistics, news highlights and economic context. Mobile stack in that order. Above-fold focus on market understanding, not long opportunity lists. Brief uses plain language and descriptive evidence, not predictions. Breadth segmented bar with counts and denominators; MA20/MA50 participation; sector strongest/weakest with coverage. Opportunity preset tabs and compact sortable rows with symbol, relevant metrics, value proxy, contextual chart/screener actions. Collapse methodology and coverage diagnostics. Historical data badge and observation date visible. Example RC4: IHSG +2.57%, sentiment 52.667 neutral, breadth 304/188/121, MA20 16.8%, MA50 18.6%; do not hardcode these values.

## 5. Sector Rotation
Large RRG canvas with four quadrants, readable labels, benchmark, timeframe, tail length, sector selection and single-trajectory highlight. Below/alongside: sector position, direction, return and coverage table; contextual constituent navigation. Avoid overlapping trajectories; preserve proxy basket methodology and limitations. Keyboard-accessible selection.

## 6. Dividend Calendar
Upcoming / History / Calendar views, symbol search, date filters. Compact event metrics when available. Table: ticker, cum/ex/payment dates, dividend per share, yield only with valid price basis, source. If no verified feed, show explicit unavailable state, not zero events or fabricated schedule.

## 7. Economic Calendar
Separate Upcoming events and Macro data. Country, impact and date filters where supported. Event schedule requires verified release dates; historical observations display period, units, source, timestamp separately. No inferred release dates. Informative empty states.

## 8. Main Chart
Topbar symbol search and workspace; visible toolbar timeframe, Indicators, Compare, Replay, screenshot and existing tools. Left drawing toolbar, dominant chart canvas, right compact contextual toolbar (watchlist, symbols, screener, news, objects and existing capabilities). Bottom quick date ranges and settings; status bar market pulse/freshness. Floating drawing properties; preserve drawing/indicator state, undo/redo and existing keyboard shortcuts. Compare must be directly visible, not buried in overflow. No chart engine replacement.

## 9. Multi-Symbol Comparison
Search/add/remove/hide instruments, color legend, benchmark selection, normalization mode. Base 100, cumulative price return %, relative strength ratio, existing excess-return mode; raw prices only with appropriate separate scales if supported. Overlay or dedicated pane according to existing engine. Common date, aligned observations and price basis explicit. Do not confuse price return with total return. Adding comparison must not replace primary symbol.

## 10. Compact Screener
Two explicit tabs: Filter Builder and Summary. Filter Builder contains preset, independent timeframe, filters, coverage and compact result list. Clicking any ticker updates main chart immediately but NEVER switches to Summary. Preserve active tab, filter state, results, pagination, scroll, chart timeframe and indicators. Summary opens only on explicit click and shows current symbol context. No obstructive mini-chart overlay. Prevent label overlap. Test sequential ticker selection.

## 11. Symbols Explorer
Search by ticker/company/sector; supported universe filters; sortable compact table with ticker, company, sector, freshness and watchlist action. Row opens chart; star toggles watchlist independently. Only expose verified index memberships and available filters.

## 12. Watchlist
Compact sortable symbol/price/change/trend table, existing list management, contextual notes and alerts. Click symbol updates chart. Sparkline only from real available observations. Preserve list and scroll state.

## 13. Advanced Screener
Preset-first discovery (momentum, CRT, oversold, harmonics, volume, relative strength where supported). Active filter chips, clear/reset, independent timeframe, run scan. Advanced Rule Builder accessible on demand, existing AND/OR and filter capabilities preserved. Group filters by Technical, Pattern, Volume, Relative Strength, Financials, Market Context. Results dominate workspace; sortable configurable columns, existing export, coverage and exclusions. Clicking ticker navigates contextually without destroying scan state.

## 14. Financials
Header symbol/company, chart action; Overview, Valuation, Profitability, Growth, Balance Sheet, Dividends sections/tabs based on available data. Key metric grid with consistent units and decimal formatting. Clearly flag anomalous PBV and missing reporting/publication dates. No invented financial history or charts. Raw values and anomaly diagnostics accessible without dominating summary.

## 15. Research Center
Question-based entry tiles: Pattern Research (what happens after a pattern?), Strategy Backtest (how did a strategy perform?), Market Relationships (how are assets related?), Strategy Validation (is the result robust?), Seasonality (time-based patterns?), Custom Research (define a hypothesis). Each routes to existing engines. Simple defaults and expandable advanced controls. Preserve research library and existing supported export.

## 16. Historical Event Study
Configuration: pattern, timeframe, forward horizon (1/3/5/10/20/60 with correct units), universe, date range, benchmark; advanced event confirmation, overlap handling, confidence interval method, regime and existing options. Show natural-language research question. Results: sample size, positive-return rate, mean/median, uncertainty, benchmark-adjusted returns, forward-return curves, distributions, MFE/MAE, event list and methodology. Positive-return rate is not strategy win rate. Clearly label synthetic vs historical data and insufficient samples. No fabricated results.

## 17. Strategy Backtest
Structured configuration sections: strategy, instrument/timeframe/date range, capital, risk, entry/exit/SL/TP, execution assumptions, fees/slippage and advanced settings. Existing script editor accessible without squeezing it into narrow panel. Run action clear; results open dedicated workspace. Preserve execution semantics; surface actual fill and target basis explicitly (including signal-close vs next-open distinction), defer formula changes to audit.

## 18. Performance Analytics
Dedicated results view, not cramped modal. Tabs: Overview (key metrics, equity curve, benchmark, concise descriptive interpretation); Performance (drawdown, monthly/annual heatmaps, distributions, MFE/MAE, duration, all existing metrics); Trades (sortable ledger, entry/exit, fees, net P&L, R, exit reason, chart navigation); Robustness (OOS, walk-forward, sensitivity, bootstrap/Monte Carlo where supported); Methodology (data provenance, assumptions, limitations, reproducibility). Preserve numerical parity. No conclusions unsupported by sample or tests.

## 19. Correlations
Matrix with diverging scale for negative/positive values, legible labels, Pearson/Spearman selection, timeframe and observation count. Click cell opens pair details, scatter and rolling correlation. Show alignment/missing data. Correlation is not causation.

## 20. Market Network
Large network canvas, clear MST / Threshold Network / Clusters / Dendrogram views. Distinguish MST from threshold-filtered edges. Node selection, centrality, edge details, eligible/excluded assets and diagnostics. Avoid clutter, preserve existing mathematical contracts and negative-edge semantics.

## 21. Seasonality and other statistical views
Monthly returns, annual/monthly heatmaps, distributions and sample statistics; accessible through Research Center. Existing scatter, leaderboards, multi-timeframe matrix, breadth, relative strength and other visualizations must remain discoverable. Label sample coverage and uncertainty. No fabricated plots.

## 22. News Intelligence
Desktop three panes where space allows: filters/topics, headline feed, Reader Mode. Mobile sequential navigation. Market / Company / Sector / Macro / Commodities categories only where supported. Daily News Brief, catalyst groups, source, publication timestamp, ticker/sector classification, original source link and related articles. Company context must not silently show general news as issuer-specific. Full text only if authorized and available; otherwise headline/description and source link. Archive/live status clear. No new ingestion in this sprint.

## 23. Feature Directory and Command Palette
One capability registry drives navigation, directory and Ctrl+K. Search names, aliases and natural user intent (CRT, compare IHSG, lot, harmonic, backtest, etc.). Show concise purpose, location and actual availability. Every supported capability has a discoverable route; no duplicate or orphaned features. No misleading placeholders.

## 24. Settings and Data Health
Appearance, Chart, Preferences, Data & Sources, System. Data Health: aligned/behind counts and denominators, observation date, last successful refresh, source status, news coverage, build version and diagnostics. Distinguish universe total vs eligible. Show accurate environment/build metadata; do not label deployed production as development/local. Diagnostics belong here, not above-fold Market Overview.

## 25. Existing utilities
Contextual Chart Tools drawer: position size, RR, fees, average down; indicator templates in Indicators; workspace presets in workspace settings; drawing properties floating toolbar; symbol notes and local alerts in watchlist/symbol context; session clock status bar; ATR and 52-week high/low in Discover; return heatmap in Market/Research; backup/restore in Settings. Preserve availability/privacy restrictions. Inventory additional existing utilities from registry. Respect owner exclusions already recorded in repository; do not restore removed navigation.

## 26. Shared state contract
Shared active symbol, independent workspace configuration. Screener ticker click updates chart only; Summary explicit. Financials and Company News inherit active ticker on contextual navigation. Research receives ticker/timeframe as defaults without mutating chart. Chart layout/drawings/indicators persist. Screener timeframe independent. Comparison does not replace primary symbol. Preserve scroll and filters on return. Handle asynchronous race conditions and keyboard navigation.

## 27. Loading, empty, error and stale states
Consistent skeletons, informative no-match state with filter adjustment, source-unavailable state with last good snapshot and diagnostics, historical/stale badges with exact dates. Distinguish missing from zero. No raw exceptions or fake active status. Preserve accessible focus and reduced motion.

## 28. User journey
Market understanding -> discover opportunities -> sequential chart inspection -> compare IHSG -> company financials/news -> event study/backtest -> interpret evidence. Each transition discoverable and context preserving. Beginner can start without documentation; advanced user can reach full controls.

## 29. Visual acceptance gate
- Visibly redesigned Market Overview, readable typography without zoom, strong hierarchy.
- Compare visible on chart toolbar; Filter Builder never auto-switches.
- Question-based research discovery and structured performance views.
- All supported capabilities discoverable via directory and aliases.
- News context correct; calendar empty states informative.
- Mobile touch ergonomics, no overlapping controls, no page overflow.
- Shared symbol state and independent settings verified.
- Advanced controls retained, provenance/units/freshness consistent.
- No analytical functionality lost or material chart performance regression.
- Before/after rendered screenshots at representative desktop (1440x900, 1920x1080) and mobile (390x844), actual visual inspection, targeted regression and numerical parity tests. Automated pass alone is not visual acceptance.

## 30. Implementation sequence and budget
D01 tokens/shell; D02 chart/compare/compact screener; D03 market/rotation; D04 advanced screener/watchlist/symbols; D05 research/results; D06 financials/news; D07 calendars/settings/utilities; D08 directory/contextual navigation; D09 mobile; D10 visual regression and owner UAT. Approximately 30% remaining five-hour allowance at sprint start: prioritize coherent completed workspaces over superficial changes everywhere. Recoverable checkpoints. Report exact unfinished items. No operational activation, Cloudflare changes, new data sources, scheduler setup, native Windows verification or independent release audit this sprint. Keep RC status. Commit/push verified changes using existing workflow.

## 31. Design reference and limitations
This Markdown is the textual implementation contract reconstructed from the approved interactive conversation blueprint. The original interactive mockups are not executable frontend assets and are not embedded here. Layout descriptions replace them; sample figures are illustrative/historical, not production constants. Codex should inspect rendered UI and use the visual hierarchy specified above, not claim pixel-perfect matching to unavailable images. Final visual acceptance remains with owner.

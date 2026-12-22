# Graphite Pro · RC4 UI checkpoint

Baseline e0c41d94, local branch backup/graphite-e0c41d94. Checkpoint 389cea1a introduced the shared styles, toolbar Compare, explicit Compact Summary, full-screen performance view and research links. [4f8d0c81](https://github.com/goozzziiii/idx-screener-gozi/commit/4f8d0c81) aligns tokens and layout with the owner's Markdown blueprint. No analytics, price sources, deployment policies or scheduler changes.

[Before and after](screenshots/pro/) · chart, Overview, Advanced Screener, Research Center, Workbench and Settings. Synthetic local assemblies at 1440×900, 1920×1080 and 390×844. The quote, sentiment and breadth row precedes the brief. The synthetic sample cannot supply a valid sentiment score. The mobile notice now occupies its own row below the five destinations. Compact row selection keeps the active filter panel and updates the selected row without replacing the result table. Research starts with the active pane's equity and interval where supported. Performance section links navigate the completed run and ledger without re-execution.

Chromium checks passed for graphite_release, graphite_pro, rc4_browser, intelligence_release, performance_browser, productivity_browser, pages_navigation and private loopback rc4_personal and personal_brief. Sequential TEST → DEMO → TEST retained Filter Builder. A twelve-pair alternating local comparison at 1440×900 measured median shell plus chart data 609 → 535 ms and ticker change 78 → 80 ms. Short local samples cannot establish production speed.

## Remaining design work before owner sign-off

- Shell and mobile · consolidate registry definitions, complete global status bar and symbol controls, review small chart targets against 44 px and complex mobile sheets. Chart Discover opens the compact scan. Other workspaces link to Advanced Screener.
- Market · finish heatmap and opportunity ordering, sortable opportunity rows, rotation trajectory labelling and individual workspace keyboard checks. The first row uses a meter where sentiment is available. The detailed gauge is still in Sentiment.
- Discover · existing advanced filters, symbol lookup, watchlist and correlation/network screens share the theme. Dedicated filter grouping, company/sector lookup, watchlist contextual actions and network view controls need separate UAT.
- Research · full-screen section links rather than independently filtered panels. Remaining items include ledger sorting, per-trade fees and chart jump, forward curve display, more complete state restoration and methodology presentation.
- Financials, News, calendars and Settings · shared hierarchy and styling only. Dedicated financial sections, three-pane Reader, date and release filters and grouped settings are outstanding. Review empty and historical states across these routes.
- Keep RC status. Operational activation, Workers, Windows and independent release audit remain deferred. Roll back via reviewed reverts of 4f8d0c81 then 389cea1a and rerun deployment gates.

[Pages deployment](https://github.com/goozzziiii/idx-screener-gozi/actions/runs/50996549209) and [published SHA and navigation checks](https://github.com/goozzziiii/idx-screener-gozi/actions/runs/50996989077) passed for 4f8d0c81.

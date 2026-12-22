# v1.6 · Acceptance record and next checks

## Graphite RC4 · v1.6.0-rc4 · c5b0ca72

[Capability matrix, evidence and release gates](docs/rc4-release.md). Independent audit and blocker fixes only, followed by v1.6 freeze. Verify Worker ownership, bindings, access and build. Resolve provider and legacy publication rights. Witness an authorized incremental session, cache invalidation and hourly news intake. Validate the Windows tasks on the target laptop. Retain the synthetic Pages allowlist and preserve historical checkpoints.

## Graphite RC3 · v1.6.0-rc3 · c03fdbfc

[Daily Market Brief, setup baskets, News Reader, Personal cache and validation](docs/market-intelligence-rc3.md). Next gate is owner UAT and independent audit. Live market and news permissions, Workers access and native Windows validation remain open. No stable promotion.

[RC2 owner checklist](docs/graphite-release.md) supersedes K2 and UAT1 navigation expectations. P01 is archived and excluded from active scope. Preserve existing browser records. Verify the authorized Workers endpoint and Windows installation before promoting RC2.

Resumed at ac4af77e7da638df935bb48ed9ed09a07c0a2118. Remote backup branch `backup/v1.6-d1-ac4af77e` protects the committed base. The interrupted report, fixtures, browser test and synthetic captures were recovered in 54ddfcbe. A–C retained. See [research methods](docs/quantitative-research.md), [execution and performance](docs/backtest-methodology.md) and [earlier navigation evidence](PROJECT_STATUS.md).

## Research checkpoints

| Phase | Pushed change | Acceptance boundary |
|---|---|---|
| D1 · 54ddfcbe | Performance reads the executed single-instrument ledger and realized curve | NumPy/pandas parity on 300 synthetic bars and 150 trades. Total +63.7467%, benchmark +29.9%, worst drawdown −1.1017%, Sharpe 2.6401. Fixture only. Unrealized drawdowns can be larger. |
| D2 · f99d4385 | Run robustness checks on built-in next-open templates | Fixed 60/20/20 segments, one-bar embargo, expanding validation, training sensitivity and seeded circular blocks. Resampling checked independently. Prior inspection invalidates a pristine holdout. |
| E · 99bd8b19 | Market → Correlations | Return ranks and Pearson checked against pandas. Up to 24 assets. Pairwise availability can differ. |
| F · dbf67217 | Market → Market Network | Shared observations, average linkage and minimum spanning tree fixtures. Stability remains descriptive. |
| G · ab4c7f30 | Workbench → Run research | Personal studies reuse local event engine. Bounded study types, up to five symbols for Node studies. Public demo uses synthetic data. |
| H · 1221404a | Overview → breadth and sentiment → forward research | Purged temporal comparison and component sensitivity. Fixed weights. Sparse regimes cannot establish predictive power. |
| I · 20987de9 | Sector Rotation → calculate → quadrant outcomes | Descriptive basket transitions. Present-day membership can bias historical estimates. |
| J · 662809dc | Settings → Data health | Validated owner CSV staging with separate SQLite and recovery. Partial. No automatic sources or general point-in-time joins. |

## K · Productivity and visualization acceptance

Paths below are relative to src unless prefixed by tests or backend. File groups include new and modified files. Shared wiring uses index.html, app/main.js, app/analytics.js, app/shell.js, styles/research.css and backend/gozi/build_info.py. Tests below passed. “MVP” covers the specified lightweight interaction only. Partial also denotes incomplete end-to-end verification.

| Group | Files and reused functionality | Test evidence under tests/ |
|---|---|---|
| S · 08375cc7 | app/scan-views.js, app/intelligence.js reuse active scan rows and snapshot fields | views_browser.py switched all modes with zero additional requests at 390 and 1440 |
| C · e6cf6b7a | analysis/calendar.js, app/calendar.js, app/workbench.js, app/market-intelligence.js reuse aligned histories and relationships | calendar.cjs, productivity_browser.py at both widths |
| T · b64041e7 | analysis/trade-math.js, app/tools.js, features/controller.js, app/studio.js, app/layouts.js reuse ticks, chart state and preferences | trade-math.cjs, tools_browser.py at both widths |
| J · 895f6803 | analysis/journal.js, app/journal.js, analysis/performance.js share closed-trade metrics and T fees | journal.cjs, journal_browser.py including reload and CSV round trip |
| B · 03a3c68d | app/settings-transfer.js, app/shell.js reuse preference storage | preferences_browser.py including rejection of journal data, pages_navigation.py for public routing |
| H · 662809dc | backend/gozi/enrichment.py, backend/gozi/local.py, app/health.js reuse local audit | test_enrichment.py and local health smoke |

| ID | Baseline → UI and status | Evidence and limit |
|---|---|---|
| P01 | Planned → Personal Trading Journal Lite · MVP | J. Manual closed longs, single-line CSV. Reimport appends records. |
| P02 | Tick rules → Chart → Tools sizing · MVP | T. Risk and capital caps, off-tick rejection. No fills. |
| P03 | Trade assumptions → Tools targets · MVP | T. Multi-target long and short arithmetic only. |
| P04 | Pair inspection → Workbench comparison · MVP | C. Up to ten plus IHSG. Beta needs 20 aligned returns. |
| P05 | Calendar records → exchange clock · conditional | H and uat_boundaries.py. Listed holiday, countdown, active and unknown states tested. Authoritative calendar required. |
| P06 | Local preferences → Personal Tools alerts · MVP | T. Add, disable, delete and log tested. Observed closes on load or explicit checks only. |
| P07 | Preferences → Personal Tools notes · MVP | T. Autosave, reload and delete verified. Export remains private. |
| P08 | Indicator sets → Studio · MVP | T, B and uat_persistence.py. Save, rename, reload, restore configuration and delete passed. |
| P09 | Workspaces → per-tab width · MVP | T, B and uat_persistence.py. Saved Screener width and visibility, rename, reload and delete passed. Other panel combinations need laptop checks. |
| P10 | Symbol loading → Tools recent history · MVP | T and uat_persistence.py. Clear, 21 loads, 20-item retention, reload and jump tested. |
| P11 | Execution fees → Tools transaction values · MVP | T. Net fee fixture passed. Configure broker rates locally. |
| P12 | New weighted purchase cost → Tools · MVP | T. Weighted cost fixture passed. No holdings ledger. |
| P13 | Return series → Workbench seasonality · MVP | C. Positive fraction uses 95% Wilson intervals at n ≥10. Serial dependence limits interpretation. |
| P14 | Backtest heatmap → Workbench instrument calendar · MVP | C. Edge periods marked incomplete. |
| P15 | ATR14 → Screener ranking · MVP | S. ATR divided by close × 100. Available snapshots only. |
| P16 | Historical closes and ranges → Overview 52-week range · MVP | C. Requires full window and observed benchmark sessions. Exchange calendar gaps may remain. |
| P17 | Audit → Settings health · conditional | H. SQLite health, coverage, refresh metadata and source tested. Live access unverified. |
| P18 | Independent preferences → Settings backup and restore · MVP | B. Versioned allowlist. Restricted to supported settings. |
| V01 | Existing Overview tiles → Screener heat · MVP | S. Loaded metrics only. |
| V02 | Frame snapshots → Screener matrix · MVP | S. First 100 matches, missing fields blank or dash. |
| V03 | Numeric fields → Screener scatter · MVP | S. Canvas verified. No statistical fit. |
| V04 | Scan values → Screener histogram · MVP | S. Ten bins. |
| V05 | Sortable table → Screener leaderboard · MVP | S. Current filter scope. |
| V06 | Group metadata → Screener and Rotation · MVP | S and uat_demo.py. Shared daily sector and industry summaries. Current membership, independent of rotation interval. |
| V07 | Existing Overview breadth → forward research · MVP | app/market-intelligence.js, analysis/regimes.js. breadth.cjs and regimes.cjs. Coverage dependent. |
| V08 | Relative fields → Workbench vs IHSG and Correlations excess · MVP | C and app/relationships.js. relationships_browser.py. Aligned dates only. |
| V09 | Fixed columns → Screener field selectors · MVP | S. Loaded numeric fields only. |

## Release gate and continuation

Local build and vendor check, 49 Python tests, 21 Node suites, parity.py, reference.py and levels_reference.py passed. 24 browser scripts passed plus performance_browser.py at 1440, 390 and 1920. Browser verification covers selected flows. No native Windows or authorized live provider test. Synthetic publication does not remove older files from Git history. Keep local exports outside Git.

[Owner UAT checkpoint 9f408b32](docs/uat-v1.6.md) supersedes the K2 pending UI checks. Resume from current main and review owner feedback on this build. Preserve the Personal boundary. Verify the owner's Windows profile, calendar coverage, provider permissions and dated inputs before making operational or statistical claims. No new provider activation or next-version scope.

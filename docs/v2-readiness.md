# GOZI Terminal v2.0.0 · application release

The nine P1 items below were addressed after `168e18c3`. Overview and the brief show aligned coverage, Rotation explains empty quadrants, and Network states the shared-return minimum before calculation. Chart shortcuts scroll as one strip on phones. Matrix paging, unavailable ratios, the scatter selection key, mobile setup/results navigation and fixed report columns keep context visible.

Release checks cover the synthetic manifest, Personal loopback isolation, all three chart intervals and numerical parity. A four-calendar-day warning uses Jakarta dates and does not certify exchange completeness. A synthetic build or historical archive without a recorded import shows no successful refresh time.

The weekday Actions slots at 18:47 and 23:19 WIB run the public gate. [Run 52625377398](https://github.com/goozzziiii/idx-screener-gozi/actions/runs/52625377398) skipped OHLCV. Personal use alone does not establish automated retrieval or cloud retention rights. Keep Personal data outside Git and Pages. Verify the existing domain's authenticated hosting and storage bindings before enabling any private cloud intake. Older tracked archives remain in Git, outside the Pages allowlist.

Rollback by rebuilding the approved synthetic artifact from `backup/production-v2-88891602` or restoring that application tree in a new reviewed commit. Keep data and private storage intact. Verify the deployed SHA and navigation after publication.

## Development evidence before the P1 fixes

| Checkpoint | Verified scope |
|---|---|
| `7117dc37` | [Experimental fixed-book risk](v2-risk.md), signed exposure, concentration, attribution, drawdown and data-quality audit |
| `3c5f168a` | [Chronological validation](v2-execution.md), embargoed folds, training-only sensitivity, corrected SMA50 warm-up |
| `33d022c0` | [Trading workspace](v2-trading.md), pane and replay synchronization, future space, image export and gap-aware sizing |
| `33a65c56` | Factor Lab, IHSG volatility regime, cross-workspace research and bounded history cache |
| `a29ad899` | Endpoint ranks, paginated matrices, screen baskets, watchlist controls, active-pane selection, history retry and compact report tabs |

## Acceptance evidence

- Local build and vendor comparison passed. 62 Python tests, 26 Node suites and the parity, reference and levels-reference scripts passed. The reference set includes 36 studies. [Factor parity](../tests/test_factors.py) checks synthetic paths independently with pandas, NumPy and OLS. Fixtures include equal ranks, missing sessions, duplicate dates, nearly constant returns, invalid prices, a changed holdout, gap sizing and exact ledger arithmetic.
- Chromium 156 on Linux exercised 17 navigable routes at 1440×900, 1920×1080, 390×844 and 360×800. Checked active navigation, page width, headings, content, page errors and external requests. Visual inspection included light and dark research views, chart layout controls, mobile sizing and report navigation. Wide tables scroll within their panels. [Synthetic captures](screenshots/v2/) include the chart tools [before](screenshots/v2/before-size-390.png) and [after](screenshots/v2/after-size-390.png), [light theme](screenshots/v2/light-1440.png), [Factor Lab on mobile](screenshots/v2/lab-390.png) and [walk-forward controls](screenshots/v2/forward-360.png).
- Public tests used only the synthetic DEMO, TEST and IHSG build. The build identity and navigation check ran on loopback. Artifact tests reject an extra database, CSV, unlisted symbol or environment file. Personal tests used isolated profiles on the historical loopback server. Journal access, Notes, Alerts, storage corruption and retry paths were checked. No Personal screenshots were collected.
- Historical Personal snapshot through **2026-12-18**. The browser found 613 eligible equities from 918 over 63 sessions, excluding 305 stale snapshots. The daily top-quartile and positive-excess preset returned 153. A separate historical harmonic search found matches for 613 equities over 250 bars, including 329 whose latest matching event was invalidated. Historical matches do not establish current entry signals.

## Performance and interpretation

| Local measurement | Baseline | Candidate |
|---|---:|---:|
| Fresh chart, median ms | 797.5 | 824.5 |
| Switch DEMO to TEST, median ms | 114.5 | 111.5 |
| 918-file study, median ms | 3,212 | 2,757 |
| Retained JS heap delta after GC, MiB | 147 | 9 |

Browser measurements used identical synthetic JSON on loopback, one warm-up pair and eight alternating fresh-context pairs at 1440×900. HTTPS was blocked for both. Timing ended two animation frames after chart readiness or the updated ticker and price labels. First load increased 27 ms. The samples overlap and do not establish a significant speed change. Four repeated tab and four-pane cycles retained 28 canvases and 783 listeners. Heap rose from 9.68 to 10.23 MB during this short test. Longer sessions remain unverified.

Run `node --expose-gc benchmarks/v2_profile.cjs baseline` and repeat with `current` for the file study. Three paired runs used the same factor calculation and changed only the history adapter. Both produced 617 aligned close paths in the repository archive. This benchmark omits the Personal snapshot gate and uses a different archive. Its count is separate from the 613 above.

## Quantitative boundaries

- Factor Lab requires positive closes on every selected IHSG session. Active return is the difference of price returns in percentage points. Volatility and tracking error use sample SD of daily returns or daily active returns times √252. Beta uses sample covariance divided by benchmark variance. Undefined correlations and zero-variance benchmark betas remain unavailable. The 20-day volatility regime uses a mid-percentile against 60–252 prior overlapping windows, excluding today's window. Quiet is at or below 20 and Elevated at or above 80.
- Screener ranks compare matching endpoints and allow intervening gaps. Percentile is 100 × (number below + 0.5 × number tied) / sample size. Sector ranks require at least two names. Factor Lab reranks within its eligible basket. Filtering its table by ticker preserves those ranks.
- IHSG dates are observed sessions. Complete exchange calendars, historical constituents, revision vintages, corporate-action adjustments and executable liquidity are not guaranteed. Backtests use realized equity and independent windows. Repeated inspection limits holdout independence. No profitability inference follows from the demo.
- Offline fixed-book analytics stay experimental. Portfolio and Risk remain outside active navigation. Journal retains its existing access boundary. Live data, Workers, Pages production, native mobile browsers and Windows were outside this verification.

## Menu review and polishing backlog

This is the original review. Only P2 remains deferred. The two image links per row show synthetic landing states. P1 marks readability or discoverability concerns and P2 marks polish.

| Menu | Desktop / phone | Priority | Follow-up |
|---|---|---|---|
| Market Overview | [1440](screenshots/v2/market-overview-1440.png) / [390](screenshots/v2/market-overview-390.png) | P1 fixed | Bring the coverage statement closer to the regime and brief on phones. |
| Sector Rotation | [1440](screenshots/v2/market-rotation-1440.png) / [390](screenshots/v2/market-rotation-390.png) | P1 fixed | Give the missing-basket explanation more prominence above empty quadrants. |
| Dividend Calendar | [1440](screenshots/v2/dividends-1440.png) / [390](screenshots/v2/dividends-390.png) | P2 | Reduce table chrome when no verified feed is available. |
| Economic Calendar | [1440](screenshots/v2/economic-calendar-1440.png) / [390](screenshots/v2/economic-calendar-390.png) | P2 | Match the unavailable-state typography to Dividend Calendar. |
| Chart | [1440](screenshots/v2/chart-1440.png) / [390](screenshots/v2/chart-390.png) | P1 fixed | Clarify the narrow toolbar overflow and distinguish chart tools from the bottom dock. |
| Symbols Explorer | [1440](screenshots/v2/symbols-1440.png) / [390](screenshots/v2/symbols-390.png) | P2 | Keep the company name readable when the search row contracts. |
| Watchlist | [1440](screenshots/v2/watchlist-1440.png) / [390](screenshots/v2/watchlist-390.png) | P2 | Align the pin hint with the active list selector. |
| Advanced Screener | [1440](screenshots/v2/screener-1440.png) / [390](screenshots/v2/screener-390.png) | P1 fixed | Make matrix paging and horizontally scrollable metrics easier to spot. |
| Financials | [1440](screenshots/v2/financials-1440.png) / [390](screenshots/v2/financials-390.png) | P1 fixed | Group unavailable ratios under the existing reporting-period notice. |
| Research Center | [1440](screenshots/v2/research-1440.png) / [390](screenshots/v2/research-390.png) | P2 | Shorten repeated helper text on the question buttons. |
| Factor Lab | [1440](screenshots/v2/research-factors-1440.png) / [390](screenshots/v2/research-factors-390.png) | P1 fixed | Keep chart selection and the scatter legend together on narrow screens. |
| Quantitative Workbench | [1440](screenshots/v2/workbench-1440.png) / [390](screenshots/v2/workbench-390.png) | P1 fixed | Reduce scrolling between setup and results on mobile. |
| Backtest | [1440](screenshots/v2/backtest-1440.png) / [390](screenshots/v2/backtest-390.png) | P1 fixed | Improve horizontal scroll cues and first-column context on wide trade and validation tables. |
| Correlations | [1440](screenshots/v2/market-correlations-1440.png) / [390](screenshots/v2/market-correlations-390.png) | P2 | Keep sample-size labels close to the selected pair. |
| Market Network | [1440](screenshots/v2/market-network-1440.png) / [390](screenshots/v2/market-network-390.png) | P1 fixed | Clarify asset eligibility before the first network build. |
| News | [1440](screenshots/v2/news-1440.png) / [390](screenshots/v2/news-390.png) | P2 | Emphasize the distinction between archived items and external search. |
| Settings | [1440](screenshots/v2/settings-1440.png) / [390](screenshots/v2/settings-390.png) | P2 | Improve wrapping of long revision and source identifiers. |

Other captures include the [1920 lab](screenshots/v2/lab-1920.png), [layout controls](screenshots/v2/after-layout-360.png) and [desktop robustness](screenshots/v2/forward-1440.png). Compare the baseline [Overview](screenshots/v2/before-overview-1440.png), [Research](screenshots/v2/before-research-1440.png) and [Screener](screenshots/v2/before-screener-1440.png) to the corresponding desktop views above.

## Verification record

26 distinct Chromium scripts passed during integration. Public scripts used a synthetic assembly. Historical Personal scripts used loopback only. The tools script used the historical server port 8787 in place of its default 8789. The final synthetic assembly was checked against the application SHA with `pages_navigation.py` and the full `v2_browser.py` journey. A reference to deployment in the navigation script output identifies the local build tag only.

- Public and presentation checks used `advanced`, `final_journey`, `graphite_pro`, `graphite_release`, `intelligence_release`, `markets_demo`, `pages_navigation`, `performance_browser`, `productivity_browser`, `rc4_browser`, `relationships_browser`, `trading_v2_browser`, `uat_demo`, `v2_browser`, `v2_robustness_browser`, `views_browser` and `workbench_browser`.
- Personal and boundary checks used `lifecycle`, `market15`, `personal_brief`, `rc4_personal`, `tools_browser`, `uat_boundaries`, `uat_persistence`, `uat_personal` and `v2_personal`.

For comparison, build the previous development checkpoint `33a65c56` in a separate worktree. The baseline for the entire sprint is `88891602`. Neither requires a data rollback. Owner review should use a fresh isolated browser profile before testing existing preferences.

# Graphite RC4 · v1.6.0-rc4

[Application c5b0ca72](https://github.com/goozzziiii/idx-screener-gozi/commit/c5b0ca721afb9fe206ec15c9aa1e3d82a529016f) follows application c03fdbfc and documentation 53471e26. Candidate for independent audit. Stable promotion is blocked.

## Find a feature

Open **Find features** in the sidebar, **Features** in a workspace header or **More** on mobile. Ctrl/⌘ K accepts ticker codes, HELP, typed commands and feature names. Search uses words and aliases. Press Enter to launch the first match or choose a result. The **Research** heading opens the Research Center at #/research. Settings lives under System.

| Try | Opens | First action |
|---|---|---|
| Compare stocks with IHSG | Chart → Compare | Add a second ticker, change benchmark or normalization |
| CRT historical statistics | Workbench → Event study | Enter DEMO,TEST on Pages and run 20 sessions |
| CRT win rate | Workbench → Backtest | Select one equity and review fees before running |
| Strategy robustness | Workbench → Backtest | Run, then Performance & validation |
| Harmonic patterns | Chart → Indicators | Choose Auto Harmonic Pro |
| Oversold stocks | Advanced Screener | Inspect the daily RSI threshold and missing rows |
| Correlated stocks | Correlations | Choose aligned instruments and calculate |
| Strongest sectors | Rotation | Choose a basket and inspect available coverage |
| Position size | Chart → Tools | Supply capital, entry, stop and costs |
| News about a company | News | Check Direct for the selected issuer and distinguish Market |

## Capability inventory

Columns show RC3 → RC4. A single status means unchanged. **Public** means the verified synthetic Pages artifact only. No Worker capability could be verified. **Personal** refers to the private loopback application with its own archive. “Gated” requires the indicated inputs. “Local” means browser storage on that origin. Evidence names refer to files under tests/ without their extension. Source paths below are relative to src/app unless qualified. Prior [P and V details](../NEXT_SPRINT.md) and [RC2 exclusions](graphite-release.md) remain applicable.

| Purpose and entry point | Implementation and data | Public | Personal | Verification |
|---|---|---|---|---|
| Find tools, routes and keyboard shortcuts · Features or Ctrl K | directory, shell and features/research commands, screen registry | commands → directory | same | rc4_browser, shell |
| Chart · tabs, intervals, replay, layouts and focus | features/charts and controller, OHLCV | demo | archive | advanced, lifecycle, browser |
| Indicators, favorites and templates · Chart → Indicators | analysis contracts, independent panes, warmups | demo | archive | panels16, reference, parity |
| Geometry, objects, anchors and editing · drawing rail | drawing registry and features/drawings | integrated | integrated | sprint, polish |
| CRT, FVG/iFVG, sweep, divergence and structure · indicators and screener | existing bars and confirmed SMC fields, SVG labels | dense → collision handling | same | test_crt, rc4_browser, patterns |
| Patterns, manual harmonics, Auto Harmonic and PRZ | analysis engines and shape overlay, confirmed vs projected | demo | archive | harmonic_visual, patterns, levels_reference |
| Compare price, relative strength and excess · Chart → Compare | compare, synchronized range and supplied histories | indirect → chart pane | same | rc4, rc4_browser |
| Discover instruments · Symbols Explorer, Watchlist and recent symbols | shell, watch storage and Chart → Tools | local | local | pages_navigation, uat_persistence |
| Select results · Chart → Compact Screener | intelligence and pane commit callbacks | preview → active chart | same | rc4_browser, rc4_personal |
| Filter, rank and export · Discover → Advanced Screener | intelligence, Rule Builder, presets, technical and financial fields | demo rules | archive rules | market15, research15, scan_export |
| Matrix, heat, scatter, histogram, leaders and group summaries · Screener → Presentation | scan-views, loaded fields on selected frame | demo | archive | views_browser, uat_demo |
| Financials · check profile and ratio anomalies | features/research and profile cache | unavailable without profiles | gated by cache | graphite_release, uat_personal |
| Daily narrative, breadth and setup baskets · Market Overview | brief, aligned daily coverage, scanner | diagnostics → narrative demo | narrative with dated matches | intelligence_release, personal_brief |
| Fear & Greed, historical regimes and forward outcomes · Overview → Sentiment | market-intelligence and analysis/regimes, benchmark sessions | small demo, brief regime withheld | automatic summary gated by Node and coverage, deeper study on demand | personal_brief, regimes |
| Treemap and annual ranges · Overview | market-intelligence, prices and verified weights | demo | gated by history and weight basis | productivity_browser, uat_demo |
| Sector, industry and theme leadership · Market → Rotation | MarketDesk, groups and benchmark | limited demo groups | current constituents | markets_demo, pages_navigation |
| Dividend and economic calendars, session clock · Market / Settings | archived releases, actual calendar and documented holidays | no live feed | gated by verified records | test_economy, uat_boundaries |
| Market relationships · Research → Correlations and Network | relationships, network, common-session returns and exclusions | demo | archive | relationships_browser, pages_navigation |
| Historical CRT, FVG, sweep, indicators, structure, breakout, patterns and levels · Workbench → Event study | backend/gozi/events, study, public_study, static-study | absent → fixed sample | dynamic → also bullish CRT and FVG with RVOL | test_demo, test_events, workbench_browser |
| Distributions, excess, MFE/MAE, uncertainty · study results | same study engine, IHSG, non-overlapping windows | absent → descriptive only | gated intervals | test_study, test_demo |
| Historical custom rules · save filters then Workbench → Rules | validated declarative filters and local Node | screen only | bounded local study | research15, test_lab |
| Strategy simulation · Quick Tester, Workbench and Backtest | features/backtest, trade ledger, execution options | existing → CRT added | same | rc4_browser, test_performance |
| Performance analytics and robustness · run → Performance & validation | existing realized equity, costs and chronological validation | demo | archive | performance_browser, pages_navigation |
| Research Library and JSON export · Workbench | preference history and browser downloads | history → synthetic exports | local | workbench_browser, rc4_browser |
| Pair comparison, seasonality, monthly heatmap and distributions · Workbench → Comparison & seasonality | historical prices, aligned returns and Wilson gates | demo | archive | productivity_browser, relationships_browser |
| Size, targets, fees, break-even and average cost · Chart → Tools | TradeMath, tick and lot assumptions | integrated | integrated | tools_browser |
| Private alerts and notes · Chart → Tools | browser profile, observed close | unavailable | local only | tools_browser |
| Headline groups, Brief, Reader and catalysts · News | news, archived tags, publisher metadata | empty without permitted feed | mixed context → explicit Direct, Market, indirect sector and Archive | intelligence_release, rc4_personal |
| Settings → Data health, coverage, refresh and backup | health, preferences, optional SQLite checks | synthetic → dataset ID | local status and opt-in actions | preferences_browser, private_browser, uat_boundaries |

Compact and Advanced reuse one screener. Summary previously set only an inspector symbol and drew a preview. Compact now requests the active pane's existing timeframe, then synchronizes highlighting on committed selection. Advanced selection remains an inspection action. Automatic SVG labels use bounded offsets and suppress lower priority labels when full, preserving signal arrows. Notes, uploads, credentials, private exports and local archives stay private. The archived Journal and deferred Portfolio and Risk workspaces stay out of navigation.

## Research methods and limits

The Pages builder generates only DEMO, TEST and a synthetic IHSG over 480 weekdays from 2024-02-29 through 2025-12-31. Rounded candles include deliberate sweep fixtures. Sample turnover was scaled to exercise the existing liquidity filter. These are artificial examples. The bundle holds 15 event definitions × 3 signal frames × 3 symbol sets × 6 horizons. It is lazy loaded once per page, linked to the synthetic dataset hash and validated against the snapshot date. It accepts only the complete published period, all regimes, a supported combination and 1/3/5/10/20/60 daily sessions. No public POST, server-side scripts, arbitrary queries, private binding or free-tier compute service. A failed download can retry. A changed identity requires reload. Runs retain inputs locally and export at most 200 event rows. Browser strategy scripts run locally. Treat custom code as trusted input only.

Bullish CRT requires a lower sweep of at least max(1, 0.001 × prior low), body within the previous range, no upper breach and the existing opposite-direction guard. FVG with unusual volume requires a confirmed FVG and RVOL ≥2 on the same observed date. Harmonic studies pool confirmed families. Unsupported rules, regime slicing and family-specific breakdowns are not implied by precomputation. Personal retains conditional reports, saved rules and the existing five-equity bound on complex studies. Daily RSI and RVOL can use the full local universe.

| Synthetic bullish CRT, both equities | Eligible | Positive after 20 sessions | Mean close return |
|---|---:|---:|---:|
| Daily | 15 | 10/15 (66.67%) | +6.54% |
| Weekly | 7 | 2/7 (28.57%) | +1.48% |

Forward returns start at the observed close. Weekly and monthly events first become observable on the first benchmark close of the next period. Same-symbol overlapping windows, missing paths and right-censored observations are excluded. No execution costs enter these returns. The confidence gate requires ≥30 outcomes, ≥10 symbols, ≥10 time blocks and sufficient crossed bootstrap draws. Neither synthetic sample qualifies. tests/test_demo.py independently indexes paths for both reports and checks returns, excursion extremes and benchmark excess.

**Separate strategy example** · DEMO daily, 320 displayed bars from 2024-10-10, Rp100M capital, 1% risk, 0.15% buy and 0.25% sell fee, 0 bp slippage. Workbench uses next open, signal-low stop, target two signal risks above the signal close, existing tick and lot rules, stop first on same-bar collisions and final close for open positions. A gap can change realized R. Existing Quick and Full execution modes remain selectable. Four trades, two wins, +1.85% net, −2.10% realized drawdown, Rp462,483 mean net per trade and 1.845 profit factor. Browser tests recompute each exported cash flow and aggregate independently. Different samples, rounding and trading rules prevent direct comparison to the event rates.

Compare uses the first shared positive close in the visible primary calendar. With asset price factor A and benchmark factor B, plots are 100A, 100(A−1)%, 100A/B and 100(A−B) percentage points. A move from 50 to 54 against 100 to 120 yields 108, +8%, 90 and −12 pp. tests/rc4.cjs also checks no common base, gaps, malformed queries and stale bundle rejection. Missing prices break lines. Higher-frame labels beyond the daily cutoff are removed. Compare pauses during replay. It uses the supplied price basis, without a total-return adjustment. Only listed instruments are selectable. No invented sector index or raw mixed-price scale.

See [research definitions](quantitative-research.md), [strategy assumptions](backtest-methodology.md) and [market and source rules](market-intelligence-rc3.md). Present membership, corporate actions, sparse prices, unverified calendars and repeated searches can bias outcomes. Results describe the sample and cannot establish future returns.

## Deployment and operating evidence · 2026-12-22

- **Workers** · [Primary URL](https://goziterminal.gozii.workers.dev/) returned HTTP 403 from this environment and the [independent diagnostics runner](https://github.com/goozzziiii/idx-screener-gozi/actions/runs/50983229592). The diagnostic job records HTTP errors as notices. The responses cannot distinguish access policy from an intermediary refusal. No Worker code, Wrangler configuration, binding or authorized deployment channel was available here. No upload, verified backend, mobile journey, origin, usage, refresh trigger or revision for Workers.
- **Pages** · [Synthetic demonstration](https://goozzziiii.github.io/idx-screener-gozi/) deployed by [run 50984294385](https://github.com/goozzziiii/idx-screener-gozi/actions/runs/50984294385), deployment 8749035994 at 05:50:51 UTC. The demo date is 2025-12-31, two synthetic equities plus synthetic IHSG. Research dataset 5c9cd7f54cf005942752eeea2bc4f5bc9c41acb92207f10813a6cc92f3d907cf. No provider or private dataset was included. The [live browser gate](https://github.com/goozzziiii/idx-screener-gozi/actions/runs/50984657845) passed on the deployed URL at 05:52:33 UTC, verifying the exact application SHA and scope, including the CRT study count and separate strategy win rate. [Navigation captures](https://github.com/goozzziiii/idx-screener-gozi/actions/runs/50984657845/artifacts/17516206725) expire after 30 days.
- **Personal** · Linux loopback historical validation served the exact RC4 application SHA. The selected store had 918 equities and IHSG through 2026-12-18, 613 aligned and 305 behind. The regime matched the benchmark date. BIPI → ISSP retained weekly chart selection, rapid switches settled on BREN, and Direct and Market had separate labels. Bullish CRT and FVG with RVOL returned local Workbench reports. No screenshots of Personal. No new EOD receipt, provider connection or native Windows task execution verified.
- **Market automation** · [Weekday workflow](https://github.com/goozzziiii/idx-screener-gozi/actions/runs/50921099804) at the prior checkpoint succeeded with Yahoo scope deliberately blank. 18:47 and 23:19 WIB schedules remain configured. Only validated economic files can be committed by that job. Activation requires verified automated access, an exchange calendar and compatible price basis, plus redistribution rights for public observations. No new authorized bars or live downstream propagation verified. Fixture tests cover staging, revisions, sessions, recovery and recalculation. Reopen Personal or refresh to pick up changed snapshots. Never publish the local event store. A new authorized public dataset would need a separately reviewed build policy.
- **News** · Zero active or newly verified sources, zero new articles, zero recorded private source attempts and no successful refresh timestamp. The older file stamped 2026-12-18 17:04:36 WIB has 35 distinct URLs from CNBC Indonesia Market and IDX Channel. This differs from the empty hourly cache. Checks of CNBC Indonesia Market, Kontan Investasi, Bisnis Market and IDX Channel and selected institutional sites were denied via HTTP 403. Fed and BLS directory and terms checks also failed in Actions. The [candidate register](market-intelligence-rc3.md#news-source-audit) remains gated. No new feed was authorized. Optional independent hourly Personal checks including weekends, conditional requests, 90-day default retention and pagination are configured capabilities only. Search and topic counts cover loaded records. Legacy timestamps without offsets stay outside daily counts.
- **Cost and load** · No paid services added. Pages build ran about 145 seconds including checkout and deployment. The site was about 3.3 MiB on disk and the uploaded Pages artifact 737,643 bytes. The study file was 1,332,972 bytes, about 282 kB with local gzip. At 1,000 cold study opens this would add about 282 MB with equivalent compression. One static fetch per page on first use, no additional remote compute per query. Personal limits POSTs to the same loopback origin, a custom header, 32 KiB and one concurrent operation. No Worker budget or traffic can be certified without account telemetry. Estimated additional subscription cost USD 0 under current usage. Check actual quotas before changing distribution.

## Acceptance evidence

- Local npm build without vendor drift, 52 Python tests, 23 Node suites, numerical parity, 36 independent study references, KDE and directed 5-0 checks. Existing 32 browser scripts passed on final runs including intelligence_release and personal_brief. Additional performance_browser, pages_navigation, rc4_browser and rc4_personal passed locally. The calendar regression was fixed by detaching inactive cost controls. Export and replay tests retained. Viewports 1440×900, 1920×1080 and 390×844 across the suite. All ten listed feature queries resolved on the mobile demo. Personal-only requests and private files were rejected in boundary tests.
- Twelve fresh Chromium contexts per local assembled build, alternating RC3 and RC4, 1440×900. Median navigation to shell plus chart data moved from 583 to 604 ms. Median change to TEST with synchronized quote moved from 82 to 87 ms. Small increases on this machine. No measurement of production latency. Lifecycle run held 775 JS listeners and 28 canvases across five samples. Heap varied from about 9.7 to 10.2 MB. This is a short check, not proof of long-term stability.
- [Synthetic screenshots](screenshots/v1.6/rc4/) include before and after Overview, News, Screener and Settings at 1440 and 390 widths. News pairs use 19 explicitly injected example.org fixtures on both builds. These articles are absent from the deployed site. Additional captures show Compact selection, Compare, Features, the Event Study and the separate strategy. Mobile checks here refer to the local synthetic assembly.

## Open gates and rollback

| Severity | Type | Next action |
|---|---|---|
| Release blocker | Infrastructure | Owner to connect the existing Worker project and authorized deployment settings through a secure integration. Verify public access, exact build, mobile journey, bindings, origin, limits and scheduling. Do not send credentials in chat. |
| Release blocker | Provider rights | Owner to identify authorized market and publisher sources with explicit automated access, storage and public usage rights. Verify session calendar, receipt of a new observation, downstream rebuild and publication. No automatic activation from a successful timer. |
| High | Existing historical exposure | At this checkpoint 929 tracked data files including 919 chart files remain in the source repository and history independently of the synthetic assembly. Review prior redistribution rights and decide on remediation separately. No visibility or history changes. |
| Medium | Platform validation | Run the [Personal checklist](../PERSONAL.md) on Windows, verify the actual EOD and news logs with approved inputs and check recovery. |
| Medium | Capability gap | Public custom historical rules, full-universe studies, meaningful confidence intervals, family-specific harmonic outcomes and current news and regime depend on authorized inputs or a suitable runtime. The two-symbol illustration cannot answer these questions. |
| Optional | Presentation | Raw-price comparison and a separately licensed sector-index catalog are omitted. Review label density with owner templates during audit. |

Rollback uses a reviewed revert of application c5b0ca72 on main, followed by the same Pages deployment and SHA navigation gates. Local backup branch backup/rc3-53471e26 and baseline commit 53471e26 preserve the prior checkout. For Personal, stop the launcher and run the earlier build with the existing external store. No schema migration or Worker change to reverse. Preserve all archives and Git history. Next stage is independent audit and targeted blocker remediation before feature freeze.

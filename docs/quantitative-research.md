# Research conventions · v1.6 B

From the project root, run `python -m backend.gozi.quant PRIVATE_ROOT --through YYYY-MM-DD` against an existing Personal store. The command reads one selected SQLite snapshot without writing. Keep reports and caches outside the checkout.

## Session panel · gozi.returns/1

IHSG dates through the inclusive cutoff define the observed IDX session grid. This is not an official holiday calendar. A missing IHSG day cannot be distinguished from a closure. Do not interpret 20 sessions as 20 calendar days. Off-grid equity bars are counted separately. Each missing, non-finite or nonpositive observation breaks the chain. No forward fill. Coverage includes pre-listing and post-suspension gaps and reports trailing eligibility for 20 complete paired changes. A symbol need not be current to contribute an earlier complete window.

Simple return is close divided by the preceding session close minus one. Log return is the natural logarithm of the price ratio. Cumulative return rebases to zero at each uninterrupted segment start. Excess is the arithmetic difference versus IHSG. Rolling windows require every observation unless a minimum is explicitly set. Annualization assumes 252 sessions by convention, compounds log growth geometrically and scales sample standard deviation by the square root of 252. At least two complete returns are required.

Only outcome labels inspect subsequent sessions. From the event close to close at +1, +3, +5, +10, +20 or +60 sessions require both complete paths. Report missing paths separately from endpoints beyond the cutoff. These measures omit implementation costs and are not simulated order fills.

Source basis is archive-unverified. Treat all comparisons as descriptive. No total return, split correction or point-in-time constituent history is implied. Explicit raw and adjusted inputs cannot mix. The surviving archive can overrepresent listed winners and lacks historical publication vintages. Revisions change input identity, so reconstructed prefixes describe this archive only. NumPy and pandas fixtures in tests/test_quant.py check formulas, censoring, gaps, prefix invariance and revision sensitivity.

## Event reconstruction · gozi.events/1

Run `python -m backend.gozi.events PRIVATE_ROOT --through YYYY-MM-DD --symbols BBCA BBRI --frames 1d 1w 1m` locally with Node 22 on PATH and Python dependencies installed. Use a private directory outside Git and the existing archive. This optional research tool is independent of the Windows launcher. Cancel between symbols or interrupt at any time. Restart the same command to reuse completed symbol/frame transactions. Each new dataset identity requires fresh reconstruction.

A missing reference-aligned instrument bar restarts the series. For weekly and monthly bars we discard the first possibly partial group and withhold the last. A complete observed group becomes usable at the first benchmark close of the following period. This deliberately conservative one-session delay avoids a calendar oracle. Group timestamps identify availability, not the last constituent trade. Multi-frame confluence requires at least one confirmation per requested pair in an explicit inclusive interval. It is a historical occurrence test, not a continuing active position.

The local Node worker sends each prefix to the same GoziAnalysis registry as the chart. It records harmonic and chart transitions once per identity and state, confirmed structure pivots, chart breakouts, RSI(14) crossings above 50 and RVOL at least 2 times the preceding 20 bars. KDE and Fibonacci interactions require the current range to touch a level visible at the preceding close. Legacy Python CRT uses the latest closed C2, SMC and divergence emit on nonempty label changes. Consecutive identical labels coalesce. Confirmed here means observable at that close. It says nothing about profitability. For pattern lifecycle events, use observed for availability and distinguish detectedAt, confirmedAt and invalidatedAt. Never classify a projection from a later state.

Cold reconstruction is deliberately prefix-based and expensive. Cache granularity is one symbol and frame, with no automatic download, background job or public endpoint. Neither the chart nor backtesting consumes future labels. A run outside the surviving archive would require independent point-in-time constituent and corporate action records.

## C1 · Offline conditional event studies

With the same local dependencies run `python -m backend.gozi.study PRIVATE_ROOT --through YYYY-MM-DD --event momentum`. Add `--symbols BBCA BBRI` for a subset or `--frame 1w` for weekly signals. Horizons always count subsequent daily benchmark sessions. Daily momentum and relativeVolume batch the registered RSI and RVOL studies. Other choices reconstruct the detailed cache, which can take hours across the full archive. Output stays on the local console. Avoid sharing reports or redirecting them into Git.

One sample per symbol and observed confirmation date. At each horizon keep the first event, suppress subsequent starts strictly before its endpoint even if the path later proves missing, and allow adjacent windows sharing only a closing price. MFE and MAE are respectively the maximum nonnegative and minimum nonpositive simple excursions from that close using later highs and lows, long reference for every event type. Distributions use left-closed bins and linear quantiles. Positive means strictly above zero. SD uses n−1. These are descriptive frequencies and close references, never win rates or executable fills.

Inference is exploratory. Require 30 outcomes, ten distinct symbols and ten nonempty fixed blocks of max(20,horizon) benchmark sessions. Independently resample symbols and blocks with replacement, multiply their observation weights, and use the central 95% of at least 900 nonempty replicates from 999 draws with NumPy seed 16. This crossed bootstrap allows repeated issuers and contemporaneous shocks but does not remove dependence across block boundaries. Intervals are pointwise. Multiple comparisons across signals and horizons inflate false discoveries. Pre-register a primary hypothesis and validate on held-out data before use. No out-of-sample or profitability claim.

The Python run API accepts filters, a context_version and exact (symbol, date) contextual records carrying an available date. Use category equality or inclusive numeric tuple ranges. Unknown or later data are excluded and counted. Sector, industry, basket, liquidity, relativeVolume, volatility, trend, sentiment, relativeStrength and confluence require independently dated inputs. No current membership is backfilled. The CLI intentionally uses no contextual classifications by default.

## C2 · Harmonic cohorts

Run `python -m backend.gozi.harmonic_lab PRIVATE_ROOT --through YYYY-MM-DD --frames 1d 1w 1m --horizon 20` with a horizon of 1, 3, 5, 10, 20 or 60 daily sessions. Output covers observed combinations only. The incremental chart engine supplies all eleven families, both directions and default settings. A pattern contributes once per observed state. A direct PRZ_REACHED need not pass through FORMING. Frequency is transitions per 1,000 observed symbol bars including warm-up. Score bands describe geometry at observation. Dated sector and trend regime comparisons are optional Python contexts only.

The projected or confirmed endpoint at observation fixes TP1/2/3 from the chart contract. Only subsequent daily ranges containing a target count. No assumed gap fill. FORMING requires later observed PRZ contact or confirmation before counting any subsequent target. The first strict adverse PRZ boundary breach, engine invalidation or expiry stops new target credit before same-day hits. Report engine state times separately from price breaches. Confirmed engine states do not retroactively invalidate. For delayed weekly and monthly confirmations, boundaries and targets are assessed after observation. A move that already occurred before observation earns no credit.

Fractions use complete daily paths only. Mean hit times condition on a hit. Simple and excess returns remain underlying price changes, while excursions use direction-adjusted full paths independent of the target race. INVALIDATED and EXPIRED rows only count transitions. Unlike C1, these overlapping pattern descriptions are not independent trials. Small groups are unsuitable for inference. Neither conformity nor historical target incidence is a predictive probability.

## C3 · Builder studies

In Personal, choose Advanced Screener → Filter Builder → Export study rules. Save JSON outside Git. Run `python -m backend.gozi.study PRIVATE_ROOT --through YYYY-MM-DD --rules PATH_TO_JSON --symbols BBCA BBRI`. Only the nested conditions are exported. The file omits watchlists, search, chips, scanner snapshot categories, stale switches and holdings. Choose symbols separately. No executable formulas are accepted. Historical replay supports registered studies, close, volume, compression, structural, harmonic, chart pattern and level fields. Other fields such as current sector, ranks and current snapshot SMC labels are rejected. Use named event studies for CRT, SMC or divergence. Protect exported rules as private research.

Builder observations occur on matching closes across the union of requested frame updates. Only the latest available value of each slower frame is visible. A missing group clears it. A condition can remain true for several updates, including a slower-frame crossover combined with faster criteria. C1 overlap rules still apply. A match on a recent event field can persist after first detection. Use the event presets to measure the actual transition instead.

Additional CLI event choices include stochRSI (K crossing above 20), macd (line crossing above zero), sma (close above SMA20), relativeStrength (price/IHSG ratio increasing) and compression (registered squeeze flag). The default momentum study uses RSI crossing above 50. These are descriptive setups, not recommendations.

## E · Market Correlations

Choose 2–24 assets in [Correlations](screenshots/v1.6/correlations-1440.png), then Calculate matrix. Select a cell for a scatter plot and rolling correlation. [Mobile](screenshots/v1.6/correlations-390.png). Universes include stocks, IHSG and constructed sector, industry, theme and custom baskets. No authorized synchronized international return history is assumed. The explicit size limit bounds DOM and pair costs. Changing settings clears stale results. Loads use the existing cached histories, eight symbols per batch. CSV export is Personal only.

Adjacent closes on the IHSG frame grid give simple returns. Missing prices break both incident returns. Basket returns equally weight available members with at least 80% coverage using today's membership. Excess subtracts contemporaneous IHSG returns. Each pair requires at least 80% of the requested window. Spearman uses average ranks after pairwise deletion. Constants and insufficient samples are unavailable. Distance is sqrt(2(1−r)). Rolling stability displays sample SD of available overlapping windows, not independent evidence. Do not pass this pairwise matrix directly into Euclidean clustering.

## F · Market Network

[Network](screenshots/v1.6/network-1440.png) · [Mobile](screenshots/v1.6/network-390.png). Select up to 24 assets. Member, current value and market-cap filters narrow stock search results. Clear unwanted selections before building. Current group labels and liquidity may be stale. Colors can repeat after six categories. Sector and first matching thematic overlays are descriptive.

Recompute returns on the intersection of complete dates for every asset. Require 80% window coverage and nonconstant columns. Compute correlation distance on this common panel, then average linkage over all cross-cluster pair distances. The dendrogram shows merge heights. Kruskal gives the minimum spanning tree. The alternative graph retains edges at or above a positive correlation threshold. Degree counts incident edges. Pair stability is unadjusted Rand agreement with the prior disjoint window at the same cluster count. Trivial partitions and inadequate prior windows are unavailable.

Cluster return compounds equal-weight bar means over retained observations, or compounded mean excess returns if selected. Breadth counts positive members on the latest common observation. These proxies omit missing intervals and transaction costs. Neither an edge nor a cluster establishes causation.

## G · Quantitative Workbench

[Desktop](screenshots/v1.6/workbench-1440.png) · [Mobile](screenshots/v1.6/workbench-390.png). Open Strategy → Quantitative Workbench. The public application uses synthetic single-symbol backtests. Personal also supports historical event studies on the local archive. The default benchmark is IHSG, the only validated calendar here. The selected date range bounds eligible events and outcome data. Earlier history supplies indicator warm-up. Regimes compare IHSG to 20 sessions earlier and exclude unknown or flat changes for directional filters.

A saved filter with no snapshot chip can use the historical Rule Builder adapter. Daily RSI and RVOL support the full archive. Other browser jobs are bounded to five instruments. Export includes the configuration, dataset identity and summary plus up to 200 outcomes for the requested horizon. The local browser library keeps the latest ten configurations, not immutable historical snapshots. Inputs can become stale after archive changes. Backtests slice data before computing, start at Rp 100M and provide the same Next execution model and Performance report as Full Backtest. Historic raw prices, exported strategies and private results should stay outside Git.

## H · Sentiment research

Market Overview → Calculate breadth & sentiment → Forward research. Uses the existing five 20% component midranks, at least 60 eligible prior observations in 120, at least 20 stocks and 50% membership coverage. Adjacent transitions never bridge unclassified sessions. Compare 1, 5 or 20 session IHSG forward means by regime against eligible all-date means. Split the observed calendar at 70%, excluding labels crossing that boundary. Later-window results are descriptive stability checks only. Component relationships use Pearson with at least ten pairs. Drop-one comparisons renormalize the remaining four weights equally without optimizing. Overlapping labels and extreme bands can have very small effective samples.

Equal-weight proxy minus IHSG uses current members with at least 80% available for each subsequent return. Basket sentiment keeps the benchmark momentum and volatility components. Current constituents and missing histories bias retrospective interpretation. No production weights changed.

## I · Quadrant transitions

Calculate rotation for the current universe, then open Quadrant transitions & forward returns on an individual basket. Full history uses the same RS and four-bar momentum as the displayed trail. The transition denominator is all adjacent observations originating in a quadrant. Missing quadrants break the sequence. Persistence is the diagonal. The table includes Leading → Weakening and Improving → Leading. Forward returns use the selected interval and 1/5/20 subsequent benchmark bars. Momentum SD is sample dispersion within the quadrant. Correlations relate current breadth and eligible daily basket sentiment to subsequent excess returns. Returns can overlap. No forward metrics are used to set the current quadrant. Archived memberships and proxy classifications do not establish official index histories.

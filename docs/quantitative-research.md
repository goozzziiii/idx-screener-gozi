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

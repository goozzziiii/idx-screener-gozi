# v2 development · execution and validation

Open **Backtest → Execution assumptions → Next open**, select a built-in strategy, run it, then open **Performance → Robustness**. Workbench backtests use the same report. Checks run locally on explicit request with the completed run's code, bars, timeframe, indicator version, capital, fees, slippage and risk. A changed indicator mode requires a fresh backtest. Arbitrary edited scripts and legacy signal-price fills remain outside validation.

## Chronology

- Split N ordered bars at floor(0.6N) and floor(0.8N). Exclude the first 1, 5 or 10 bars after each split. Require at least 50 usable bars per partition and fold. Breakout RVOL needs 51 to allow SMA50 warm-up and a subsequent open.
- Align the newest complete forward window with the end of validation. Each earlier forward window ends one embargo before the next begins. Retain at most 12 complete pairs. Past history ends one embargo before each forward start. Choose expanding history or a trailing fixed length. Each evaluation starts flat, with fresh capital and its own indicator warm-up. Past bars can include prior folds. No fitting or ranking occurs.
- The forward summary uses each forward window exactly once. Idle windows contribute zero return. Return is the median of net returns across windows and worst drawdown is the minimum within-window realized-equity drawdown. These values do not describe a continuous compounded portfolio. The separate train and validation lines overlap development windows and are never pooled with them.
- Evaluate the final test last. Neither folds nor shocks read its bars. Full-sample inspection and repeated parameter exploration compromise statistical independence. Treat this as a diagnostic. Short forward windows can leave no tradable observations after warm-up.

## Execution and sensitivity

The built-in Breakout RVOL preset now skips unavailable SMA50 observations. Previously a positive close could exceed a JavaScript null coerced to zero. Saved scripts remain unchanged. Reselect the built-in preset to use this correction.

The training-only probe scales the preset signal's target distance by 1 ± 10%, 25% or 50%. The engine snaps signal entry plus scaled distance to the IDX grid. The original stop, next-open eligibility, fees and slippage remain in effect. Gaps or tick rounding may remove fills. The separate risk and cost grid uses the original target. No scenario changes the baseline or selects a parameter.

See [execution assumptions](backtest-methodology.md) for realized-only equity, lot sizing, stop-first collisions and gap handling. A missing terminal exit blocks the check. Reported risk excludes costs and gap overshoot. Nonzero volume does not guarantee liquidity. No adjustment for historical universe membership or unverified corporate actions is inferred.

## Repeatable checks

- `node tests/v2-robustness.cjs` checks explicit fold indices, a changed holdout, warm-up and hand-calculated 10-lot fills after fees.
- `node tests/robustness.cjs`, `node tests/swings.cjs` and `python -m unittest discover -s tests -p 'test_performance.py'` cover chronology, execution and independent NumPy parity.
- Run `tests/v2_robustness_browser.py` with GOZI_DEMO_URL pointing at the synthetic build. It exercises expanding and rolling controls, changing assumptions, repeat runs and mobile table containment.

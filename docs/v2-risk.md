# Fixed-book risk | experimental

`backend.gozi.portfolio` is an offline calculation library. There is no portfolio route, order execution, holdings database or public API. Keep the returned book, including the dataset identifier and any holdings, outside public exports.

## Inputs and boundaries

Pass a symbol map of `quant.History` series, signed whole shares known at the start close, cash including short proceeds, inclusive start and end sessions, and a nonempty dataset revision to `fixed_book`. Supply sector labels known at the same date or leave positions unclassified. Costs are optional dated nonnegative cash debits **after** the initial mark. There are no transfers, rebalances or modeled fills. The existing daily validator enforces positive prices, OHLC ordering and nonnegative volume. History rejects unordered or duplicate dates. A zero-volume mark is counted and does not establish executable liquidity.

The default grid uses observed IHSG sessions. Pass a verified ordered `sessions` list for holiday-aware checks and detection of missing benchmark sessions. Both endpoints must be sessions. All instruments must cover the grid without gaps or extra in-window sessions, on the same price basis. No interpolation, weekend sessions, adjusted prices or nonpositive NAV. Future sessions are excluded. A daily `available_on` label must equal the observation day. This tests availability by the end of the day, not at an intraday order time. The default rejects missing availability labels. Explicit `require_vintages=False` permits retrospective descriptions with unknown availability counted in `quality`. It never permits known late marks.

Historical SQLite snapshots have unverified price basis and no original publication vintages. Their current constituents may omit delisted names. Splits, dividends and revisions can distort price-only results. Use a fixed input revision and caller-verified nominal prices for actual holdings. No implied fees, borrow costs, slippage, currency conversion, financing or dividends. Include explicit cash costs as warranted. Book estimates are descriptive, without forecasts or annualization.

## Independent reference

- NAV equals cash plus signed marked values. Gross and net exposures divide absolute and signed position totals respectively by NAV. Sector values use the same denominator.
- Concentration excludes cash. Absolute position values divided by total gross value give weights. HHI sums squared weights. Effective names equals reciprocal HHI. Concentration is undefined for cash alone.
- Each holding contributes its signed share count times its end-to-start price difference divided by opening NAV. Together with negative costs divided by opening NAV these reconcile to period return. Excess subtracts the matched benchmark simple return.
- Daily drawdown equals NAV divided by running peak minus one. Tied peaks restart duration. Recovery is the first close back at or above the worst episode's peak. Open episodes have no recovery. Duration counts underwater sessions.

Run `python -m unittest discover -s tests -p test_portfolio.py`. The synthetic ledger independently accumulates signed cash P&L and uses exact fractions for exposure, concentration and drawdown checks. Opening 10,000 grows to 11,450 after 150 in costs with a worst drawdown of −1/7. This fixture does not represent market performance.

## Read-only quality audit

Run `python -m backend.gozi.portfolio PRIVATE_ROOT --through YYYY-MM-DD` locally, optionally adding `--start YYYY-MM-DD --sessions SESSION_FILE` with one verified ISO session per line. It reuses the read-only snapshot and reports aggregate coverage only. A complete path may have unknown vintages. Stale means missing a usable final grid observation. Without a supplied calendar the benchmark may itself be stale, so compare the last grid date with the expected trading session. Missing observations include dates before listing or during suspensions. A gap alone does not identify the cause.

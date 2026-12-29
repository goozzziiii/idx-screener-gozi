# Trading workspace · v2 development

- In the chart layout menu, **Future space** selects 0, 5, 10, 20 or 30 blank logical bars. Five matches the previous reset extent. Changing it returns charts to their latest available candles. Fit, quick date ranges and reset reuse the preference. Restored tabs keep their saved viewport. No dates, prices or candles are added.
- Linked date ranges use ISO session labels. Only observations inside the source range qualify and the upper bound respects the replay slice. Panes without overlap retain their view. Crosshairs require exact dates and clear on missing observations. Comparison charts remain independent datasets. This is visual alignment, not point-in-time validation of weekly or monthly inputs.
- Screenshot captures the selected price pane and its latest candle label, ticker, timeframe and dataset scope. Primary exports include both chart drawing SVGs and mark replay. The PNG excludes external study panes and sidebars. Clipboard permissions can trigger download fallback.
- **Tools → Size** starts at the selected pane's latest close, including the primary replay cutoff. Review entry ticks before use. Inputs must respect existing IDX price bands. An optional adverse gap fill sizes to stressed loss. Purchases multiply by (1 + slippage) × (1 + buy fee), sales by (1 − slippage) × (1 − sell fee). Whole lots are the floor of the smaller risk and capital limits. Hypothetical shorts reserve at least the stressed buyback cost. Break-even exit rounds up for longs and down for shorts using the exit tick band. Target net R divides net profit per lot by planned stop loss per lot. Stressed R uses the gap loss instead. No assumed fills, liquidity, borrowing, eligibility or stop guarantees.

## Checks

Run `node tests/trade-math.cjs`, `node tests/trading-v2.cjs` and `GOZI_DEMO_URL=http://127.0.0.1:8146/ python tests/trading_v2_browser.py` against the served synthetic public build. Tests include explicit fee arithmetic, adverse gap directions, tick-band boundaries, replay, image pixels and linked chart navigation.

Local Node microbenchmark for lookup only, 5,000 exact searches in a sorted 5,000-row synthetic daily series. Search index was (i × 719) mod 5,000. One warm-up and median of five runs gave 134.0 ms for the previous linear find and 1.33 ms for binary lookup. These timings exclude rendering.

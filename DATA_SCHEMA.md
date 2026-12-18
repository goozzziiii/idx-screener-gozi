# Daily IDX schema 1

The public contracts retain data/charts/SYMBOL.json, screener_idx.json, screener_multi_tf.json and their existing keys. Optional chart basis is yahoo-auto_adjust=false. Yahoo may still restate split history. Reject incompatible overlap for review. Volume must be finite and nonnegative. No placeholder prices. Older bars preceding the calculation window stay in the public series. Indicators retain their existing windows.

The screener metadata adds source, schema, basis, retrievedAt (Unix seconds), as_of (verified Jakarta session), updated, failed, current, retained and duplicates including overlapping cache rows. Per-symbol 1d.last_date is the observation date. Weekly and monthly dates label periods. Neither workflow time nor period labels establish finality.

Production requires explicit authorization and a verified regular-session list. IDX_SESSIONS contains comma or whitespace separated ISO dates including catch-up sessions. Exclude holidays, weekends and exceptional sessions. Current-day confirmation starts at 16:30 WIB. The existing CRT weekly and monthly rules remain conservative heuristics. No suspension inference. Missing sessions retain the previous symbol. Publication requires a valid benchmark and at least 90% same-date coverage. The threshold is an operational safeguard, not a market statistic.

Private Actions cache stores unadjusted daily rows by symbol. Cold start uses five years, warm start requests seven days of overlap. Validated files are staged, replaced individually and published together by Git. The archive gate recognizes only exact legacy OHLCV error fingerprints from 9849fa28. Never add exceptions for new data.

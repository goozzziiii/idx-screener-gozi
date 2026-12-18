# Daily IDX schema 1

The public contracts retain data/charts/SYMBOL.json, screener_idx.json, screener_multi_tf.json and their existing keys. Optional chart basis is yahoo-auto_adjust=false. Yahoo may still restate split history. Reject incompatible overlap for review. Volume must be finite and nonnegative. No placeholder prices. Older bars preceding the calculation window stay in the public series. Indicators retain their existing windows.

The screener metadata adds source, schema, basis, retrievedAt (Unix seconds), as_of (verified Jakarta session), updated, failed, current, retained and duplicates including overlapping cache rows. Per-symbol 1d.last_date is the observation date. Weekly and monthly dates label periods. Neither workflow time nor period labels establish finality.

Production requires explicit authorization and a verified regular-session list. IDX_SESSIONS contains comma or whitespace separated ISO dates including catch-up sessions. Exclude holidays, weekends and exceptional sessions. Current-day confirmation starts at 16:30 WIB. The existing CRT weekly and monthly rules remain conservative heuristics. No suspension inference. Missing sessions retain the previous symbol. Publication requires a valid benchmark and at least 90% same-date coverage. The threshold is an operational safeguard, not a market statistic.

Private Actions cache stores unadjusted daily rows by symbol. Cold start uses five years, warm start requests seven days of overlap. Validated files are staged, replaced individually and published together by Git. The archive gate recognizes only exact legacy OHLCV error fingerprints from 9849fa28. Never add exceptions for new data.

## Macro and economic schedule · v1.3.1

market_macro.json adds instrument name, kind, currency, unit, source, definition, market_date and interval. Legacy NDX is ^IXIC (Nasdaq Composite). GC=F and CL=F are futures. RRG tracks proxy baskets. Per-series market dates take precedence over file timestamps.

economic_calendar.json schema 1 keeps events, date and time_wib. BLS IDs come from iCalendar UIDs. scheduled_at is UTC, date and time_wib use Asia/Jakarta. Released status requires explicit release evidence. Missing means a schedule passed without a supplied result. Disappearing entries become stale. Delayed status requires a source announcement. No forecast, actual, previous, revised_previous, unit or released_at is inferred. Invalid feeds retain prior trusted events. Unverified fallback values no longer enter the public payload.

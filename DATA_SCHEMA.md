# Daily IDX schema 1

## v1.5 user preferences and research results

gozi_v1_intel15 holds panel flags, widths, column IDs, ranking horizon and a declarative tree. gozi_v1_filters15 stores named trees. gozi_v1_baskets15 stores names and arrays of equity codes. Watchlists retain watchlists2. These values remain in browser local storage, so use a trusted local profile. No changes to quote JSON, SQLite or provider configuration. The [filter schema](docs/graphite-intelligence.md) describes optional fields, nulls, thresholds, ranking populations and time alignment.

## Personal snapshot and analysis v1.4.1

A version directory contains market.sqlite3 plus data/charts and screener payloads. Archive bars use unique (symbol, frame, time) with 1d, 1w, 1m and ISO session or period labels. audit.json records source counts, invalid keys and missing metadata. Archive screener metadata uses scope personal, source idx_archive, as_of, current, stale, total and refreshed. Use individual last_date for freshness. Period labels alone cannot prove closure.

GoziAnalysis.analyze accepts symbol, timeframe, source, ordered candles, optional volume, benchmark, cutoff, revision, receivedAt, expectedThrough, inputs keyed by study, sensitivity and levelOptions. Provide aligned series available at the cutoff. gozi.analysis/1.4.1 returns asOf, times, stale (null without expectedThrough), values with version and plots aligned to times, events with typeOfEvent, state, occurredAt, detectedAt, confirmedAt, invalidatedAt, expiredAt and levels.kde or levels.fibonacci when requested. Null means unavailable. Time fields use the input bar labels. A pivot becomes usable at confirmation. Preserve revision and availability externally for point-in-time research.

Backtest results carry strategyVersion (execution engine), indicatorVersion, execution, slippageBps and trades with signalTime, entryDate and exitDate. Store the custom strategy source version separately. Drawing type rr accepts side long or short and defaults to long if absent.

The public contracts retain data/charts/SYMBOL.json, screener_idx.json, screener_multi_tf.json and their existing keys. Optional chart basis is yahoo-auto_adjust=false. Yahoo may still restate split history. Reject incompatible overlap for review. Volume must be finite and nonnegative. No placeholder prices. Older bars preceding the calculation window stay in the public series. Indicators retain their existing windows.

The screener metadata adds source, schema, basis, retrievedAt (Unix seconds), as_of (verified Jakarta session), updated, failed, current, retained and duplicates including overlapping cache rows. Per-symbol 1d.last_date is the observation date. Weekly and monthly dates label periods. Neither workflow time nor period labels establish finality.

Production requires explicit authorization and a verified regular-session list. IDX_SESSIONS contains comma or whitespace separated ISO dates including catch-up sessions. Exclude holidays, weekends and exceptional sessions. Current-day confirmation starts at 16:30 WIB. The existing CRT weekly and monthly rules remain conservative heuristics. No suspension inference. Missing sessions retain the previous symbol. Publication requires a valid benchmark and at least 90% same-date coverage. The threshold is an operational safeguard, not a market statistic.

Private Actions cache stores unadjusted daily rows by symbol. Cold start uses five years, warm start requests seven days of overlap. Validated files are staged, replaced individually and published together by Git. The archive gate recognizes only exact legacy OHLCV error fingerprints from 9849fa28. Never add exceptions for new data.

## Macro and economic schedule · v1.3.1

market_macro.json adds instrument name, kind, currency, unit, source, definition, market_date and interval. Legacy NDX is ^IXIC (Nasdaq Composite). GC=F and CL=F are futures. RRG tracks proxy baskets. Per-series market dates take precedence over file timestamps.

economic_calendar.json schema 1 keeps events, date and time_wib. BLS IDs come from iCalendar UIDs. scheduled_at is UTC, date and time_wib use Asia/Jakarta. Released status requires explicit release evidence. Missing means a schedule passed without a supplied result. Disappearing entries become stale. Delayed status requires a source announcement. No forecast, actual, previous, revised_previous, unit or released_at is inferred. Invalid feeds retain prior trusted events. Unverified fallback values no longer enter the public payload.

## Coverage and enrichment · v1.3.2

coverage.json describes the archived screener universe excluding IHSG. Eligible means the benchmark observation day matches the daily row and its chart has a consistent latest OHLCV and close. Missing changes never count as unchanged. Each MA denominator requires both a positive MA and an explicit boolean. Sector counts exclude unknowns. RRG remains a basket proxy with its own dates.

fundamentals_cache.json holds point-in-time provider profile snapshots only. Legacy updated_at is a retrieval label with unspecified timezone. Reporting period, fiscal year, currency, publication date and ratio basis are unknown unless explicitly supplied. Market cap uses trillions of local currency, EPS currency per share, PER/PBV multiples, other displayed ratios percent. No use of snapshots as historical filings or backtest inputs. New profile requests require explicit scope all. No new news collection. Legacy timestamps retain their original unspecified timezone.

corporate_actions.json contains reviewed events only. id, ticker, type, source and HTTPS source_url identify disclosures. announcement_date, effective_date, ex_date and payment_date are exchange dates when supplied. Cash dividends require amount per share, currency and ex_date. Splits, reverse splits and rights require effective_date and terms. This dataset cannot adjust historical candles.

economic_observations.json schema 1 stores BLS series IDs, units, observation months and retrieval timestamps. SA means seasonally adjusted, NSA means unadjusted. Employment is a level in thousands, not the monthly payroll change. CPI and PPI are index levels, not annual inflation. Revisions record when GOZI observed a changed value, not the official release time. A provider failure keeps prior values unchanged.

## v1.4 local and analysis contracts

A version contains private market.sqlite3, history.json and a JSON rendering directory. SQLite bars use PRIMARY KEY(symbol,frame,time) with frame 1d and canonical Asia/Jakarta session date. Columns open,high,low,close,volume are validated floats. Feed stores source and retrieved epoch seconds. Actions store symbol, time, kind and value when supplied. One source and one adjustment convention per store. Weekly and monthly charts are resampled, not independent provider feeds. No price adjustment by the actions table. JSON metadata.scope is personal or demo and as_of is the last validated daily session. Existing archives without scope remain readable.

Study values are arrays per plot aligned to candles, null while unavailable. Swing pivots carry index, time, price, type (+1 high or −1 low), confirmationIndex and confirmedAt. Provisional points have no confirmation fields. Harmonic stream results are keyed by family plus anchor dates within a particular symbol, timeframe and settings run. Values expose name, direction, level, anchors, labels, state, detectedAt, optional reachedAt, confirmedAt and endedAt, score, parts, ratios and prz with low, high, width, projected, invalidation and components. Ratio entries contain label, value, band and normalized log error. Terminal ratios are projected until CONFIRMED. Shape outputs use points, edges, family, dir (+1/−1/0), state, detectedAt and optional confirmedAt, endedAt. Consumers must attach symbol, timeframe, source revision, settings and evaluation cutoff when persisting results. No market-wide signals are published.

## Personal research · v1.6 B1

`backend.gozi.quant` reads existing daily bars via a read-only transaction. Dataset identity is the SHA-256 digest of the source, price basis, requested cutoff, frame and ordered symbol/session OHLCV inputs. Separate the dataset ID from method version `gozi.returns/1`. Prices and labels never enter the Pages build. See [session policies](docs/quantitative-research.md).

### Local event cache

PRIVATE_ROOT/research.sqlite3 is separate from immutable market snapshots. The runs primary key comprises dataset, engine, symbol, benchmark, frame and canonical parameter JSON. The payload is an ordered list of state observations including close, observed, detectedAt, confirmedAt, invalidatedAt, type and event-specific levels or details. The reader restores envelope metadata on each event. Bump the engine version whenever event definitions change.

## Supplementary observations

The private supplement.sqlite3 key is category, symbol, field, effective, available_at. Value, unit and source are required. Conflicting same-key rows roll back the batch. Exact reimports are idempotent. Research and original snapshots remain separate. Only aggregate coverage and available session intervals are exposed on same-origin loopback. Supplement records remain staged pending individual semantic and licensing checks.

## Settings transfer

gozi.settings/1 accepts schema, density2, desktopNav, layouts2, indicatorSets2 and watchlists2. See src/app/settings-transfer.js for exact nested validation. Journal CSV is a separate local format. No OHLCV schema change.

## UAT snapshot fields

Optional boolean market_cap_verified must be true alongside positive finite market_cap_t for cap area weighting. An undated numeric profile alone is insufficient. tx_miliar remains a value proxy. Screen adapters derive asOf, periodLabel and partial without rewriting source last_date. Provisional monthly snapshots are distinct from closed historical observations.

## Graphite RC2

New snapshots use null when the inclusive 20-bar volume mean is unavailable or zero. An observed zero against a positive mean is 0. Legacy zero-value proxies with neutral fallback are flagged as missing in the UI. Absolute PBV ≥1,000 is held for review in memory. Source records stay unchanged.

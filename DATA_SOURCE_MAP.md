# GOZI data source register

## v1.5 local research

Domestic prices come from the selected snapshot. Macro, news and calendar archives have separate timestamps. Sector proxies and four original thematic baskets use explicit archive member lists. Thirty-one additional research tags match profile industry labels. Membership is a snapshot without effective dates. No new upstream source or authorization. [Coverage and limitations](docs/graphite-intelligence.md).

## Personal v1.4.1

The original IDX archive is a historical input with unverified adjustment basis and public Git exposure. Private restoration copies validated observations outside Git. The 2026-12-18 daily benchmark label is the archive cutoff. Generated Pages fixtures have scope demo. Authorized personal CSV uses a separate store. The optional unadjusted yfinance adapter maps IHSG to ^JKSE and equities to .JK. No authorization established and no live validation in this release. Require operator-confirmed sessions and archive compatibility. Keep configs and exports private. See [operations](PERSONAL.md).

Classification covers this public site. An endpoint or library license alone does not establish automation or redistribution rights. Unknown limits mean no guaranteed quota. Scope changes require a documented rights review. Documentation links are review entry points. This environment could not fetch several official sites directly.

|Source and docs|Status, machine access and history|Cadence, credentials, limits and cost|Automation, public reuse and implementation|
|---|---|---|---|
|[Yahoo via yfinance](https://ranaroussi.github.io/yfinance/) · [terms](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html)|Limited. Unofficial OHLCV, indices, FX, futures, profiles and events. History varies by listing, daily loader uses five years.|Daily batches, no client key, throttling variable, library free. Data rights separate.|Public redistribution and automation unverified by owner. Disabled. Medium complexity, adjustments and symbol changes need review.|
|[IDX](https://www.idx.co.id/en/market-data/market-data-products/) and [issuer reports](https://www.idx.co.id/en/listed-companies/financial-statements-and-annual-report/)|Paid for licensed feeds, disclosures pending verification. Exchange sessions, OHLCV, classifications and filings, PDF/XBRL where supplied. History per issue.|Daily and periodic releases. Keys, quotas and cost per product.|Require exchange or issuer terms for automation and reuse. High mapping and revision cost. No scraping.|
|[KSEI](https://www.ksei.co.id/publications/corporate-action-schedules)|Pending verification. Action schedules, documents and tables, variable archive.|Event driven. Public pages, machine permissions, tariffs and limits unknown.|Confirm automation and reuse before import. High complexity for revisions and identifiers.|
|[Bank Indonesia](https://www.bi.go.id/en/statistik/default.aspx)|Pending verification. Releases and downloadable series where available. History per series.|Daily FX and periodic policy. Public downloads, machine quotas and costs unknown.|Check each dataset and permissions. Medium, units and date conventions differ.|
|[BPS](https://webapi.bps.go.id/)|Pending verification. JSON statistics and releases, coverage by table.|Monthly or quarterly. API key, account limits and fees to verify.|Check redistribution terms for each table. Medium, changing table identifiers.|
|[Federal Reserve](https://www.federalreserve.gov/feeds/feeds.htm)|Pending verification. RSS and archived FOMC statements. Recent feed only.|Event driven. Public feed, no key, no guaranteed rate, free access.|Review reuse and third-party rights. Medium, statement timestamps differ from meeting dates.|
|[BLS](https://www.bls.gov/schedule/subscribe.htm) · [reuse](https://www.bls.gov/bls/linksite.htm)|Limited to agency-authored public schedule facts. Official iCalendar subscription, rolling schedule. API observations separate.|Periodic releases, public calendar without key or fee. No guaranteed subscription quota.|Use official subscription only with attribution. Exclude third-party material. Medium, DST and rescheduling. Verify endpoint availability.|
|[BEA](https://apps.bea.gov/api/)|Pending verification. JSON GDP and PCE history varies per table.|Monthly and quarterly revisions, free registered key, API throttling per documentation.|Verify dataset terms and attribution before enabling. Medium, vintage and annualization issues.|
|[FRED](https://fred.stlouisfed.org/docs/api/terms_of_use.html)|Pending verification. API series and ALFRED vintages where available.|Varies per series, registered key, service limits apply, third-party costs possible.|Check underlying owner licenses individually. Medium. No wholesale republication.|
|[CNBC Indonesia](https://www.cnbcindonesia.com/market/rss), [Kontan](https://investasi.kontan.co.id/rss), [Bisnis](https://market.bisnis.com/rss), [IDX Channel](https://www.idxchannel.com/rss)|Pending verification. Publisher RSS, recent items only.|Continuous, public URLs, credentials, fees and quotas unverified.|No new collection until syndication rights confirmed. Low parsing complexity, duplicate URLs and missing timestamps. Existing attribution retained.|

[BLS public API v1](https://www.bls.gov/developers/api_signature.htm) · Approved for agency-produced public statistics with attribution. No registration or fee for v1. Unregistered service limit 25 queries per day, up to ten years per request. GOZI uses four single-series GET requests per run, default recent history only. Two scheduled runs consume eight requests per day. Availability is independent of the subscription calendar. No paid fallback. See [BLS public domain policy](https://www.bls.gov/bls/linksite.htm).

## Personal mode v1.3.3

[Local CSV](PERSONAL.md) accepts owner-authorized exports for private analysis. Verify storage and processing rights per export. Public redistribution rights are unnecessary for local-only use. No provider automation is enabled. No personal data enters the public pipeline.

## v1.6 J · Owner-controlled supplementation

The selected historical store, its IHSG comparison calendar and archived profiles, macro series, news, fundamentals, actions and release schedules retain their original provenance. Coverage varies by observation. No official, continuously updated authorization for automated classification, calendar, filings, actions, news or synchronized intermarket imports has been established here. CSV supplementation requires owner-supplied permitted data and explicit availability times. No new provider, redistribution grant, timer or Yahoo access was activated. Counts indicate local records only. A corporate-action record does not adjust prices, and a profile tag does not establish historical index membership.

## Classification and membership

Profile sectors and industries describe the current snapshot. Industry themes are derived from industry names. The archived `rrg` groups are sample baskets. Rotation uses equal-weight returns of eligible members even when a verified index list is selected.

An optional daily equity row `membership` object must contain `verified: true`, a nonempty `source` and an `as_of` matching the IHSG session. The data producer must validate the source before setting this flag. Supported fields are `indices` (array of exact codes), `board`, `fca` and `syariah`. Verified ISSI, JII or JII70 membership supports the Syariah filter when there is no explicit Syariah flag. The archived dataset lacks this evidence. Missing classifications stay unavailable. A legacy boolean, stock price or traded value cannot establish eligibility. No membership feed is enabled.

## Universe Master · BEI index membership

[BEI index directory](https://www.idx.co.id/id/data-pasar/data-saham/indeks-saham) · [terms](https://idx.co.id/id/syarat-penggunaan/) · [offline review and coverage](docs/index-membership.md). Public redistribution permission has not been established. The only activation path is a manually reviewed, permitted local bundle for the exact Personal IHSG session. Both public assemblers reject membership in screener rows. No official constituent list is included here.

# Universe Master · BEI membership

## Evidence at the archive cutoff

The archive contains 916 equities for comparison. The latest IHSG label is 18 December 2026. The [BEI index directory](https://www.idx.co.id/id/data-pasar/data-saham/indeks-saham) did not provide a complete verifiable chain in this review. Direct retrieval returned HTTP 403. Indexed text of [Peng-00218/BEI.POP/11-2026](https://www.idx.co.id/StaticData/NewsAndAnnouncement/ANNOUNCEMENTSTOCK/Exchange/Pengumuman%20Evaluasi%20Insidental%20%20Indeks%20-%20%28IDN%29-No.%20Peng-00218BEI.POP11-2026.pdf) dated 11 November revises Peng-00205/BEI.POP/10-2026. It replaces three LQ45 names and four IDX80 names for 18 November 2026 through 29 January 2027. Matching this annex against the archive gives provisional coverage only.

| Annex | Present in archive | Same daily date as IHSG | Active |
|---|---:|---:|---|
| LQ45 | 45/45 | 38/45 | No |
| IDX80 | 80/80 | 62/80 | No |

The full original documents and any further incidental changes through the archive session remain unverified. No complete chain was established for IDX30, KOMPAS100 or other families. Missing evidence means unknown coverage. Neither price freshness nor index size establishes membership.

[BEI terms](https://idx.co.id/id/syarat-penggunaan/) and the notice disclaimer require review of written permission for redistribution and revenue-generating use. No grant for this build was established. Check the rights for each index, including co-branded products, independently. Do not commit source documents, constituent lists or private license references. Neither Pages nor Workers accepts Personal membership.

## Local review

For a rights-cleared Personal store outside Git, use a private `indices/manifest.json` and local copies named `indices/<lowercase SHA-256>.pdf`. The input is a manual transcription. An authorized reviewer must reconcile every symbol and change against the original BEI annexes, check subsequent notices through the target session and confirm private-use rights. A digest verifies local integrity only. It cannot verify authorship, transcription accuracy or the absence of later amendments.

- At the root, set `reviewed_through` to the exact IHSG session, `private_use_reference` to the applicable authorization reference and `verified` to true only upon completed review. `indices` maps uppercase index codes to objects with `family` and `notices`.
- Families are `broad`, `thematic`, `syariah`, `dividend`, `esg`, `value`, `growth`, `quality` and `bumn`. Known codes enforce their family. Only recognized Syariah codes can enable the Syariah flag. Use the exact published code, never a sector or liquidity proxy.
- Each `notices` array starts with the base evaluation followed by every effective revision in order. Each object needs `notice` (BEI identifier), `source` (HTTPS BEI PDF URL), `sha256`, `announced`, `effective`, `through` (ISO dates, inclusive), `count` and the complete `members` array of unique equity tickers after that notice. Each revision's `supersedes` must name its predecessor. Include only the evaluation cycle covering the session. See the synthetic fixture in [test_membership.py](../tests/test_membership.py).
- Run `python -m backend.gozi.membership data --coverage-only /private/path/manifest.json` to compare the final list with the existing repository snapshot. This mode never activates data or checks licensing. Run `python -m backend.gozi.membership /private/personal-store` to check the complete review against the selected Personal version.

The loopback server attaches reviewed data only to the in-memory daily screener response. `verifiedIndices` feeds the existing shared index baskets. An invalid review blocks the bundle, and an index missing archive symbols is withheld in full. Stale prices remain in the membership denominator and existing engines apply their own observation rules. Reloading with a changed IHSG session requires a new review. This is a session snapshot, with no claim of point-in-time history, index weights or replicated official returns. No price download, database rewrite or UI change is required.

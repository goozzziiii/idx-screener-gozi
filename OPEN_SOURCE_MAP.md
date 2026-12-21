# GOZI · v1.4 implementation references

## v1.4.1 additions

Revisited djoffrey/HarmonicPatterns at 1e0cd81a96132a1c3337dbbfce39f13d4606758b, src/harmonic_patterns.py, detect_5o (lines 1039–1080), [MIT notice](docs/licenses/HarmonicPatterns.txt). Used as a geometry reference. GOZI intersects CD/BC and AB=CD bands and requires confirmed pivots. No upstream detector or feed embedded. Gaussian peak search, swing grouping, position and execution code are local implementations. Independent checks use Python statistics.NormalDist, pandas and NumPy. Existing licenses below remain applicable. Provider software conveys no authorization to download quotes.

The previous handoff lived in the supplied OPEN_SOURCE_MAP.md attachment. This repository record covers the code actually reviewed for this sprint. Retain Lightweight Charts 4.1.1, Graphite, vanilla JavaScript and the Python data contracts. No new runtime or remote scripts.

| Upstream and exact revision | Files inspected | Decision |
|---|---|---|
| [LuxAlgo/Vela](https://github.com/LuxAlgo/Vela/tree/7486fe6bc1c99915ac10620d491eab029b211fbc) | LICENSE, NOTICE, src/core/native-indicators/classics/math.ts, averages.ts in the same folder, src/core/drawings/types/HarmonicPattern.ts | Apache 2.0. Adapted HMA, Gaussian ALMA and warm-up conventions into src/analysis/studies.js with nulls and grouped plots. Range metadata informed the harmonic schema. Vela does not render GOZI charts. Preserve [license](docs/licenses/Vela.txt) and [notice](docs/licenses/Vela-NOTICE.txt). |
| [neurotrader888/TechnicalAnalysisAutomation](https://github.com/neurotrader888/TechnicalAnalysisAutomation/tree/da99c20bf3d977b639451258cd6cfca9baa1dcc3) | LICENSE, directional_change.py, harmonic_patterns.py, flags_pennants.py, mp_support_resist.py | [MIT](docs/licenses/TechnicalAnalysisAutomation.txt). Adapted band definitions and directional-change approach for browser streams, separate confirmation clocks, intersected completion intervals and GOZI scoring. Pole and breakout criteria informed the six-touch chart rules. KDE is density analysis, separate from Fibonacci. |
| [jbn/zigzag](https://github.com/jbn/zigzag/tree/75b2dc1f1082120531e03f9271794b4f945692e3) | LICENSE.txt, zigzag/core.pyx | [BSD-3-Clause](docs/licenses/zigzag.txt). Reviewed relative thresholds and endpoint treatment. GOZI has a distinct provisional endpoint. No Cython dependency. |
| [djoffrey/HarmonicPatterns](https://github.com/djoffrey/HarmonicPatterns/tree/1e0cd81a96132a1c3337dbbfce39f13d4606758b) | LICENSE, src/harmonic_patterns.py | [MIT](docs/licenses/HarmonicPatterns.txt). Reviewed projected completion, Cypher and Shark conventions. Separate XC retracement in GOZI. No direct Python import. |
| [niall-oc/pyharmonics](https://github.com/niall-oc/pyharmonics/tree/633512175763d60af1fcb0d3383849bc4890a340) | LICENSE. src/pyharmonics/constants.py retrieved but excluded | Restrictive NOC. No code or constants adapted. |

Licenses above do not grant market-data rights. No external indicator scripts, paid feeds or statistical research services are enabled. pandas and NumPy supply independent numerical checks. TA-Lib, Pine, external trading platforms and backtesting.py were not used as parity references.

## v1.6 D–K2

In-repository JavaScript analytics, DOM, canvas and SVG reuse the existing application. No new third-party runtime components or copied provider datasets. NumPy and pandas provide independent checks. Playwright drives Chromium regression tests.

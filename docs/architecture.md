# GOZI Terminal architecture

## v2.0.0-dev · research and validation

The shell and directory share the `research/factors` route. The view in `src/app/factor-lab.js` consumes daily observations through `Intelligence.history` and passes a ticker basket back to ResearchDesk. The page keeps at most 48 history entries including IHSG when loaded. The lab retains one study and checks the active pane, universe, dataset, dates and window on return. `src/analysis/factors.js` reuses Relationships and MarketMath. Endpoint ranks and complete paths have distinct eligibility rules documented in [release checks](v2-readiness.md).

[Chart controls](v2-trading.md) use pane-local series. [Walk-forward validation](v2-execution.md) uses the existing simulator. [Fixed-book risk](v2-risk.md) is an experimental offline module with no server routes or UI. No production migration is required.

## Graphite RC4 · v1.6.0-rc4 · c5b0ca72

[Capability matrix, evidence and release gates](rc4-release.md). The shared command palette delegates to src/app/directory.js. The active pane supplies chart and screener selection. Chart Compare subscribes to the visible range and releases its observer, time-scale subscription and plot on close or navigation. backend/gozi/public_study.py computes only the synthetic build sample through existing events and study functions. src/app/static-study.js reads that versioned bundle on demand. Dynamic rule evaluation remains behind the bounded loopback endpoint. Application assets retain the build SHA. Research results additionally carry the dataset ID and analysis version.

## Graphite RC3 · v1.6.0-rc3 · c03fdbfc

[Daily Market Brief, setup baskets, News Reader, Personal cache and validation](market-intelligence-rc3.md). DailyBrief and NewsDesk adapt existing snapshots. The loopback-only regime endpoint runs the shared breadth module against the selected snapshot. Private news metadata lives outside market versions and never enters the Pages builder.

## Research shell · 73f4ccc1

The old chart rail dispatched to the legacy filter table while the global route mounted ResearchDesk above that same drawer. The production path reproduced this mismatch. There was no evidence of a stale cache. The shell now moves a single ResearchDesk root between the chart and route host. Dedicated symbols and list routes borrow the existing table and restore the chart panel on exit. Saved column sets are per mode. Legacy signal presets call the existing snapshot predicates.

backend/gozi/build_info.py stamps public assembly and private server startup. Git archives expand the revision via export-subst. App scripts and styles use the revision as a cache key. The status badge opens Settings. The demo builder still stages synthetic JSON only. tests/pages_navigation.py guards captures with demo scope and symbol checks. tests/panels16.py tests the Personal server without recording prices.

## v1.5 · Graphite Intelligence

The shell mounts ResearchDesk on #/screener and preserves the original compact drawer. src/analysis/screen.js adapts GoziAnalysis and binds predicates to individual events. src/analysis/breadth.js provides aligned observation and membership functions. Rendering lives in the app adapters. Each scan batches eight symbols and checks a generation token before publishing. Cancellation stops new batches and discards late output. In-flight reads finish. In-memory history and computed fields are reused per symbol and frame until page reload. Changing a filter reuses those fields. A new local snapshot requires Refresh Data. No persistent quote cache was added to the browser.

Future surfaces consume versioned, dated results with provider, revision and coverage. Reserved routes #/market/correlations and #/market/network need synchronized returns, sampling windows and uncertainty. #/workbench and future statistical extensions to #/backtest need strategy version, execution assumptions, samples and outcomes. #/trading-journal, #/portfolio and #/risk require private fills and account permissions. A future #/notifications route would require user consent, event identity, confirmation time, deduplication and delivery configuration. No transport is registered.

[Workflow and calculation notes](graphite-intelligence.md).

## v1.4.1 Personal

archive.py validates the repository archive into an external snapshot. versions.py serializes writers using fcntl or msvcrt and replaces a symlink or Windows current.txt after staging. local.py binds loopback, checks Host and refresh origin, and serves allowlisted application assets and selected snapshot JSON. Local users and processes are trusted. Restrict Windows folder ACLs. Never expose the server to a network. demo.py builds a separate Pages tree from tracked assets and generated fixtures.

update.py gates closed sessions and delegates archive reconciliation to eod.py. IHSG goes first. Matching overlap is mandatory. Review conflicts instead of overwriting bars. Unaffected symbols survive partial updates. Keep earlier snapshots for manual recovery.

src/analysis/contracts.js exposes browser and CommonJS calculations independently of SVG. canonical.js, swings.js, studies.js, harmonic.js, patterns.js and levels.js supply the [result schema](../DATA_SCHEMA.md). src/features/levels.js renders cached per-prefix levels. src/app/execution.js shares controls between Quick and Full. Execution stays in evaluateStrategy. Manual projections share core/geometry.js and point-tools.js.

Future screener and quant consumers should persist source revision, cutoff, parameters, math and strategy versions. Telegram, Discord, MT5 and Binance adapters must deduplicate confirmed events by instrument, timeframe, family, anchors and confirmation time, and reject stale inputs. Calendar, tick size, sizing and fill rules remain venue-specific. No notification, broker or exchange services are connected.

## 1.3.0 P0 — Daily IDX foundation

`backend/gozi/daily.py` accepts a provider registry mapping source IDs to callables taking a bare ticker and yielding time, open, high, low, close and volume. Only Yahoo is registered. Its optional adapter requests one month of unadjusted daily bars with a ten-second timeout. Existing batch downloads and the private intraday prototype remain separate.

`refresh` normalizes aware timestamps to Asia/Jakarta session dates. Naive midnight represents the exchange date. Duplicate sessions use the last row and increment the duplicate count. Any invalid row rejects the batch. Zero volume is valid. Missing sessions are never synthesized. Accepted rows merge into a new immutable snapshot for the same symbol and source.

`data_as_of` is the latest session date. `retrieved_at` is the last accepted UTC Unix second. Callers supply an optional minimum session via `expected_day` and a trusted previous snapshot via `prior`. Failed, empty, invalid, future or regressive responses preserve previous observations with a stale reason or raise DailyUnavailable on cold start. Without an expected session, absolute freshness and calendar gaps remain unknown. Persistence and publication are outside P0.

## 1.2.7 — Compact screener and manual geometry

The drawer and full screener use the same filter DOM. The tray in `src/features/table.js` changes visibility without clearing input state. `src/styles/polish.css` scopes row density, filter chips and drawing labels. The 54 px minimum auto-sizing scale and four-bar right offset are unchanged. Volume remains in the chart legend.

Manual tools use the existing drawing archive, toolbar, editor and history. `src/features/point-tools.js` collects anchors, paints SVG stroke targets and handles, and delegates harmonic labels to `harmonics.js`. A completed click sequence creates one undo entry. Channel point D is C + (B − A) in projected screen coordinates. The ellipse uses opposite bounding corners. Ray and Extended Line share lineEnds. Fibonacci extension levels use C + (B − A) × ratio in price space. Reverse changes the projected sign. Retracement and extension share the level editor with separate default preference keys. Automatic indicator favorites still dispatch through the indicator catalog.

Run `python tests/polish.py` with GOZI_TEST_URL set to the local root to capture desktop and mobile screeners and the manual menu. `node tests/harmonics.cjs` and `python tests/patterns.py` cover geometry and pointer interactions.

## 1.2.6 — Chart, inspector dan strategi

- `src/features/oscillators.js` menghubungkan satu listener per chart indikator saat inisialisasi. Sumbu waktu memakai sinkronisasi rentang di `charts.js`. Indeks timestamp untuk data aktif dibangun saat diperlukan. Legenda mengambil nilai dari seri yang dirender dan menandai data kosong dengan tanda pisah. State lipat terpisah dari aktif, visibilitas dan tinggi panel.
- `src/app/desk.js` mengikuti pane aktif melalui `syncQuote`. Inspector membedakan timeframe chart dan snapshot harian. Tester mereset hasil ketika input, data atau konteks berubah. Preferensi panel memakai namespace `gozi_v1_` yang ada. `src/styles/desk.css` menyembunyikan panel saat fullscreen dan memakai overlay inspector di layar sempit.
- `backtestInputs` membaca parameter kedua UI. `evaluateStrategy` di `src/features/backtest.js` menjalankan kode dan perhitungan lama, lalu mengembalikan transaksi, marker, kurva dan ringkasan tanpa menulis DOM. Quick memakai salinan riwayat pane aktif hingga batas replay atau candle terakhir. Full mengambil berkas sejarah lengkap dan tetap memiliki chart, daftar transaksi dan ekspor. Skrip pengguna berjalan dalam konteks aplikasi. Hanya gunakan skrip yang dipercaya. Biaya nol mengikuti perilaku fallback engine lama.
- Pengujian lokal menggunakan server statis di root repo. Jalankan `python tests/browser.py`, `python tests/sprint.py`, `python tests/desk.py` dan `python tests/lifecycle.py` dengan GOZI_TEST_URL mengarah ke server tersebut.

### Housing analitik

`src/app/analytics.js` mendefinisikan rute hash yang kompatibel dengan GitHub Pages. Membuka rute langsung menampilkan status rencana. Rail tidak menampilkan tombol fitur yang belum tersedia.

| Rute | Tujuan | Komponen |
|---|---|---|
| `#/market/correlations` | Market Correlations | heatmap |
| `#/market/network` | Market Network | network |
| `#/dividends` | Dividends | table |
| `#/workbench` | Workbench | workspace |
| `#/trading-journal` | Trading Journal | table |
| `#/portfolio` | Portfolio | table |

`analyticsHost(root, renderers)` menyediakan `show(route, model, onSelect)` dan `clear()`. Setiap renderer mengembalikan fungsi cleanup. `GridModel` menerima kolom, baris, teks sel dan warna semantik siap tampil. `GraphModel` menerima node dengan koordinat SVG 1000 × 600 dan link ber-ID. Penyedia bertanggung jawab atas tata letak, unit, cakupan dan validasi. Tidak ada kalkulasi statistik di renderer. Registrasi komponen workbench dan penyedia data ditunda.

## 1.2.5 — Graphite Pro

`actionManager` di `src/core/editor.js` memakai dialog dengan Done untuk aksi yang berlaku seketika. Editor draf tetap menggunakan Apply dan Cancel.

workspace.js menerapkan density2. layouts.js menyimpan comparison2 dan menyediakan jalur ke tab penuh dari pane pembanding. charts.js memakai satu rentang untuk harga dan panel indikator. WeakMap di settings.js membebaskan referensi seri setelah pane ditutup. Resize mengikuti animation frame, pencarian tabel memakai debounce 110 ms dan news menggabungkan permintaan bersamaan.

## 1.2.4 — Screener & Research

table.js menerima hasil dari filter screener.js, membatasi DOM ke 60 baris per halaman serta menyimpan table2 dan tableViews2. Header tetap di luar scroll vertikal. Pagination mempertahankan akses ke seluruh hasil tanpa menambah TanStack atau virtualisasi untuk 917 simbol. research.js membaca snapshot dan feed lokal dengan pemeriksaan revisi asinkron.

## 1.2.3 — Charting ergonomics

studio.js mengatur draf nama, grup, template dan daftar layer dari katalog. saveDrawingsList tetap menjadi batas transaksi. drawings.js menyusun batch SVG per layer. keys.js menangani pintasan Alt dan konflik, sementara listener lama menangani Escape, pencarian, undo dan redo.

## 1.2.2 — Advanced Workspace

tabs.js menyimpan metadata, konfigurasi indikator, tampilan dan rentang melalui tabs2. Satu chart utama dipakai ulang. layouts.js menyimpan layouts2 dan watchlists2 serta sinkronisasi timestamp. charts.js melepaskan instance pane yang ditutup dan membatalkan respons tertunda melalui requests. Grid dan resizer yang ada mencukupi kebutuhan split tetap sehingga Dockview ditunda.

## Baseline 1.2.1 Graphite Pro UX

`index.html` memuat `src/app/pro.js` dan `src/app/shortcuts.js` sesudah workspace dan sebelum bootstrap di `main.js`. Keduanya menggunakan helper DOM dan dialog native di `src/core/editor.js`. `src/styles/pro.css` memakai token Graphite dan breakpoint 768 px.

- Rail kanan menghubungkan tab drawer ke `switchScreenerTab` dan memakai aksi riset serta dialog yang sama dengan navigasi lama. Panah atas/bawah, Home dan End memindahkan fokus. Enter atau Space menjalankan aksi. Watchlist memfilter Symbols melalui `pinnedTickers`. Preferensi `sidebarTab`, `sidebar` dan `width` tetap dikelola workspace. Di ponsel, Tools membuka rail sementara.
- `selectDrawing` menyinkronkan kontrol dan status kunci. `renderDrawings` memanggil `positionDrawingBar` untuk mencari ruang bebas di sekitar anchor dalam batas chart. Menu konteks dan toolbar menggunakan fungsi lock dan duplicate yang sama di `interactions.js`. Semua perubahan melewati riwayat drawing yang ada.
- `preferences` menyimpan `favoriteTools`. Indikator menggunakan `gozi_fav_indicators` bersama katalog. Dialog favorit menyimpan draf saat Apply. Tombol cepat memanggil `setDrawTool`, `setIndicatorActive` atau `toggleIndicatorVisibility`.
- `syncQuote` memperbarui rentang tersedia. Tanggal awal dihitung dalam UTC dengan koreksi akhir bulan. Pilihan rentang mengubah visible logical range Lightweight Charts pada pane aktif, tanpa permintaan data baru.
- Jalankan `python tests/browser.py` dengan server lokal di port 8000 atau atur `GOZI_TEST_URL`. Profil terpisah mengisolasi pengujian toolbar dan pin dari migrasi drawing v1.1.

## Graphite dan workspace

Baseline v1.2 `e921cd9b`. [Status pengujian](../PROJECT_STATUS.md) dan [roadmap](../MASTER_ROADMAP.md).

- `src/styles/graphite.css` dimuat setelah gaya terminal dan editor lama. Variabel CSS mengatur palet, ukuran, tipografi dan kontras. Container query memilih kontrol compact menurut lebar panel. Opsi canvas Lightweight Charts tetap mengikuti preferensi per tema di `settings.js`.
- `src/app/workspace.js` mengelola menu, navigasi, sinkronisasi harga dan pemulihan layout. `initializeWorkspace()` dijalankan setelah inisialisasi chart dan pemuatan screener. `research.js` menghubungkan tombol langsung dengan command DES, FA dan NEWS yang sama dengan Ctrl+K.
- `syncQuote()` membaca candle terakhir pada pane aktif. Pane utama mengikuti `currentChartData` termasuk slice replay. Perubahan persentase memakai close sebelumnya pada timeframe tersebut. Screener dan riset tetap memakai snapshot. Hover menampilkan tanggal serta OHLC tanpa mengganti harga terakhir. Tidak ada asumsi status pasar real-time.
- `resizeWorkspace()` mempertahankan visible logical range saat lebar panel berubah. ResizeObserver hanya mengganti kolom saat lebar drawer melewati batas 455 px. Preferensi memakai prefix `gozi_v1_` yang sudah ada dengan kunci `sidebar`, `sidebarTab`, `width`, `layout`, `tools`, `legendFolded` dan ID panel indikator. Reset workspace mengembalikan susunan panel tanpa menghapus drawing, template atau strategi. Pada ponsel, navigasi bawah memilih chart atau daftar saham.
- Build tetap memakai aset lokal dan lockfile. Pengujian browser memeriksa direct navigation, perubahan panel, replay, harga penutupan, lebar toolbar dan akses Run Backtest. Workflow deployment hanya dipicu perubahan aplikasi yang cocok dengan filter path.

## Alur aplikasi

`index.html` memuat skrip klasik berurutan untuk menjaga kompatibilitas handler lama. `src/app/main.js` menjalankan bootstrap. `src/features/controller.js` memuat pane utama, sedangkan `charts.js` mengelola pane tambahan, resize, skala waktu dan crosshair. Engine tetap TradingView Lightweight Charts 4.1.1. Drawing manual menempel pada pane utama.

`src/core/editor.js` menyediakan dialog native, tab, validasi input dan kontrol berdasarkan schema. `src/features/settings.js` menerapkan draft ke chart harga dan status. Cancel atau Escape mengembalikan opsi tersimpan. Apply menyimpan warna candle di `gozi_bbg_appearance_v3` dan opsi lain di `gozi_v1_chartDark` atau `gozi_v1_chartLight`. Warna candle mengikuti preset bersama. Zona waktu hanya mengubah waktu pembaruan snapshot. Bar harian, mingguan dan bulanan tetap menggunakan tanggal perdagangan.

## Drawing dan riwayat

- `src/core/drawing-state.js` membaca daftar lama `gozi_bbg_draw_<ticker>_<tf>` jika arsip `gozi_draw_v2_<ticker>` belum ada. Pada penulisan pertama, semua timeframe disatukan tanpa menghapus data lama. Riwayat undo dan redo berlaku per ticker selama sesi, maksimal 30 perubahan. Objek yang dibagikan memiliki satu identitas. Menghapusnya berlaku lintas timeframe.
- `owner` menyimpan timeframe asal untuk akses melalui Object Tree. `frames` menentukan tampilan. `hidden` menyembunyikan objek secara global. Objek terkunci masih bisa dipilih untuk membuka kunci. Pengaturan drawing serta template memakai localStorage di perangkat dan origin yang sama.
- `src/features/interactions.js` mengubah koordinat pointer melalui API engine. Anchor bertanggal dipetakan ke akhir periode mingguan atau bulanan. Untuk tanggal akhir pekan pada grafik harian dipakai sesi sebelumnya. Anchor di luar data memakai indeks logis dan harus dipindah ke bar bertanggal sebelum dibagikan. Drag memakai salinan lokal hingga pointerup. Pointercancel membatalkan perubahan.
- `src/features/properties.js` mendefinisikan tipe, pilihan gaya, validasi harga dan visibilitas. Untuk menambah tipe, daftarkan label dan schema, hubungkan pembuatan serta handle di interactions, lalu implementasikan rendering di `drawings.js` dan pengujian pointer.
- `src/core/geometry.js` menghitung posisi garis dan Fibonacci. Rasio 0 dimulai pada anchor pertama, 1 pada anchor kedua. Reverse memakai 1 − rasio. `src/features/fibonacci.js` menerima daftar rasio lama maupun baris level baru. Template hanya menyimpan gaya dan level, tanpa ID atau koordinat. Kunci lokalnya `gozi_v1_fibDefault` dan `gozi_v1_fibTemplates`.

## Verifikasi dan rollback

Jalankan perintah dalam README. Tes browser mencakup desktop Chromium 1440×900 dan viewport 390×844. Tes pointer desktop memakai mouse. Pengujian perangkat sentuh fisik dilakukan terpisah. Workflow terminal menguji pipeline Python dengan data lokal, registry, Fibonacci, serta build sebelum deployment Pages. Workflow harian tetap terpisah.

Untuk rollback gunakan git revert dari commit terbaru ke terlama sesuai kebutuhan, jalankan regresi dan push normal. Pertahankan commit pembaruan data. Versi lama tetap membaca daftar drawing sebelum migrasi. Perubahan v2 tidak disalin kembali ke format lama dan tetap tersimpan jika aplikasi 1.1 dipasang kembali.

### v1.2.6 · Global shell

After chart bootstrap, `src/app/shell.js` maps URL fragments to the persistent Chart and Backtest roots or a disposable main region. Global links use native history. Chart shortcuts use the same dispatcher synchronously for Quick → Full handoff. On leaving Chart, preserve its logical range. Screener temporarily moves the original drawer to a DOM marker and restores its tab on exit. Research pages share the existing dialog renderer and discard stale news responses. Global sidebar preferences are independent for desktop and mobile. The right rail remains contextual.

`src/app/market-views.js` reads market_macro.json (breadth, macro history, rrg, rrg_konglo, rrg_theme), screener daily snapshots and economic_calendar.json on demand. Rendering uses published values and proxy memberships. SVG scaling only projects the supplied coordinates. Calendar source metadata stays visible, including fallback snapshots. There is no runtime dependency on gozi-lab.

### v1.2.6 · Manual multi-anchor drawings

`src/core/geometry.js` owns the ordered p1–p5 keys and absolute price-leg ratios. A zero denominator produces null and is displayed as —. Direction describes only the final CD leg. A descending leg is labeled bullish, an ascending leg bearish and a level leg flat. This is a drawing convention, never a recommendation or a validation of the selected template.

`src/features/harmonics.js` collects anchors in memory until the final click. It writes one entry to the existing symbol archive with owner timeframe, visibility and per-point date/logical coordinates. The SVG uses a transparent stroke hit target and individual handles. Shared interactions resolve anchor dates on each timeframe, drag all points, duplicate, and use the existing history stack. Templates persist styling plus pattern-specific guide and visibility options. Named guides are user annotations. They neither move anchors nor classify market data.

Run `node tests/harmonics.cjs` for ratio fixtures and `python tests/patterns.py` for browser interactions. `python tests/shell.py` captures the expanded desktop views and mobile overview in docs/screenshots/shell. Set GOZI_TEST_URL to the local HTTP root including the trailing slash. Browser tests use Playwright and Chromium.

## v1.3.0 daily production

screener.run_screener delegates to backend.gozi.production. The P0 registry handles normalized rows, while the batch adapter owns symbol selection and timeout/retry. To add a source, verify terms, implement its OHLCV mapping, register in daily.PROVIDERS, give batch responses their own basis and cache namespace, and test timestamps, corrections, failure and overlap offline before enabling it. GOZI_YAHOO_SCOPE is unset by default. Only after documented authorization may an operator set idx for equities plus IHSG or all for the broader Yahoo scope. See DATA_SCHEMA.md and DATA_SOURCE_MAP.md. The manual private intraday module is separate.

## v1.3 · Workspace adapters

The shared market service caches successful optional JSON reads separately. Coverage is matched against the IHSG session. The chart and screener use observation dates and flag known daily OHLC errors. The overview limits movers and RVOL to the same eligible universe. RRG remains a separate proxy panel. Profile timestamps are not filing dates. News preserves original links and deduplicates by URL. Dividend coverage renders even with no feed. BLS observations remain available when the release schedule is offline.

The scheduled workflow keeps its existing two weekday triggers and manual dispatch. CI validates the full chart archive before committing, uploads only site files, and skips deployment on no diff. A failed push is not rebased over concurrent writes. Inspect GOZI data notices for retained snapshots and per-provider failures. A successful workflow may contain zero new candles.

## v1.4 · Technical analysis and private operation

- Private POSIX ingestion in backend/gozi/personal.py validates before building a staged version. store.py uses SQLite backup plus insert-only transactions and full readback reconciliation. An atomic current symlink selects the finished version. Invalid overlap, unavailable symbols, failed enrichment or writes leave the last version active. Keep full exports outside Git. update.py handles operator-supplied sessions and is inert without local configuration. local.py accepts refresh only from its exact loopback origin and serves allowlisted files. The same-machine trust boundary is documented in PERSONAL.md.
- Both Pages jobs call backend/gozi/demo.py. The builder uses generated OHLCV, allowlists six JSON files and copies tracked static app assets and notices. It never copies repository data or a snapshot directory. The demo and personal client disable raw GitHub fallback. Historical public repository data remains accessible independently of Pages.
- src/analysis separates studies, directional swings, harmonic projection/state and chart shapes from src/features rendering. Registry, tabs, indicator templates and favorites retain existing storage keys. Independent charts subscribe to main logical ranges and crosshair movements. Removing them releases chart, observer and subscriptions. The main chart owns detailed analysis, comparison panes retain their earlier behavior.
- See [technical notes](technical-analysis.md), [source register](../OPEN_SOURCE_MAP.md) and [screenshots](screenshots/v1.4/). Legacy Python patterns are a separate snapshot mode. New JS detectors consume chart prefixes only. Future screeners must version their results and validate parity before mixing the two.

## K2 boundaries

scan-views renders the current result without rerunning studies. calendar and trade-math are pure calculation modules. journal shares closed-trade calculations with performance. Personal browser records stay origin-local. Public verification checks the stamped synthetic build after deployment.

## v1.6 Owner UAT

Clusters.eligible screens aligned returns before Clusters.tree. Rotation reuses scanViews in grouped-only mode. The browser uses the existing MarketMath output for sentiment. Journal Lite stays gated by localResearchMode. [Contracts and limits](uat-v1.6.md).

## Graphite RC2

[RC2 checks](graphite-release.md) cover shell restoration, source guards, performance and rollback. Stamped relative script and stylesheet URLs include the release revision. Asset replacement requires a local process restart.

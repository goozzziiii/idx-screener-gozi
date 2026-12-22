# GOZI Terminal

## Graphite RC4 · v1.6.0-rc4 · c5b0ca72

[Capability matrix, evidence and release gates](docs/rc4-release.md). Added intent search, Chart Compare, bounded synthetic Event Study and bullish CRT strategy. Fixed Compact selection, automatic label placement, daily summary hierarchy and issuer scope. No new live source enabled.

## Graphite RC3 · v1.6.0-rc3 · c03fdbfc

[Daily Market Brief, setup baskets, News Reader, Personal cache and validation](docs/market-intelligence-rc3.md). Two weekday Personal EOD triggers and optional hourly news checks. No live provider activated.

## v1.6.0-rc2 · 19fa380e

Graphite refinement, mutually exclusive compact panels, navigation cleanup, source validation, frame provenance, price autoscale, RVOL guards and first-load retry. [Release checks](docs/graphite-release.md).

## v1.6.0-uat1 · 9f408b32

Corrected Journal access, common-session network eligibility, screener period labels and harmonic state visibility. Added grouped treemap, sentiment gauge, daily technical breakdown in Rotation, Wilson ranges and recovery tests. [Acceptance details](docs/uat-v1.6.md).

## v1.6.0-k2 · Lightweight research and productivity

Advanced Screener gains alternative views and normalized volatility ranks. Workbench adds comparison and seasonality. Overview checks full 52-week windows. Chart tools add sizing, targets, fees, weighted cost, recent symbols and Personal notes and alerts. Personal Trading Journal Lite records closed longs. Settings transfers selected preferences. [Tests and limits](NEXT_SPRINT.md).

## v1.6.0-j · Data readiness

Added private supplementary CSV staging, integrity and session coverage checks, and an owner-calendar-aware exchange clock.

## v1.6.0-i · Sector rotation

Added historical transitions, persistence and subsequent excess-return research by quadrant.

## v1.6.0-h · Sentiment research

Added split-window outcomes and weight sensitivity while keeping equal-weight production scores.

## v1.6.0-g · Workbench

Integrated local event studies, saved rules, run history and next-open backtest reporting.

## v1.6.0-f · Market Network

Added common-panel clustering, minimum spanning tree and threshold network with interactive inspection.

## v1.6.0-e · Correlations

Added interactive Pearson and Spearman matrices, rolling pair inspection, return scatter and Personal CSV.

## v1.6.0-d2 · Robustness

Added fixed-setting chronological checks, risk and cost sensitivity and seeded block resampling for built-in next-open strategies.

## v1.6.0-d1 · Performance

Recovered the Backtest report, checked realized returns against the original curve, added strict benchmark alignment and independent numerical fixtures. Previous v1.6 B–C milestones provide personal offline research and rule exports.

## v1.6.0-a · Research navigation

- Open Compact Screener directly from the chart rail. Maximize and dock retain one running scan, including its basket, search and selected row.
- Access Advanced Screener, Symbols Explorer and Watchlist independently in Research. Each desktop rail panel remembers its own width.
- Check the build badge and Settings for runtime mode, commit, assembly time and archive lag. Pages smoke checks run in Chromium on the published synthetic site.

## v1.5 · Graphite Intelligence

- Added independent search, watchlist, rule builder and inspector panels, reusable multi-frame filters, presets, personal CSV export, and current-session coverage.
- Aligned domestic Overview to the underlying IHSG candles. Added historical participation, sentiment, heatmap, relative rankings and sector research with editable baskets.
- Extended commands, archive labels, financial cards and dividend schedule handling. Original chart-side filters and analytical definitions retained.
- [Methods, limitations and before/after images](docs/graphite-intelligence.md).

## v1.4.2 · Harmonic Pro visualization

- Added chart-formatted upper and lower PRZ prices and individual visibility controls for PRZ labels and TP1–TP3.
- Replaced the 38.2% reference with 33%, 66% and 100% retracements of the final leg, including BC for Shark. Forming patterns use projected completion and confirmed patterns use the observed pivot. Reference levels still controls invalidation and targets. Target color and line style persist.
- These are visual references only. Detection, scoring, PRZ calculations and strategy execution are unchanged.

## v1.4.1 · Personal historical checkpoint

- Restored full local SQLite coverage with per-frame exclusions, atomic snapshots, guarded EOD, historical mode, Windows launcher and optional scheduler.
- Added precision mode, indicator export, mirrored pattern tests, triple reversals, strict 5-0, statistical density and confirmed Fibonacci clusters.
- Added Next open and cost settings shared across both testers, dated signal records, versioned analysis contracts, Gann Fan and short risk/reward drawings. Legacy execution and existing long drawings retained.
- [Coverage, benchmark, deployment scope and open validation](PROJECT_STATUS.md).

## v1.4 · Checkpoint parsial

- SQLite privat dan Refresh Data, 34 studi, swing terkonfirmasi, Harmonic Pro, pola geometris dan 9 drawing baru.
- Replay membatasi input ke prefix candle dan backtest membatasi array konteks hingga bar aktif. Label skor snapshot baru memakai skala /100.
- GitHub Pages menyajikan simulasi. Riwayat repo publik lama tidak berubah. Feed Yahoo live tetap menunggu izin dan kalender.

## v1.3 · Market Data Engine

- **Daily** · Validasi OHLCV sebelum publikasi, cache inkremental, retensi snapshot, laporan Actions dan audit arsip. Feed Yahoo belum diizinkan.
- **Makro** · Identitas instrumen dan empat seri bulanan BLS. Kalender contoh dikeluarkan. Jadwal resmi yang gagal diambil ditandai tidak tersedia.
- **Cakupan** · Breadth selaras tanggal, transparansi periode profil dan sumber berita, kontrak aksi korporasi dan status cakupan dividen.
- **Workspace** · Adapter bersama memisahkan tanggal observasi, waktu file dan ketersediaan sumber. Tidak ada aktivasi intraday.

## 1.3.0 P0 · Shared Data Foundation

Kontrak OHLCV harian dan adapter Yahoo opsional dengan validasi per batch, deteksi duplikat dan fallback snapshot. Pipeline produksi dan format JSON publik tetap sama.

## 1.2.7 · Final UX & Drawing Polish

- Screener memakai chip kategori dan panel Filters untuk batas harga serta nilai transaksi. Badge jumlah filter tetap terlihat saat panel dilipat. Tabel menggunakan angka tabular dan baris desktop ringkas.
- Auto Patterns dan Auto Harmonic tetap memanggil indikator. XABCD dan ABCD tersedia di kategori manual Patterns & Harmonics.
- Trend-Based Fibonacci Extension memakai tiga klik. Tentukan awal dan akhir tren, lalu pilih titik proyeksi. Untuk Parallel Channel, tentukan garis pertama lalu lokasi awal garis sejajar. Triangle memakai tiga titik dan Ellipse memakai dua sudut pembatas.
- Extended Line memperpanjang kedua ujung. Ray mempertahankan perilaku satu arah. Semua alat menggunakan penyimpanan drawing dan kontrol objek yang sama.

## 1.2.6 · Drawing manual

Enam kategori drawing bisa dilipat. Pilih XABCD atau ABCD lalu klik tiap anchor secara berurutan. Properties mencakup template manual, rasio, label, koordinat dan visibilitas timeframe. Pintasan kanan membuka pratinjau instrumen. Backtest penuh tersedia dari sidebar global, menu chart dan Quick Tester.

## 1.2.6 · Global application shell

Sidebar tiga mode, workspace berbasis URL, Market Overview, Sector Rotation, Economic Calendar dan pemulihan chart. Ruang kanan default empat bar. Skala harga menyesuaikan label mulai dari 54 px.

## 1.2.6 — Graphite chart workspace

- **Info** menampilkan identitas, OHLC candle terakhir pada pane aktif dan snapshot harian bertanggal. Saat replay, snapshot harian disembunyikan pada inspector.
- **Tester** menjalankan preset atau skrip tersimpan pada riwayat chart yang dimuat. **Full** membuka workspace Backtest dengan parameter yang sama dan riwayat lengkap. Saat replay, jalur Full dari Tester dinonaktifkan.
- RSI, Stoch RSI dan MACD memiliki kontrol lipat terpisah, pengaturan kontekstual dan legenda berbasis waktu crosshair. Gunakan drag atau panah atas/bawah pada pemisah.
- Tombol di kiri logo melipat rail desktop. Menu ⋯ memulihkan bilah shortcut dan navigasi ponsel. Fullscreen menyembunyikan panel tanpa mengubah preferensi.
- Enam rute disiapkan untuk modul mendatang. Tidak ada data contoh atau strategi baru.

## 1.2.5 — Graphite Pro

Dialog workspace, template drawing dan indikator menampilkan Done untuk perubahan yang langsung berlaku.

Menu ⋯ → Density memilih Compact atau Comfortable. Header menampilkan workspace aktif. Resizer kolom mendukung tombol panah. Tab memulihkan rentang bersama panel indikator. Pengaturan sinkronisasi dan simbol pembanding dipulihkan saat reload.

## 1.2.4 — Screener & Research

Screener dan Symbols memakai tabel dengan kolom yang dapat diurutkan, digeser ukurannya, diatur dan disimpan melalui Columns. Klik ticker untuk chart aktif atau panah untuk tab baru. Overview memuat snapshot, kinerja, rasio dan berita. Financials mengelompokkan metrik dan News menelusuri judul serta sumber.

## 1.2.3 — Charting ergonomics

Menu ⋯ pada drawing menyimpan template gaya dan default per alat. Object Manager mencari nama dan grup. Indicators → Manage mengatur urutan dan menyimpan konfigurasi. Tekan ? untuk referensi dan pengaturan tombol Alt. HELP menampilkan perintah baru.

## 1.2.2 — Advanced Workspace

Header memakai tab chart. Gunakan + untuk menambah, klik kanan atau ⋯ untuk rename, duplicate, urutkan dan tutup. Panah kiri dan kanan berpindah tab. Menu layout menyimpan preset, split dan dimensi. Watchlist mendukung beberapa daftar dan drag dalam Watchlist order.

## 1.2.1 — Graphite Pro UX

- P0 (`afbf224e`) menambahkan rail kanan dengan Watchlist dari pin Symbols, Screener, riset, Object Manager, Script dan Backtest. Pada ponsel gunakan **Tools**. Panel menyimpan tab dan lebar desktop.
- Toolbar seleksi mengikuti objek. Ubah warna, ketebalan dan pola garis, buka properti, kunci, duplikasi atau hapus dengan riwayat undo/redo yang sama.
- P1 (`eb65bae6`) menambahkan tombol ★ di bawah chart untuk mengelola favorit drawing dan indikator. Tombol indikator mengatur visibilitas atau mengaktifkan indikator yang belum aktif.
- Pilihan 1M, 3M, 6M, YTD, 1Y dan All mengikuti riwayat pane aktif hingga candle terakhir yang tersedia. Pada layar sempit, geser baris favorit dan rentang secara terpisah.
- [Checkpoint dan verifikasi](PROJECT_STATUS.md)

## 1.2 — GOZI Graphite

Commit aplikasi `e921cd9b` dengan baseline `58720b39`. Lihat [status dan verifikasi](PROJECT_STATUS.md).

- Tema Graphite, font sistem, angka tabular, tombol datar dan kontrol dialog yang konsisten. Opsi light serta preset candle lama tetap tersedia.
- Navigasi Chart, Overview, Financials, News dan Screener. Tombol ••• menampung Replay, Syariah, Objects, Script, Backtest, lot, simpan layout, undo/redo dan reset workspace. Ctrl+K tetap membuka palet.
- Harga header mengikuti candle pada pane aktif, termasuk posisi replay. Tanggal pada OHLC menunjukkan candle yang ditunjuk kursor. Waktu pembaruan snapshot ditampilkan terpisah.
- Drawer mengingat tab, visibilitas desktop dan lebar. Resizer indikator menyimpan tinggi panel yang benar. Toolbar, fullscreen, tabel dan backtest menyesuaikan ruang layar.
- [Screenshot sebelum dan sesudah](docs/screenshots/v1.2/). Data historis, provider, kalkulasi indikator, strategi dan workflow pasar tidak berubah.

## 1.1 — Charting Stability & User Experience

Basis pengembangan `1a729224`. Branch pemulihan `backup/v1.1-1a729224`.

- **Chart settings** (`a6d835a6`). Empat tab aktif dengan pratinjau, Apply, Cancel, Reset defaults, perbaikan filter confluence, format harga dan tampilan waktu pembaruan.
- **Drawing** (`92858e4b`). Klik kanan atau gunakan tombol •••, pilih objek, geser anchor, duplikasi, kunci, sembunyikan atau hapus. Satu drag menghasilkan satu langkah undo. Gunakan Object Tree untuk menampilkan kembali objek.
- **Properties** (`ba93878e`). Klik ganda untuk mengatur gaya, koordinat dan timeframe. Data lama tetap tersedia untuk rollback. Label teks ditampilkan sebagai teks biasa.
- **Fibonacci** (`d90168d3`). Level individual, warna, persentase, harga, fill, reverse, template dan default lokal. Pilih Templates, isi nama lalu Apply untuk menyimpan. Menyimpan nama yang sama mengganti template lokal tersebut.
- **Workspace**. Toolbar drawing dan daftar indikator bisa dilipat. Fullscreen mempertahankan rentang chart serta status screener. Lebar screener dipulihkan setelah keluar dari mode layar penuh. Unduhan PNG menjadi alternatif bila clipboard ditolak. Tes Fibonacci ikut dijalankan di workflow terminal.

Tidak ada perubahan file data, jadwal pasar, sumber data atau strategi. Pengujian browser memakai profil baru dan data yang telah tersedia. Hasil backtest hanya diperiksa untuk regresi fungsional.

# GOZI Terminal · Roadmap

## Graphite RC4 · v1.6.0-rc4 · c5b0ca72

[Capability matrix, evidence and release gates](docs/rc4-release.md). Release candidate for independent audit. Verify deployment and permitted ingestion before freeze. Preserve the existing v1.6 scope.

## Graphite RC3 · v1.6.0-rc3 · c03fdbfc

[Daily Market Brief, setup baskets, News Reader, Personal cache and validation](docs/market-intelligence-rc3.md). Next gate is owner UAT and independent audit. Live market and news permissions, Workers access and native Windows validation remain open. No stable promotion.

[Graphite RC2](docs/graphite-release.md) preceded RC3. Owner acceptance and independent Workers verification remain open. The active shell excludes Journal, Portfolio and Risk Management.

[UAT 9f408b32](docs/uat-v1.6.md) mencakup stabilisasi Journal, Network, Screener, Overview dan Rotation. Kalender resmi, akses penyedia dan pengujian Windows masih menunggu verifikasi.

K2 menambahkan tampilan Screener, perbandingan instrumen, alat bantu chart, jurnal Personal dan transfer pengaturan. [Cakupan dan pekerjaan tersisa](NEXT_SPRINT.md). Portfolio dan Risk Management masih direncanakan.

## v1.6 · Quantitative Intelligence

A · Research navigation. B–C · Personal session panels, event cache, historical studies and exported rules. D1 · Realized single-instrument performance report. D2 · Chronological validation and resampling. E · Return correlations and pair inspector. F · Common-panel network. G · Local studies and synthetic backtests. H · Equal-weight validation. I · Rotation transitions. J · Owner-managed supplementary data staging. No automated feed activation.



| Versi | Fokus | Status |
|---|---|---|
| 1.0 | Modularisasi, command palette, riset, registry, build | Selesai |
| 1.1 | Chart Settings, drawing, Fibonacci, kompatibilitas data pengguna | Selesai |
| 1.2 | Graphite, navigasi, panel persisten, konsistensi harga, regresi | Selesai |
| 1.2.1 | Rail kanan, toolbar objek, favorit, rentang tanggal | Selesai |
| 1.2.2 | Advanced Workspace | Selesai dan terdeploy |
| 1.2.3 | Charting ergonomics | Selesai dan terdeploy |
| 1.2.4 | Screener & Research | Selesai dan terdeploy |
| 1.2.5 | Graphite Pro | Selesai dan terdeploy |
| 1.2.6 | Shell global, Market Overview, Sector Rotation, panel chart, Quick Tester dan harmonik manual | Selesai dan terdeploy |
| 1.2.7 | Screener ringkas, kategori manual, Fibonacci Extension dan geometri | Selesai dan terdeploy |
| 1.3.0 P0 | Fondasi bersama untuk OHLCV harian | Selesai, diuji offline |
| 1.3.0 P1 | Pipeline produksi harian, validasi dan Actions | Implementasi, feed menunggu izin dan kalender |
| 1.3.1 | Macro Data dan Economic Calendar | Arsip makro dan 4 seri BLS, jadwal belum tersedia |
| 1.3.2 | Fundamental dan Corporate Actions | Profil arsip dan kontrak aksi, feed tertunda |
| 1.4.1 | Personal dan Advanced Technical Analysis | [Validasi offline](docs/technical-analysis.md) |
| 1.5 | Graphite Intelligence | [Implementasi dan validasi](docs/graphite-intelligence.md) |
| 1.6 | Quantitative Intelligence | [UAT dan batas validasi](NEXT_SPRINT.md) |

## Agenda lanjutan

**v1.4.1** · Arsip, presisi, pola, KDE, cluster Fibonacci, Gann, posisi dan backtest tersedia. Verifikasi Windows native, izin otomatisasi, kalender, basis harga dan EOD live tetap terbuka. RS sektor menunggu data yang sesuai.

**v1.5** · Screener, filter bertingkat, ranking, sentimen dan rotasi tersedia. Cakupan klasifikasi resmi, tanggal efektif, feed dividen dan data live tetap terbatas.

**v1.6 · Agenda validasi lanjutan.** Validasi di luar sampel untuk sentimen dan bobot, frekuensi bersyarat, ukuran sampel, interval kepercayaan, stabilitas, walk-forward, serta pengujian edge dan biaya transaksi. Riset korelasi, jaringan dan clustering. Tetapkan universe historis, kalender bersama, penanganan corporate action, hari tanpa perdagangan dan batas minimum observasi. Bandingkan korelasi return serta return relatif terhadap IHSG pada beberapa jendela. Uji stabilitas klaster dan sensitivitas ambang link di luar sampel. Tampilkan tanggal, cakupan dan ketidakpastian. Hubungan statistik tidak menunjukkan sebab akibat. Modul aktif hanya setelah hasil dan kontrak data tervalidasi.

## Rekomendasi berikutnya

1. **v1.3** — Verifikasi hak feed IDX serta kalender BEI, uji produksi harian saat diizinkan, tinjau 17 anomali dan lanjutkan verifikasi sumber jadwal rilis, laporan, aksi korporasi dan RSS. Intraday IDX ditunda.
2. **1.4** — Tetapkan fixture referensi dan toleransi numerik untuk analisis lanjutan. Periksa paritas kalkulasi dan perilaku replay.
3. **1.5** — Ukur latensi filter, pengurutan dan rendering seluruh daftar. Evaluasi virtualisasi berdasarkan hasil pengukuran.

Dockview tetap backlog. Fleksibilitas docking bebas perlu dibandingkan dengan biaya integrasi, navigasi keyboard, stabilitas chart dan migrasi layout pengguna. Versi 1.2.5 tetap menggunakan Flexbox, CSS Grid dan Lightweight Charts 4.1.1.


**v1.7** · Jurnal dan portofolio SQLite terpisah, impor, drawdown dan risiko. Integrasi AI, Crypto dan MT5 tetap rencana. Evaluasi hak data, keamanan dan unit instrumen sebelum menyambungkan layanan apa pun.

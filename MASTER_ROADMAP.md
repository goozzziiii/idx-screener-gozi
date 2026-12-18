# GOZI Terminal · Roadmap

Navigasi global 1.2.6 mencakup workspace Market, Research, Screener dan Backtest. Dividend Calendar menampilkan status cakupan. Correlations, Market Network, Workbench, Trading Journal, Portfolio serta Risk Management masih direncanakan.

Checkpoint aktif **v1.3 Market Data Engine · cakupan parsial**. [Checkpoint dan hasil tes](PROJECT_STATUS.md).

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
| 1.4 | Advanced Technical Analysis | Direncanakan |
| 1.5 | Advanced Screener | Direncanakan |
| 1.6 | Market Correlations dan Market Network | Riset direncanakan |

## Agenda riset, belum diimplementasikan

Elliott Wave, Pitchfork, Fibonacci Fan dan Time Zones ditunda ke agenda 1.4. Ray, Extended Line, Parallel Channel, Trend-Based Fibonacci Extension, Triangle dan Ellipse tersedia di 1.2.7. Deteksi harmonik baru masuk agenda riset 1.4 dan screening pola di 1.5. Alat manual 1.2.6 tidak menambahkan detektor.

**v1.4 · Indikator lanjutan.** Evaluasi SuperTrend, TTM Squeeze, kekuatan relatif terhadap IHSG dan profil volume. Definisikan sumber, periode pemanasan, parameter, kebutuhan granularitas volume dan perlakuan suspensi. Validasi terhadap fixture independen pada timeframe yang didukung dan uji agar replay tidak membaca masa depan. Jangan menyimpulkan distribusi volume intraday dari OHLC harian.

**v1.6 · Korelasi dan clustering.** Tetapkan universe historis, kalender bersama, penanganan corporate action, hari tanpa perdagangan dan batas minimum observasi. Bandingkan korelasi return serta return relatif terhadap IHSG pada beberapa jendela. Uji stabilitas klaster dan sensitivitas ambang link di luar sampel. Tampilkan tanggal, cakupan dan ketidakpastian. Hubungan statistik tidak menunjukkan sebab akibat. Modul aktif hanya setelah hasil dan kontrak data tervalidasi.

## Rekomendasi berikutnya

1. **v1.3** — Verifikasi hak feed IDX serta kalender BEI, uji produksi harian saat diizinkan, tinjau 17 anomali dan lanjutkan verifikasi sumber jadwal rilis, laporan, aksi korporasi dan RSS. Intraday IDX ditunda.
2. **1.4** — Tetapkan fixture referensi dan toleransi numerik untuk analisis lanjutan. Periksa paritas kalkulasi dan perilaku replay.
3. **1.5** — Ukur latensi filter, pengurutan dan rendering seluruh daftar. Evaluasi virtualisasi berdasarkan hasil pengukuran.

Dockview tetap backlog. Fleksibilitas docking bebas perlu dibandingkan dengan biaya integrasi, navigasi keyboard, stabilitas chart dan migrasi layout pengguna. Versi 1.2.5 tetap menggunakan Flexbox, CSS Grid dan Lightweight Charts 4.1.1.

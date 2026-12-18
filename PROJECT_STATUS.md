# GOZI Terminal · Status rilis 1.2

**Graphite** · commit aplikasi terakhir [e921cd9b](https://github.com/goozzziiii/idx-screener-gozi/commit/e921cd9b) · [HEAD main](https://github.com/goozzziiii/idx-screener-gozi/commits/main/). Commit dokumentasi sesudah rilis tidak memicu deployment ulang.

[GitHub Actions #50229088457](https://github.com/goozzziiii/idx-screener-gozi/actions/runs/50229088457) dan deployment [GitHub Pages](https://goozzziiii.github.io/idx-screener-gozi/) berstatus **success** untuk commit aplikasi tersebut menurut API GitHub.

## Fase 0–6

| Fase | Hasil |
|---|---|
| 0 | Backup GitHub `backup/v1.2-58720b39`, audit dan capture v1.1 |
| 1 | Token Graphite, tipografi sistem, palet candle dan grid |
| 2 | Navigasi utama, command palette, indikator snapshot dan menu sekunder |
| 3 | Chart diperluas, harga mengikuti candle aktif, OHLC historis bertanggal |
| 4 | Sidebar persisten, resizer, penyimpanan tinggi indikator dan reset layout |
| 5 | Dialog, tabel, screener, backtest, replay dan UI responsif |
| 6 | Build, regresi, inspeksi visual, deployment, dokumentasi |

## Perbandingan visual

| Viewport | Sebelum | Sesudah |
|---|---|---|
| Desktop 1440×900 | [v1.1](docs/screenshots/v1.2/before-1440.png) | [v1.2](docs/screenshots/v1.2/after-1440.png) |
| Mobile 390×844 | [v1.1](docs/screenshots/v1.2/before-390.png) | [v1.2](docs/screenshots/v1.2/after-390.png) |

Lebar area toolbar chart desktop bertambah dari 896 ke 966 px. Header ponsel sebelumnya memerlukan lebar 733 px, sekarang 390 px. Label pola dapat membungkus. Tombol Run Backtest tersedia tanpa menggeser header.

## Verifikasi

- Sembilan tes Python, registry indikator, Fibonacci dan build lulus. Browserslist memberi peringatan basis data browser yang kedaluwarsa.
- Chromium desktop dan mobile lulus tanpa error konsol pada skenario pengujian. Cakupan meliputi pengaturan, drawing, anchor, undo/redo, migrasi, persistensi, template Fibonacci, replay, multi-chart, filter, overview, rasio, berita dan eksekusi backtest. Inspeksi lebar tambahan dilakukan pada 768 dan 1024 px.
- Pada fixture BBCA, candle terakhir D/W/M dan ringkasan sama-sama 5.700. Header sebelumnya tetap mengikuti snapshot saat replay. Kini harga pada header mengikuti candle terakhir pada grafik, sedangkan kursor membaca histori. Tanggal periode dan waktu pengambilan snapshot dapat berbeda.
- Tidak ada perubahan pada data historis, engine Python, provider, strategi atau workflow terjadwal dibandingkan dengan `58720b39`.

## Batasan dan tindak lanjut

Proxy cloud menolak permintaan langsung ke domain Pages dengan HTTP 403. Screenshot berasal dari server lokal. Belum ada uji perangkat sentuh fisik atau browser selain Chromium. Tabel transaksi backtest menggunakan scroll horizontal pada layar sempit. Layout khusus yang sudah tersimpan dapat berbeda dari screenshot profil baru. Uji latensi feed dan kalender masuk [roadmap v1.3](MASTER_ROADMAP.md), belum dimulai. Dockview tetap backlog.

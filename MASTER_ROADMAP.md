# GOZI Terminal · Roadmap

Versi aktif **1.2.5 Graphite Pro**. [Checkpoint dan hasil tes](PROJECT_STATUS.md).

| Versi | Fokus | Status |
|---|---|---|
| 1.0 | Modularisasi, command palette, riset, registry, build | Selesai |
| 1.1 | Chart Settings, drawing, Fibonacci, kompatibilitas data pengguna | Selesai |
| 1.2 | Graphite, navigasi, panel persisten, konsistensi harga, regresi | Selesai |
| 1.2.1 | Rail kanan, toolbar objek, favorit, rentang tanggal | Selesai |
| 1.2.2 | Advanced Workspace | Implementasi dan regresi lokal |
| 1.2.3 | Charting ergonomics | Implementasi dan regresi lokal |
| 1.2.4 | Screener & Research | Implementasi dan regresi lokal |
| 1.2.5 | Graphite Pro | Implementasi dan regresi lokal |
| 1.3 | Market Data Engine | Direncanakan |
| 1.4 | Advanced Technical Analysis | Direncanakan |
| 1.5 | Advanced Screener | Direncanakan |

## Rekomendasi berikutnya

1. **1.3** — Mulai dengan audit hak penggunaan feed, kalender BEI, latensi dan kontrak timestamp. Uji rekonsiliasi data parsial dengan EOD serta pemulihan saat provider gagal sebelum mempertimbangkan penjadwalan.
2. **1.4** — Tetapkan fixture referensi dan toleransi numerik untuk analisis lanjutan. Periksa paritas kalkulasi dan perilaku replay.
3. **1.5** — Ukur latensi filter, pengurutan dan rendering seluruh daftar. Evaluasi virtualisasi berdasarkan hasil pengukuran.

Dockview tetap backlog. Fleksibilitas docking bebas perlu dibandingkan dengan biaya integrasi, navigasi keyboard, stabilitas chart dan migrasi layout pengguna. Versi 1.2.1 tetap menggunakan Flexbox, CSS Grid dan Lightweight Charts 4.1.1.

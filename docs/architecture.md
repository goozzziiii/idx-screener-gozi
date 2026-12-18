# Arsitektur GOZI Terminal 1.2

## Graphite dan workspace

Rilis aplikasi `e921cd9b`. [Status pengujian](../PROJECT_STATUS.md) dan [roadmap](../MASTER_ROADMAP.md).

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

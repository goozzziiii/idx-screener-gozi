# GOZI TERMINAL | IDX Market & Technical Workspace

**[v1.6.0-rc4 · Public research](docs/rc4-release.md)** · [Screener dan analisis pasar](docs/graphite-intelligence.md) · [Instalasi Windows dan Linux](PERSONAL.md) · [Cakupan dan pengujian](PROJECT_STATUS.md) · [Perubahan](CHANGELOG.md) · [Arsitektur](docs/architecture.md)

Gunakan GOZI.cmd untuk arsip lokal. GitHub Pages hanya menampilkan data sintetis. Feed otomatis belum aktif. Buka Features atau tekan Ctrl K, lalu cari “Compare stocks with IHSG”, “CRT historical statistics” atau “CRT win rate”.

Web terminal analisis teknikal dan *screener* saham Bursa Efek Indonesia (IDX) bergaya Bloomberg & TradingView. Dilengkapi dengan impor data pribadi dan dukungan *multi-timeframe* (`1D`, `1W`, `1M`), indikator teknikal dinamis, deteksi **Candle Range Theory (CRT)**, serta *drawing tools* interaktif.

---

## Fitur Utama

* **Interactive Technical Chart (TradingView Lightweight Charts)**
  * Mendukung timeframe **Daily (`1D`)**, **Weekly (`1W`)**, dan **Monthly (`1M`)**.
  * Kustomisasi tampilan chart (Dark/Light mode, warna body/wick/border candlestick).
* **Indikator Teknikal & Deteksi CRT Otomatis**
  * **Moving Average (`MA1` & `MA2`):** Mendukung SMA/EMA dengan periode dan warna yang bisa diatur langsung dari UI.
  * **Candle Range Theory (CRT):** Deteksi otomatis status `CONFIRMED` maupun `POTENTIAL` beserta garis level `CRTH`, `50% Mid`, dan `CRTL`.
  * **Sub-Pane Oscillators:** Dilengkapi **RSI (14)** dan **Stochastic RSI (10, 10, 5, 5)** standar TradingView.
* **TradingView-Style Drawing Tools**
  * Mendukung *Trendline*, *Extended Ray*, *Horizontal/Vertical Line*, *Rectangle/Zone*, *Fibonacci Retracement*, *Long/Short Position Box*, dan *Text Annotation*.
  * Objek gambar bisa dipilih, digeser, diubah ukurannya (*anchor handles*), diedit warnanya, dan tersimpan otomatis di `localStorage` per emiten & timeframe.
* **Multi-Filter IDX Screener & Full-Screen Table**
  * Filter emiten berdasarkan harga, nilai transaksi (Rp Miliar), status *CRT Bull* (`Confirmed`/`Potential`), posisi *Moving Average*, *StochRSI*, dan *RSI*.
  * Mode tabel layar penuh (*Full Screen*) untuk membandingkan seluruh metrik emiten sekaligus.
* **Otomatisasi Data Harian (GitHub Actions)**
  * Dijalankan secara terjadwal melalui `.github/workflows/daily_screener.yml` untuk mengunduh data historis 5 tahun dari Yahoo Finance dan memperbarui file JSON secara otomatis.

---

## 📂 Struktur Repository

```text
├── .github/workflows/
│   ├── terminal.yml          # Tes dan deployment antarmuka
│   └── daily_screener.yml    # Otomatisasi update data harian via GitHub Actions
├── data/
│   ├── charts/               # Data historis OHLCV & level CRT per emiten (<TICKER>.json)
│   └── screener_idx.json     # Ringkasan seluruh emiten IDX untuk tabel screener
├── daftar_saham.xlsx.xlsx    # Daftar emiten aktif BEI (sumber kode ticker)
├── index.html                # Antarmuka utama web workspace (HTML + Tailwind + JS)
├── screener.py               # Engine Python penarik data Yahoo Finance & kalkulasi teknikal
├── requirements.txt          # Dependensi Python (yfinance, pandas, openpyxl)
└── README.md                 # Dokumentasi proyek
```

## Terminal modular

Buka palet dengan **Ctrl+K**, **⌘ K**, atau tombol di kiri atas. Ketik kode saham seperti `BBCA` untuk Overview. Perintah lain termasuk `CHART TLKM`, `FA BBCA`, `NEWS BBCA`, `SCAN` dan `HELP`. Rasio mengikuti snapshot screener. Berita umum ditandai jika tidak ada kecocokan ticker. Tanggal pada Overview mengikuti candle harian, bukan waktu akses situs.

- `index.html` memuat skrip klasik berurutan agar handler lama tetap tersedia. `src/app/main.js` memulai aplikasi.
- `src/core/` menyimpan konfigurasi dan registry. `src/features/` memisahkan chart, indikator, drawing, replay, backtest, screener dan riset. `src/services/market.js` membaca JSON relatif terhadap situs Pages.
- `src/styles/` dan `vendor/` berisi tema, utilitas Tailwind, Lightweight Charts 4.1.1 dan lisensi. Jalankan `npm run build` setelah mengubah kelas utilitas dan sertakan perubahan hasil build.
- `backend/gozi/providers/yahoo.py` menjadi jalur unduhan screener. Skrip harian tetap di akar repositori. Data dan kunci drawing lama tetap digunakan. Dua preferensi baru ialah `gozi_v1_layout` dan `gozi_v1_width`.

### Pengembangan dan pengujian

Gunakan Python 3.11 dan Node 22 dari akar repositori. Aset terkompilasi sudah tersedia untuk server statis.

```sh
python -m pip install -r requirements.txt
npm ci --ignore-scripts
npm run build
node tests/registry.cjs
node tests/fibonacci.cjs
python -m unittest discover -s tests
python -m http.server 8000 --bind 127.0.0.1
```

Di terminal lain, jalankan `python tests/browser.py` dengan Playwright Python dan Chromium di `/usr/bin/chromium`. Tes menggunakan profil sementara. Tes menjalankan strategi bawaan dan memeriksa hasil yang ditampilkan tanpa menilai profitabilitas. Perbandingan indikator awal memakai candle dan volume BBCA harian pada commit `f9846a2` dengan toleransi nol.

### Prototipe intraday privat

Jalankan hanya untuk penggunaan yang diizinkan penyedia. Siapkan berkas tanggal perdagangan reguler terverifikasi, satu tanggal YYYY-MM-DD per baris. Kecualikan hari libur dan sesi khusus. Periksa kembali [jam BEI](https://www.idx.co.id/en/products-services/trading-hours-and-mechanism/) sebelum menjalankan.

```sh
python -m backend.gozi.intraday --trading-days /path/to/dates.txt --private-cache /path/outside/repo/gozi
```

Prototipe membaca lima simbol, satu hari per permintaan dan interval lima menit. Waktu bar berupa detik Unix UTC. Filter WIB mencakup sesi reguler 09.00–12.00 dan 13.30–15.50, Jumat 09.00–11.30 dan 14.00–15.50, tanpa lelang. Snapshot bisa parsial. Data yang terlambat lebih dari 20 menit atau gagal diambil mempertahankan observasi terakhir dengan status stale. Candle harian intraday selalu provisional. Data harian resmi dari pipeline GOZI menggantikan overlay saat tersedia. Pipeline harian memakai batas konservatif 16.30 WIB untuk CRT dan mengasumsikan berkas EOD berasal dari proses setelah penutupan. Tidak ada penjadwalan atau publikasi intraday. Hak penggunaan data dan latensi feed langsung belum diverifikasi.

### Deployment dan pemulihan

Workflow terminal menguji build dan sampel data sebelum mengirim aset ke Pages. Workflow harian tetap menjalankan keempat skrip sesuai jadwal. Untuk pemulihan pilih commit aplikasi yang bermasalah, gunakan `git revert` dalam urutan terbaru dahulu, uji kembali dan push biasa ke main. Gunakan branch `backup/pre-modernization-f9846a2` untuk pembanding. Jangan mengembalikan folder data ke snapshot lama atau membatalkan commit pembaruan harian.

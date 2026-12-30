# GOZI Personal v2.0.0

## EOD privat di perangkat yang selalu aktif

Izin pribadi telah dikonfirmasi pemilik. Akses otomatis Yahoo dan retensi cloud belum terverifikasi. Tidak ada data harga Personal yang dikirim ke GitHub Actions atau Pages oleh layanan ini. Build Worker tidak menjalankan Python atau menyediakan penyimpanan SQLite dengan sendirinya.

Gunakan akun Linux privat pada mesin yang sudah tersedia, dengan systemd user manager yang berjalan saat pengguna logout. Template [service](deploy/personal/gozi-eod.service) dan [timer](deploy/personal/gozi-eod.timer) memakai folder aplikasi `~/idx-screener-gozi`, virtualenv `~/.gozi-venv` dengan requirements.txt, serta `~/gozi-private/idx` bermode 0700 di luar Git. Jangan mengekspos folder ini lewat HTTP. Jangan menyalin arsip ke cloud sebelum haknya jelas.

- Di `personal-config.json` dalam folder privat, gunakan `verified_sessions` lengkap dan `calendar_through` tanggal akhir verifikasi kalender dalam format YYYY-MM-DD. Perbarui kalender sebelum kedaluwarsa. Hari libur mengikuti daftar sesi dan pengecualian `holidays`. Zona waktu Asia/Jakarta.
- Untuk cloud, layanan mensyaratkan `storage` bernilai `cloud` dan `cloud_storage_authorized` bernilai true sesuai hak sumber. Untuk NAS milik sendiri tanpa cloud, gunakan salinan unit lokal tanpa argumen `--cloud`. Pertahankan `--scheduled`.
- Yahoo tetap memerlukan izin otomatisasi tersendiri sesuai bagian EOD. Gunakan daftar `symbols` untuk store baru. Jangan menandai kesetaraan basis harga arsip tanpa verifikasi.
- Alternatif tanpa permintaan ke Yahoo memakai `provider` bernilai `csv` dan `source_id` yang membedakan sumber dan basis harga. Gunakan store terpisah. Ekspor resmi berizin harus tiba sebagai `eod.csv` melalui penggantian file atomik, dengan kolom `symbol,time,open,high,low,close,volume`. Sertakan IHSG dan universe tetap, minimal 40 sesi untuk awal, kemudian semua sesi terlewat hingga target. Timeframe panjang memerlukan riwayat cukup. Otomatisasi penuh memerlukan pengiriman file otomatis oleh sumber yang mengizinkannya.

Setelah prasyarat tersedia, jalankan perintah berikut dari akar aplikasi pada host privat.

```bash
install -d -m 700 ~/.config/systemd/user
install -m 600 deploy/personal/gozi-eod.{service,timer} ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user start gozi-eod.service && systemctl --user enable --now gozi-eod.timer
systemctl --user list-timers gozi-eod.timer
```

Periksa `status.json`, tanggal snapshot dan cakupan di Settings. Pemicu hari kerja 18.47 dan 23.19 WIB mengejar sesi tertinggal. Status parsial, gagal atau kalender kedaluwarsa menghasilkan kode keluar nonzero. Refresh Data memuat versi yang diterbitkan pada store yang sama. Akses terminal tetap di loopback. Untuk menghentikan jadwal gunakan `systemctl --user disable --now gozi-eod.timer`.

## RC4 · Pemeriksaan satu kali

1. Ekstrak aplikasi di folder baru. Tutup server lama dan jalankan GOZI.cmd dengan penyimpanan lama di luar Git. Pastikan Settings menampilkan Personal dan v2.0.0. Pasang Node.js untuk ringkasan regime otomatis. Tanpa Node gunakan Calculate breadth & sentiment. Gunakan CSV berizin bila izin Yahoo belum tersedia.
2. Jangan mengaktifkan sumber sebelum memeriksa izin akses otomatis, penyimpanan metadata, endpoint, batas permintaan dan kalender. Harga menggunakan personal-config.json sesuai panduan EOD. Berita opsional menggunakan news-config.json dalam %LOCALAPPDATA%\GOZI\IDX. Contoh nonaktif adalah `{"days":90,"authorized":{"Kontan Investasi":false}}`. Nama harus persis sesuai [registri](backend/gozi/news.py). Hanya nilai true untuk sumber yang sudah diverifikasi pemilik. Tidak ada URL atau kredensial dalam konfigurasi ini.
3. Setelah prasyarat terpenuhi, jalankan `./Install-GOZI.ps1` sekali dari PowerShell di folder aplikasi. Tinjau atau nonaktifkan task lama sebelum mengganti pendaftaran. Default EOD Senin–Jumat pukul 18.47 dan 23.19 WIB. Bila file konfigurasi berita ada, task Personal News memeriksa per jam termasuk akhir pekan. Pengguna harus login. Periksa Last Run Result dan Settings. Task terpasang tidak membuktikan ingest. Check local news menghormati batas satu jam. Buka kembali News atau gunakan Refresh Data untuk mengambil snapshot harga yang baru.
4. Biarkan headlines.sqlite3, konfigurasi dan ekspor di luar Git. Arsip tanpa zona waktu tidak dihitung sebagai berita hari ini. Periksa [status dan batasan](docs/rc4-release.md) sebelum menggunakan hasil.

## RC2 · Local access and existing records

Start GOZI.cmd, check the build in Settings and use the 127.0.0.1 address printed by the local launcher. Use the same browser profile and port. Journal, Portfolio and Risk Management are hidden from navigation and search. Existing local records are retained. Public Pages cannot open your journal. If the app reports unreadable storage, preserve the browser profile and check permissions and free space before recovery. Do not clear site data.

## K2 · Keep a separate local backup

Use GOZI.cmd with the existing external private folder and the same browser profile and loopback URL. Export Trading Journal CSV and symbol notes separately before clearing browser storage or changing origin. Notes, journal and alerts live in browser storage, outside SQLite. Anyone with profile access may read them. Keep all exports outside Git. Settings backup includes watchlists and layouts and excludes the journal, notes and alerts. Restoring settings replaces the supported preferences. Importing journal rows appends them.

Chart → Tools checks available closes only. Keep the app open and check observation dates. Calculators assume the fees you enter and cannot place orders. Market Overview needs verified local calendar records for a countdown. A launch does not establish provider access or scheduler success.

Untuk v1.6 gunakan salinan kode terbaru di folder terpisah. Pertahankan direktori data privat di luar checkout. Tutup server lama, lalu jalankan GOZI.cmd dari folder baru dengan direktori data yang sama. Buka Settings dan pastikan mode Personal, commit, sesi IHSG dan jumlah emiten tertinggal sesuai. Pembaruan Pages tidak memperbarui laptop. Tanda * menunjukkan perubahan lokal pada kode. Tanpa metadata Git atau arsip berstempel, commit ditampilkan sebagai unversioned.

Untuk v1.5 gunakan launcher yang sama. Pilih Screener untuk pemindaian, Market Overview untuk Calculate breadth & sentiment, atau Sector Rotation untuk Calculate rotation. Data lokal dimuat saat diperlukan. Simpan CSV di luar repo. [Panduan analisis](docs/graphite-intelligence.md).

## Windows 10/11

1. Pasang Python 3.11 64-bit dengan Python Launcher. Cek dengan `py -3.11 --version` di Command Prompt.
2. Unduh [ZIP main](https://github.com/goozzziiii/idx-screener-gozi/archive/refs/heads/main.zip) atau gunakan checkout lengkap. Ekstrak ke folder lokal pendek seperti `C:\GOZI` di luar OneDrive. Pastikan ada GOZI.cmd dan data\charts. Gunakan arsip hanya bila berhak.
3. Klik dua kali **GOZI.cmd**. Internet diperlukan untuk paket Python saat pertama kali dijalankan. Biarkan jendela terbuka sampai browser membuka http://127.0.0.1:8787/ . Tidak perlu Node atau server publik. Untuk menonaktifkan pemeriksaan provider saat startup dan menolak Refresh, jalankan `GOZI.cmd historical` dari folder tersebut.
4. Cek **Data & validation**. Pastikan 918 saham dan IHSG termuat, lalu periksa tanggal per simbol. Tab Indicators menyediakan mode matematika dan ekspor CSV. Tutup server dengan Ctrl+C. Simpan perubahan sebelum Refresh Data.

Launcher membuat environment di `%LOCALAPPDATA%\GOZI\env`. Database dan berkas chart berada di `%LOCALAPPDATA%\GOZI\IDX`. current.txt menunjuk ke snapshot aktif. Sediakan ruang untuk beberapa versi lengkap, sekitar 354 MiB per snapshot awal di Linux, ditambah dependensi. Batasi izin folder ke akun sendiri. Jangan sinkronkan, pindahkan ke repo, bagikan port, atau menjalankan strategi JS yang tidak dipercaya. Cadangkan folder sebelum migrasi. Jika perlu rollback, hentikan aplikasi dan task, lalu pulihkan salinan lengkap yang sudah diverifikasi. Pertahankan port dan profil browser untuk preferensi dan drawing.

## EOD opsional

Tidak ada task terpasang secara otomatis. Tanpa konfigurasi, adapter nonaktif. Jangan aktifkan sampai izin akses otomatis, kesesuaian basis harga dan kalender IDX dikonfirmasi. Gunakan personal-config.json di folder IDX saja. Provider yahoo memerlukan automation_authorized serta archive_basis_confirmed bernilai true, verified_sessions berupa daftar lengkap tanggal sesi YYYY-MM-DD yang disahkan pemilik, dan holidays untuk pengecualian. symbols opsional membatasi cakupan. IHSG selalu diperiksa. Nilai awal buffer_minutes 30 setelah 16.30 WIB, pace_seconds 2 dan review_sessions 5. Kalender perlu dipelihara manual.

Setelah semua syarat terpenuhi dan launcher pernah dijalankan, perintah PowerShell dari folder aplikasi adalah `./Install-GOZI.ps1`. Periksa GOZI Personal EOD di Task Scheduler. Akun harus login dan mesin perlu menyala atau tersedia kembali untuk susulan. Pasang ulang bila folder aplikasi berpindah. Gunakan `GOZI.cmd update` untuk pemeriksaan manual. Server juga memeriksa saat startup dan Refresh Data. Periksa status.json dan review.json di folder privat untuk hasil aktual. Berhasil menjalankan task tidak menjamin data baru. Perbedaan harga historis perlu ditinjau. Kegagalan IHSG menghalangi penerbitan, kegagalan saham dapat menghasilkan pembaruan parsial.

Uji otomatis memakai Linux dan fixture. Uji Windows native masih diperlukan untuk instalasi bersih, pembukaan ulang, mode historical, hak akses folder dan pemicu task. Tidak ada bukti update live.

## Arsip di Linux, macOS atau WSL

Dengan environment Python 3.11 dan dependensi di bawah, jalankan sekali dari root proyek dengan tujuan baru di luar Git.

```sh
"$HOME/.gozi-venv/bin/python" -m backend.gozi.archive "$HOME/gozi-idx"
"$HOME/.gozi-venv/bin/python" -m backend.gozi.local "$HOME/gozi-idx" --historical --open
```

## Alternatif CSV terpisah di POSIX

Petunjuk berikut memakai store CSV terpisah. Jangan mengimpor CSV ke folder arsip IDX.

Untuk Linux, macOS atau WSL dengan Python 3.11 dan filesystem POSIX. Di WSL gunakan direktori home Linux. Jalankan dari root proyek. Gunakan komputer pribadi tepercaya dan folder yang tidak tersinkron ke cloud. Jangan taruh ekspor di repo, folder Pages atau server statis. Jangan gunakan port forwarding.

## Persiapan sekali

```sh
python3.11 -m venv "$HOME/.gozi-venv"
"$HOME/.gozi-venv/bin/python" -m pip install -r requirements.txt
mkdir -m 700 -p "$HOME/gozi-private"
```

Simpan ekspor berizin sebagai `~/gozi-private/idx.csv` dalam UTF-8 dengan header persis berikut.

```csv
symbol,time,open,high,low,close,volume
```

- Gunakan kode saham empat karakter kapital tanpa .JK, serta IHSG. Tanggal sesi WIB YYYY-MM-DD, harga rupiah desimal titik tanpa pemisah ribuan dan volume saham dalam lembar. Gunakan konvensi volume indeks dari sumber. Jangan isi nilai yang hilang dengan nol.
- Impor awal perlu minimal 40 bar valid per simbol termasuk IHSG. Gunakan sejarah lebih panjang untuk indikator, weekly dan monthly. Validasi hari libur dan kelengkapan sejarah di sumber. Importer hanya memeriksa akhir pekan, batas 16.30 WIB dan daftar sesi yang diberikan.
- Pilih ID sumber yang mencakup basis penyesuaian harga. Pertahankan ID, basis, serta kumpulan simbol saat memperbarui. Untuk perubahan atau koreksi gunakan direktori store baru. Tidak ada penggabungan dengan arsip Yahoo.

## Pembaruan

Ganti ID dan tanggal contoh dengan sumber dan sesi terverifikasi. Untuk pembaruan berikutnya CSV cukup berisi bar baru untuk semua simbol. Masukkan seluruh sesi yang terlewat dipisah koma. Satu bar per simbol per sesi. Jika saham disuspensi atau data belum lengkap, pertahankan snapshot sebelumnya.

```sh
source "$HOME/.gozi-venv/bin/activate"
python -m backend.gozi.personal "$HOME/gozi-private/idx.csv" \
  --directory "$HOME/gozi-private/store" --source broker_raw \
  --sessions 2025-01-31
python -m backend.gozi.local "$HOME/gozi-private/store"
```

Buka http://127.0.0.1:8787/ di komputer yang sama. Setelah impor berikutnya klik Refresh Data. Ctrl+C menghentikan server. Preferensi, gambar dan strategi lokal milik origin ini terpisah dari Pages. Jalankan hanya skrip strategi tepercaya.

## Batasan dan pemulihan

Setiap impor sukses menyimpan versi lengkap di store dan mengganti symlink current secara atomik. Kegagalan sebelum pergantian mempertahankan versi aktif. Pantau ruang disk. Untuk rollback, hentikan server dan importer, periksa target dengan `ls -l` dalam store, lalu arahkan current ke folder snapshot lama yang telah diperiksa dengan `ln -sfn snapshot-NAMA current`.

Breadth hanya mencakup saham impor. Chart harian memakai jendela bawaan 320 bar. Riwayat penuh disimpan di history.json di luar jalur HTTP. Makro, berita dan fundamental tidak disediakan dalam mode ini. Tidak ada permintaan API pasar atau fallback ke GitHub. Pengguna dan proses lain di komputer yang sama masih dapat mengakses port lokal. Data tidak dienkripsi oleh GOZI.

Repo dan Pages lama tetap publik. Menghentikan Pages saja tidak menutup akses raw dan riwayat. Untuk migrasi terpisah, privatkan repo, nonaktifkan publikasi dan verifikasi akses anonim. Akses jarak jauh memerlukan VPN atau autentikasi server untuk seluruh aset termasuk JSON. Penyimpanan privat memerlukan kontrol akses dan mungkin biaya transfer atau kuota. GitHub Actions dapat tetap dipakai untuk tes tanpa unggahan data pribadi.

## Store terpisah v1.4 · Cache dan pembaruan

Setiap versi baru memiliki market.sqlite3 dan salinan history.json. Impor berikutnya memigrasikan store lama. Tombol Refresh Data mengambil versi terbaru dan memuat ulang halaman. Simpan edit sebelum refresh. Versi lengkap menghabiskan ruang disk.

Yahoo tetap mati. Jangan mengaktifkan tanpa izin eksplisit untuk akses otomatis dan penggunaan data. Hanya setelah izin diverifikasi, gunakan store terpisah berizin 700 di luar Git dengan personal-config.json. Tetapkan provider ke yahoo, symbols ke daftar kode saham tanpa sufiks, verified_sessions ke array lengkap tanggal sesi IDX terverifikasi termasuk minimal 40 sesi awal, dan automation_authorized ke true. IHSG otomatis disertakan. Perbarui kalender sendiri termasuk pengecualian hari libur. Setelah 16.30 WIB jalankan python -m backend.gozi.update PATH_STORE dari root proyek melalui penjadwal lokal pada 18.47 dan 23.19 WIB Asia/Jakarta. Server juga memeriksa saat startup. Kesalahan satu simbol mempertahankan seluruh versi. Permintaan serial berjarak satu detik, satu retry untuk timeout/koneksi. Tidak ada penjadwal yang diinstal atau API yang diaktifkan.

### Catatan operasi v1.4

- Refresh Data memeriksa update yang diizinkan, mengalihkan versi dan memuat ulang halaman. Hanya satu kerja impor per store. Gunakan satu tab saat mengganti versi.
- Untuk pemanggilan harian di Linux dengan cron yang mendukung CRON_TZ, gunakan contoh di bawah setelah izin dan kalender lengkap. Sesuaikan path absolut. Skrip memeriksa tanggal yang diizinkan dan melewatkan sesi yang sudah ada. Jangan menyimpan config di repo atau GitHub Actions.
- Harga mentah bisa direvisi karena split. Data berbeda pada tanggal yang sama memerlukan pemeriksaan dan store baru. Metadata aksi dari provider belum menjadi penyesuaian historis atau perhitungan return.
- Config tidak terpasang secara otomatis. Mode CSV dapat dipakai tanpa config. Sesi tidak diverifikasi terhadap kalender daring. Status melalui tanggal terakhir tidak menjamin kalender lokal telah diperbarui.

```cron
CRON_TZ=Asia/Jakarta
47 18 * * 1-5 cd /path/to/idx-screener-gozi && "$HOME/.gozi-venv/bin/python" -m backend.gozi.update "$HOME/gozi-private/yahoo-store"
19 23 * * 1-5 cd /path/to/idx-screener-gozi && "$HOME/.gozi-venv/bin/python" -m backend.gozi.update "$HOME/gozi-private/yahoo-store"
```

## Riset v1.6

Untuk studi event di Quantitative Workbench, pasang Node.js 22 di PATH selain Python dan dependensi Personal. Restart GOZI.cmd lalu buka server lokal dari launcher. Pilih Event study, periode, horizon dan simbol. Untuk seluruh arsip gunakan Daily dan RSI crossing 50 atau RVOL. Jalankan satu pekerjaan lokal pada satu waktu. File aturan dan hasil ekspor harus disimpan di luar Git. Pages hanya menyediakan simulasi dengan data sintetis. Panduan lengkap ada di [metodologi riset](docs/quantitative-research.md).

## Data tambahan privat

Salin [template](docs/templates/supplement.csv.example) ke luar Git. Gunakan hanya data yang boleh Anda olah. Jalankan `python -m backend.gozi.enrichment PRIVATE_ROOT INPUT.csv` dari proyek. Semua kolom wajib terisi. Gunakan tanggal ISO untuk effective dan timestamp ISO dengan offset zona waktu untuk available_at. Untuk news, economic_calendar, benchmark, intermarket dan session, effective juga harus memakai timestamp berzona. Tulis satu baris per interval bursa terverifikasi dengan category=session, symbol=IDX, field=nama interval, effective=waktu buka, value=waktu tutup, keduanya +07:00, unit=WIB. Untuk holiday gunakan tanggal saja. Simpan sumber yang dapat diperiksa. Jam mengikuti waktu perangkat. Data kalender ini hanya untuk tampilan dan tidak mengubah scheduler.

Kategori lain adalah sector, industry, theme, corporate_action, dividend dan financial. Nilai dividend, financial, benchmark dan intermarket harus numerik. Simpan revisi dengan available_at baru. Data tambahan disimpan terpisah, belum otomatis mengganti data aplikasi atau mengubah perhitungan. Settings → Data health → Check SQLite & coverage memeriksa database, cakupan dan jumlah observasi tambahan. Gunakan [template harga](docs/templates/prices.csv.example) hanya bersama prosedur impor OHLCV terpisah di atas.

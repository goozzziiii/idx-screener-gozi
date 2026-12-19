# GOZI v1.4 lokal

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

## v1.4 · Cache dan pembaruan

Setiap versi baru memiliki market.sqlite3 dan salinan history.json. Impor berikutnya memigrasikan store lama. Tombol Refresh Data mengambil versi terbaru dan memuat ulang halaman. Simpan edit sebelum refresh. Versi lengkap menghabiskan ruang disk.

Yahoo tetap mati. Jangan mengaktifkan tanpa izin eksplisit untuk akses otomatis dan penggunaan data. Hanya setelah izin diverifikasi, gunakan store terpisah berizin 700 di luar Git dengan personal-config.json. Tetapkan provider ke yahoo, symbols ke daftar kode saham tanpa sufiks, verified_sessions ke array lengkap tanggal sesi IDX terverifikasi termasuk minimal 40 sesi awal, dan automation_authorized ke true. IHSG otomatis disertakan. Perbarui kalender sendiri termasuk pengecualian hari libur. Setelah 16.30 WIB jalankan python -m backend.gozi.update PATH_STORE dari root proyek melalui penjadwal lokal pada 17.00 WIB Asia/Jakarta. Server juga memeriksa saat startup. Kesalahan satu simbol mempertahankan seluruh versi. Permintaan serial berjarak satu detik, satu retry untuk timeout/koneksi. Tidak ada penjadwal yang diinstal atau API yang diaktifkan.

### Catatan operasi v1.4

- Refresh Data memeriksa update yang diizinkan, mengalihkan versi dan memuat ulang halaman. Hanya satu kerja impor per store. Gunakan satu tab saat mengganti versi.
- Untuk pemanggilan harian di Linux dengan cron yang mendukung CRON_TZ, gunakan contoh di bawah setelah izin dan kalender lengkap. Sesuaikan path absolut. Skrip memeriksa tanggal yang diizinkan dan melewatkan sesi yang sudah ada. Jangan menyimpan config di repo atau GitHub Actions.
- Harga mentah bisa direvisi karena split. Data berbeda pada tanggal yang sama memerlukan pemeriksaan dan store baru. Metadata aksi dari provider belum menjadi penyesuaian historis atau perhitungan return.
- Config tidak terpasang secara otomatis. Mode CSV dapat dipakai tanpa config. Sesi tidak diverifikasi terhadap kalender daring. Status melalui tanggal terakhir tidak menjamin kalender lokal telah diperbarui.

```cron
CRON_TZ=Asia/Jakarta
0 17 * * 1-5 cd /path/to/idx-screener-gozi && "$HOME/.gozi-venv/bin/python" -m backend.gozi.update "$HOME/gozi-private/yahoo-store"
```

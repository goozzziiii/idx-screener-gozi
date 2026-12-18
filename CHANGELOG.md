# GOZI Terminal

## 1.1 — Charting Stability & User Experience

Basis pengembangan `1a729224`. Branch pemulihan `backup/v1.1-1a729224`.

- **Chart settings** (`a6d835a6`). Empat tab aktif dengan pratinjau, Apply, Cancel, Reset defaults, perbaikan filter confluence, format harga dan tampilan waktu pembaruan.
- **Drawing** (`92858e4b`). Klik kanan atau gunakan tombol •••, pilih objek, geser anchor, duplikasi, kunci, sembunyikan atau hapus. Satu drag menghasilkan satu langkah undo. Gunakan Object Tree untuk menampilkan kembali objek.
- **Properties** (`ba93878e`). Klik ganda untuk mengatur gaya, koordinat dan timeframe. Data lama tetap tersedia untuk rollback. Label teks ditampilkan sebagai teks biasa.
- **Fibonacci** (`d90168d3`). Level individual, warna, persentase, harga, fill, reverse, template dan default lokal. Pilih Templates, isi nama lalu Apply untuk menyimpan. Menyimpan nama yang sama mengganti template lokal tersebut.
- **Workspace**. Toolbar drawing dan daftar indikator bisa dilipat. Fullscreen mempertahankan rentang chart serta status screener. Lebar screener dipulihkan setelah keluar dari mode layar penuh. Unduhan PNG menjadi alternatif bila clipboard ditolak. Tes Fibonacci ikut dijalankan di workflow terminal.

Tidak ada perubahan file data, jadwal pasar, sumber data atau strategi. Pengujian browser memakai profil baru dan data yang telah tersedia. Hasil backtest hanya diperiksa untuk regresi fungsional.

# Penanganan masalah

- Form masih demo. Periksa `apiOrigin`, origin yang diizinkan, status API, dan kelengkapan konfigurasi Vercel.
- Pesan layanan terganggu. Periksa akses service account, batas grid, kapasitas layanan Sheets dan koneksi DSN. Jalankan `node --env-file=.env scripts/reconcile.js` untuk baris belum terkonfirmasi. Jalankan berkala untuk membersihkan tiket dan bucket pembatasan kedaluwarsa.
- Konflik baris. Periksa pasangan database dan spreadsheet, perubahan posisi baris, dan pemulihan backup. Jangan pindahkan data sampai pemetaan diverifikasi.
- Tiket kedaluwarsa. Isi kembali dengan nomor yang sama untuk menerima tiket baru.
- Statistik keanggotaan kosong. Verifikasi peserta di WhatsApp dan catat di kolom W.

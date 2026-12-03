# Arsitektur

`GitHub Pages → Vercel /api/register → Postgres (indeks dan cadangan baris) → Sheets RAW → tiket → /api/whatsapp-redirect`

Postgres menyimpan keunikan HMAC webinar dan nomor E.164. Setiap registrasi mencadangkan baris permanen pada tab `02_LEADS`. Percobaan bersamaan memproses payload awal ke alamat yang sama. Jika respons Google hilang, server membaca ulang baris lalu membandingkan nilai sebelum menerbitkan tiket. Setelah terkonfirmasi, payload sementara dihapus dari Postgres. Simpan kedua penyimpanan dalam pasangan yang sama saat pemulihan. Jangan mengubah secret HMAC tanpa migrasi indeks.

Tiket acak 256-bit hanya tersimpan sebagai hash dengan masa berlaku 20 menit. Penggunaan kembali selama masa berlaku memakai waktu permintaan pertama. Pemeriksaan status di Sheets dilakukan sebelum pengalihan. Status grup dan kehadiran dikelola tim.

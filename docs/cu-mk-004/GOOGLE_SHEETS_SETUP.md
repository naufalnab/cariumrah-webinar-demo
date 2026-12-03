# Setup Google Sheets

CRM produksi dibuat dan akses pemilik diverifikasi melalui Drive. Buka tautan CRM dari handover percakapan. Akun pemilik memberikan akses Editor kepada service account khusus proyek. Aktifkan Google Sheets API di proyek Google Cloud. Gunakan spreadsheet dan Postgres berbeda untuk preview.

Untuk inisialisasi spreadsheet kosong alternatif, siapkan konfigurasi server lalu jalankan `node --env-file=.env scripts/init-crm.js --apply`. Inisialisasi menambahkan tujuh tab. CRM yang telah ada sudah memiliki tab tersebut. Untuk kalender dashboard gunakan Asia/Jakarta.

Jalankan pengujian tulis melalui API hanya pada target preview. Baca kembali baris dan dashboard. Saat membersihkan preview kosong khusus pengujian, kosongkan sel uji tanpa menggeser baris dan bersihkan record pengujian terkait di Postgres.

# Laporan pengujian

- `npm test` lulus 20 skenario, termasuk deduplikasi SQL pada PGlite, pengulangan setelah timeout, tiket kedaluwarsa, rate limiting, CORS, validasi, dan redaksi kegagalan.
- Playwright lokal lulus tiga skenario. Chromium desktop menggunakan tombol fallback. Emulasi Pixel 7 dan iPhone 13 menggunakan pengalihan otomatis.
- Sheets produksi dibaca kembali melalui konektor saat kosong. Dashboard menunjukkan nol dan tautan kampanye dihitung. API Vercel belum diuji menulis lewat service account produksi.
- Perangkat fisik, browser Instagram/TikTok, dan undangan WhatsApp resmi memerlukan verifikasi penerimaan. Redirect tiruan berakhir pada endpoint HTTP lokal.

# Laporan deployment

| Komponen | Hasil |
|---|---|
| GitHub Pages | HTTP 200 di halaman demo publik |
| Vercel | Deployment `dpl_BizHSh8L1i4eQngk274fPQFa8n48` berstatus READY |
| Health | HTTP 200 dari domain API produksi |
| Status | HTTP 200 dengan `enabled: false` untuk origin GitHub Pages |
| Registrasi | HTTP 403 dengan kode CLOSED saat registrasi ditutup |
| CORS | Preflight HTTP 204 untuk origin GitHub Pages |

Domain API produksi adalah [cariumrah-webinar-api.vercel.app](https://cariumrah-webinar-api.vercel.app/api/health). URL deployment spesifik dilindungi Vercel Authentication. Deploy ini memuat file server saja, dari commit implementasi `20cce9a65ec15b61a4186dd75c0da384fb003f5f`. Build pertama gagal karena sumber backend-only masih memicu perintah build frontend. Build kedua menetapkan perintah pemeriksaan sintaks eksplisit untuk paket sumber backend.

Pengaturan produksi sudah memuat ID CRM, origin GitHub Pages, URL landing page, ID webinar, versi consent, dan `REGISTRATION_ENABLED=false`. Gunakan [panduan konfigurasi](ENVIRONMENT_VARIABLES.md) untuk secret serta DSN. Uji preview dengan CRM dan database terpisah. Pastikan tepat satu baris muncul setelah retry dan endpoint mengembalikan 303 ke grup uji. Setelah verifikasi dan persetujuan pemilik, pasangkan origin backend di frontend, deploy perubahan, dan jalankan smoke test final.

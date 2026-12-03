# Variabel lingkungan

| Variabel | Nilai atau sumber |
|---|---|
| REGISTRATION_ENABLED | `false` sampai verifikasi preview dan konfigurasi produksi selesai |
| WEBINAR_ID | `CU-WBN-001` |
| CONSENT_VERSION | `1.0` |
| PUBLIC_LANDING_PAGE_URL | URL halaman GitHub Pages dengan path |
| ALLOWED_ORIGINS | Origin HTTPS tanpa path, dipisahkan koma |
| GOOGLE_SHEETS_SPREADSHEET_ID | ID native CRM dari Google Sheets |
| GOOGLE_SERVICE_ACCOUNT_EMAIL | Akun khusus yang diberi akses editor CRM |
| GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY | Secret service account yang disimpan di server |
| DATABASE_URL | DSN Postgres terisolasi dengan TLS |
| REGISTRATION_HASH_SECRET | Secret acak minimal 32 karakter, stabil selama umur indeks |
| WHATSAPP_WEBINAR_GROUP_URL | Undangan resmi dari admin grup |

Terapkan `server/schema.sql` sebelum membuka pendaftaran. Gunakan nilai terpisah pada Preview dan Production. Set `apiOrigin` dalam `js/funnel-config.js` ke origin HTTPS backend setelah verifikasi.

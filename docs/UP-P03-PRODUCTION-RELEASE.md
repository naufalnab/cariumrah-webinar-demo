# UP-P03 — Laporan Rilis Produksi

**Keputusan: NO-GO (per 31 Desember 2026, sore WIB).** Registrasi tetap ditutup. Landing page belum boleh dipakai untuk promosi.

URL resmi yang dituju: https://cariumrah.com/webinar/hijrah (saat ini **404**, routing belum diaktifkan).

## Temuan

- Sumber produksi = branch `feat/cu-mk-004-v003-production-activation` (commit `9673949`, PR #2 masih terbuka). HTML dan `js/app.js` hasil build route identik dengan yang dilayani produksi; beberapa file JS/CSS lain juga identik.
- Penyebab pesan "Pendaftaran belum dibuka": `GET /api/registration-status` dari origin `https://cariumrah.com` menjawab `enabled: false`. Server menonaktifkan registrasi bila `REGISTRATION_ENABLED` bukan `true` atau ada konfigurasi wajib yang kosong. Nilai variabel produksi belum bisa diperiksa.
- Permintaan status dari origin lain ditolak 403 (allowlist CORS bekerja).
- Akun Vercel CLI yang tersedia tidak punya akses ke project backend maupun website utama. Google Drive, Neon, dan Vercel di browser belum login.

## Blocker (perlu pemilik)

1. Akses Vercel ke project backend dan website utama.
2. Akses Google ke spreadsheet CRM (tab `02_LEADS`).
3. Akses Neon ke database produksi (verifikasi data dan pembersihan data uji).

## Perubahan di branch `up-p03-go-live`

- `.gitattributes`: paksa akhiran baris LF. Checkout Windows (CRLF) membuat build route gagal membuang blok prototipe.
- `tests/browser/journeys.py`: jalan di Windows, dan label tombol disesuaikan dengan halaman saat ini.
- Laporan ini. Tidak ada perubahan pada kode aplikasi.

## Hasil uji

- Unit/integrasi: 40/40 lulus. `npm audit` (runtime): 0 kerentanan.
- Cek route staging lokal: 4/4 lulus.
- Skenario browser lokal (database tertanam, CRM tiruan, grup palsu): 35 lulus, 0 gagal, 1 tidak dijalankan (URL live), 1 tidak berlaku (website korporat).
- Produksi, hanya baca, 360×800 / 390×844 / 768×1024 / 1440×900: HTTP 200, tanpa overflow horizontal, tanpa gambar rusak, video hero termuat. Dibuka dari domain `vercel.app`, satu error konsol 403 pada status registrasi (sesuai allowlist).

| ID | Uji | Lokal | Produksi |
|---|---|---|---|
| E01 | Halaman termuat | PASS | PASS (URL backend); domain resmi FAIL (404) |
| E02 | CSS/JS/gambar | PASS | PASS (URL backend) |
| E03–E04 | Hero desktop/mobile | PASS | PASS termuat; scroll tidak diuji |
| E05–E08 | Form, wajib isi, nomor, persetujuan | PASS | BLOCKED (form ditutup) |
| E09 | Registrasi valid | PASS | BLOCKED |
| E10–E12 | Database, CRM, kecocokan | PASS (tiruan) | BLOCKED |
| E13–E15 | Duplikat dan konkuren | PASS | BLOCKED |
| E16–E20 | Redirect WhatsApp dan token | PASS (grup palsu) | BLOCKED |
| E21 | Error API aman | PASS | NOT STARTED |
| E22 | Origin tidak sah ditolak | PASS | PASS (status registrasi) |
| E23 | Tanpa rahasia di aset klien | PASS | PASS (pemindaian build) |
| E24 | Homepage tidak terdampak | NOT APPLICABLE | Baseline HTTP 200; regresi setelah routing NOT STARTED |
| E25 | Pembersihan data uji | NOT APPLICABLE | NOT APPLICABLE (belum ada data uji produksi) |

## Tracker

| ID | Pekerjaan | Status |
|---|---|---|
| W16 | Audit deployment produksi | BLOCKED (ID deployment tidak bisa diverifikasi) |
| W17 | Audit aktivasi registrasi | PASS (perilaku); nilai env BLOCKED |
| W18 | Integrasi frontend/backend | PASS lokal; produksi BLOCKED |
| W19 | OIDC produksi | BLOCKED |
| W20 | Aktivasi form | BLOCKED |
| W21 | Validasi peserta | PASS lokal |
| W22 | Deduplikasi produksi | BLOCKED |
| W23 | Persistensi database | BLOCKED |
| W24 | Sinkronisasi CRM | BLOCKED |
| W25 | Redirect WhatsApp | BLOCKED |
| W26 | E2E browser | PASS lokal; produksi BLOCKED |
| W27 | Uji responsif | PASS (tampilan); form produksi BLOCKED |
| W28 | Audit keamanan/privasi | IN PROGRESS |
| W29 | Pembersihan data uji | NOT APPLICABLE |
| W30 | Persiapan rollback | IN PROGRESS |
| W31 | Verifikasi routing domain utama | BLOCKED |
| W32 | Aktivasi routing | BLOCKED |
| W33 | Regresi homepage | NOT STARTED |
| W34 | Buka registrasi | BLOCKED |
| W35 | Smoke test akhir | BLOCKED |
| W36 | Dokumentasi akhir | IN PROGRESS |

## Rencana rollback (belum diuji)

1. Tutup registrasi: set `REGISTRATION_ENABLED=false`, lalu redeploy backend.
2. Backend: promote kembali deployment produksi yang dicatat tepat sebelum rilis.
3. Routing: nonaktifkan hanya rule "Webinar Hijrah ke Madinah" di project website utama lalu publish. Jangan publish perubahan staged lain.
4. Pastikan `https://cariumrah.com/` tetap HTTP 200.

## Catatan non-kritis

- Halaman masih `noindex, nofollow`. Tidak menghambat promosi lewat tautan; putuskan bila halaman ingin muncul di mesin pencari.
- Halaman masih menyebut susunan materi "menunggu konfirmasi narasumber".
- Bila Google Sheets gagal tepat saat redirect, atau baris CRM diurutkan ulang, peserta mendapat pesan error alih-alih masuk grup. Jangan mengurutkan `02_LEADS`.

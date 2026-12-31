# UP-P03 — Laporan Rilis Produksi

**Keputusan: GO-LIVE** — 31 Desember 2026, registrasi publik terbuka di URL resmi sejak sekitar 15.19 WIB; pemeriksaan selesai sekitar 15.25 WIB.

- URL produksi: https://cariumrah.com/webinar/hijrah
- Deployment backend: `dpl_FHArHvwUGxMWyz6VQCZ3c3Ltq4ys` (rebuild dari sumber `dpl_79Hg9MxwapKj7dWxvPuLQDYEaUmh`)
- Kode aplikasi: `9673949` (branch `feat/cu-mk-004-v003-production-activation`, PR #2). HTML dan `js/app.js` hasil build route identik dengan produksi; kode server tidak bisa dibandingkan byte demi byte.
- Commit laporan: branch `up-p03-go-live`.

## Perubahan yang dilakukan di produksi

1. `REGISTRATION_ENABLED` backend: `false` → `true` (penyebab form tertutup), lalu redeploy sumber yang sama.
2. Publish satu rule rewrite `/webinar/hijrah` di project website utama (satu-satunya perubahan staged).
3. Counter baris database direset ke 2 setelah data uji dihapus (tabel kosong).

Tidak ada perubahan kode aplikasi, DNS, atau desain. Di repo hanya `.gitattributes` (LF), perbaikan tes browser, bukti, dan laporan ini.

## Verifikasi

- **OIDC produksi:** issuer mode tim sesuai harapan; runtime produksi berhasil menulis dan membaca ulang spreadsheet lewat Workload Identity (tanpa kunci privat).
- **Database:** constraint unik `identity_key` dan `row_number` ada; lead uji tersimpan, tidak ada `pending_row` tertinggal.
- **CRM `02_LEADS`:** baris sesuai database (ID, nama, nomor E.164); teks berawalan `=` dinetralkan; kolom U:V mencatat redirect.
- **WhatsApp:** HTTP 303 ke tautan undangan yang valid; pratinjau WhatsApp menampilkan grup "Webinar Hijrah ke Madinah | Cari Umrah". Tidak ada pesan dikirim atau grup dimasuki. Redirect bukan bukti peserta bergabung.
- **Homepage:** status homepage, aset, `sitemap.xml`, `robots.txt`, dan dua path tetangga identik sebelum dan sesudah routing.
- **Log produksi (1 jam):** tidak ada error aplikasi. Entri level error hanya peringatan deprecation SSL dari library `pg`.

## Matriks uji

| ID | Uji | Hasil | Lingkungan |
|---|---|---|---|
| E01–E02 | Halaman dan aset | PASS | domain resmi |
| E03–E04 | Hero sinematik desktop/mobile (video bergerak saat scroll) | PASS | domain resmi |
| E05 | Form dapat diakses, submit via keyboard | PASS | domain resmi |
| E06–E08 | Wajib isi, nomor salah, tanpa persetujuan | PASS | API produksi |
| E09–E12 | Registrasi, database, CRM, kecocokan | PASS | produksi |
| E13–E15 | Duplikat, format nomor setara, 5 request konkuren | PASS | API produksi |
| E16–E18 | Redirect, tujuan, pencatatan | PASS | produksi |
| E19–E20 | Token palsu / kedaluwarsa → 410 | PASS | produksi (kedaluwarsa dipaksa lewat SQL pada tiket uji) |
| E21 | Kegagalan API menampilkan pesan aman | PASS | domain resmi (respons 503 disimulasikan di browser) |
| E22 | Origin tidak sah → 403 | PASS | API produksi |
| E23 | Tanpa rahasia di aset klien | PASS | pemindaian build |
| E24 | Homepage tidak terdampak | PASS | produksi |
| E25 | Data uji dibersihkan | PASS | 4 lead, 13 tiket, 4 baris CRM |

Tambahan: payload terlalu besar ditolak; rate limit 429 aktif; viewport 360×800, 390×844, 768×1024, 1440×900 tanpa overflow atau gambar rusak. Lokal: 40/40 unit/integrasi, 35 skenario browser lulus, `npm audit` runtime 0 kerentanan.

Tidak diuji: perangkat fisik/iOS Safari, kegagalan Google Sheets di produksi (hanya lokal), eksekusi rollback.

Bukti: `artifacts/up-p03/`.

## Tracker

| ID | Pekerjaan | Status |
|---|---|---|
| W16 | Audit deployment produksi | PASS |
| W17 | Audit aktivasi registrasi | PASS |
| W18 | Integrasi frontend/backend | PASS |
| W19 | OIDC produksi | PASS |
| W20 | Aktivasi form | PASS |
| W21 | Validasi peserta | PASS |
| W22 | Deduplikasi produksi | PASS |
| W23 | Persistensi database | PASS |
| W24 | Sinkronisasi CRM | PASS |
| W25 | Redirect WhatsApp | PASS |
| W26 | E2E browser | PASS |
| W27 | Uji responsif | PASS |
| W28 | Audit keamanan/privasi | PASS |
| W29 | Pembersihan data uji | PASS |
| W30 | Persiapan rollback | PASS (disiapkan, belum dieksekusi) |
| W31 | Verifikasi routing domain utama | PASS |
| W32 | Aktivasi routing | PASS |
| W33 | Regresi homepage | PASS |
| W34 | Buka registrasi | PASS |
| W35 | Smoke test akhir | PASS |
| W36 | Dokumentasi akhir | PASS |

## Rollback

1. **Tutup form cepat:** promote/rollback backend ke `dpl_79Hg9MxwapKj7dWxvPuLQDYEaUmh` (dibuat saat registrasi masih tertutup): `vercel rollback dpl_79Hg9MxwapKj7dWxvPuLQDYEaUmh`. Alternatif: set `REGISTRATION_ENABLED=false` lalu redeploy.
2. **Lepas URL resmi:** di project website utama, `vercel routes disable "Webinar Hijrah ke Madinah"` lalu `vercel routes publish`. Versi routing saat ini `ce19e02b-8536-4190-8c9d-8cbe4ee20951`.
3. Pastikan https://cariumrah.com/ tetap HTTP 200.

## Operasional

- Jangan mengurutkan, menyisipkan, atau menghapus baris di `02_LEADS`; redirect dan sinkronisasi memakai posisi baris.
- Bila pendaftar mendapat error setelah Sheets terganggu, jalankan `scripts/reconcile.js` dengan environment produksi.

## Isu tersisa (non-kritis)

- Halaman masih `noindex, nofollow`: tautan promosi tetap bekerja, tetapi tidak muncul di mesin pencari.
- Halaman masih menyebut susunan materi "menunggu konfirmasi narasumber".
- Bila Google Sheets gagal tepat saat redirect, peserta melihat pesan error alih-alih masuk grup.
- Project Vercel berada di paket Hobby, yang menurut ketentuan Vercel untuk penggunaan non-komersial. Perlu ditinjau pemilik.
- 2FA akun Vercel belum aktif.
- Laporan belum disalin ke Google Drive: folder proyek webinar tidak ditemukan dari akun yang login.

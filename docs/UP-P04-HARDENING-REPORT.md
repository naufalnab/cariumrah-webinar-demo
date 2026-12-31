# UP-P04 — Pengerasan Pasca Go-Live (CU-MK-004)

Tanggal: 31 Desember 2026 (WIB). URL resmi: https://cariumrah.com/webinar/hijrah

## 1. Ringkasan

- Kode `e8079b7` (cabang `up-p04-hardening`) sudah dirilis ke produksi: `dpl_EZ2qzxsGvDNFiE69GkheQM73FXkD`.
- Target rollback: `dpl_FHArHvwUGxMWyz6VQCZ3c3Ltq4ys` (kode `9673949`). Baca bagian 6 sebelum rollback.
- Registrasi tetap terbuka. Konten webinar dan `noindex` tidak diubah.
- Saat rilis, database dan CRM produksi berisi 0 peserta.

## 2. Perubahan

| Masalah | Perbaikan |
|---|---|
| Status redirect ditulis berdasarkan nomor baris, sehingga sort/sisip/hapus bisa mengenai peserta lain | API hanya menambah baris (append). Redirect dicatat di tab `07_REDIRECT_LOG` berdasarkan `lead_id`; kolom U:V di `02_LEADS` dihitung dengan rumus |
| Sinkronisasi CRM yang gagal tidak dipulihkan | Cek `lead_id` sebelum append, retry terbatas (429/5xx/koneksi putus), lease 30 detik di database, pemulihan 1 data tertunda setiap ada registrasi sukses |
| Gangguan CRM bisa menghalangi redirect WhatsApp | Redirect tetap berjalan; dicatat `CRM_REDIRECT_PENDING` dan disusulkan kemudian |
| Append bisa mulai di kolom S bila ada baris kosong (ditemukan di preview) | Anchor `A1` dan penolakan bila hasil tidak mulai di kolom A |
| Rumus `A2:A` bergeser bila baris disisipkan di atas data (ditemukan di preview) | Rumus memakai rentang satu kolom penuh |
| Peringatan SSL database | `sslmode` `prefer`/`require`/`verify-ca` dinaikkan ke `verify-full`; tidak ada pelemahan TLS |
| Header keamanan halaman webinar | `nosniff`, `Referrer-Policy`, CSP `frame-ancestors 'none'` |

Skema database (aditif, aman untuk kode lama): `webinar_lead.sync_claimed_at`, `webinar_lead.redirect_synced`.
Build produksi tidak menjalankan migrasi; jalankan `server/schema.sql` secara manual sebelum deploy yang mengubah skema.

## 3. Bukti uji yang dapat diulang (commit `e8079b7`)

| Perintah | Hasil |
|---|---|
| `npm test` | 51/51 lulus |
| `WEBINAR_ROUTE_STAGING=1 node scripts/staging-route-check.js` | 4/4 lulus |
| `npm audit` | 0 kerentanan |
| `python tests/browser/journeys.py` (Chromium) | 34 lulus, 0 gagal, 1 tidak dijalankan |
| `ENGINE=webkit python tests/browser/journeys.py` | 34 lulus, 0 gagal, 1 tidak dijalankan |
| `ENGINE=webkit DEVICE="iPhone 13" python tests/browser/journeys.py` | 34 lulus, 0 gagal, 1 tidak dijalankan |

Yang tidak dijalankan: pemeriksaan #36 (canonical live), karena uji ini memakai server staging.
"Mobile Safari" adalah emulasi WebKit, bukan perangkat iPhone fisik.

### Preview dengan Google Sheets dan database terpisah (data sintetis)

- Kirim ganda bersamaan menghasilkan tepat satu baris; nomor yang sama tidak membuat baris baru.
- Status redirect tetap benar setelah sort Z→A, hapus baris, dan sisip dua baris di atas data.
- **Simulasi gangguan** (ID spreadsheet tidak ada): registrasi menjawab 503, redirect tetap 303. Setelah pulih, satu registrasi baru menyusulkan data dan redirect yang tertunda.
- **Uji rollback**: kode lama dipasang di preview setelah U1/V1 diganti header biasa; 2 registrasi dan redirect berhasil tanpa menimpa baris lama. Roll-forward dengan rumus dipasang ulang memulihkan log redirect.

Uji gangguan mencakup spreadsheet tidak dapat ditemukan; kuota habis (429) dan 5xx diuji lewat tes otomatis, bukan pada Google asli.

### Produksi

| Pemeriksaan | Hasil |
|---|---|
| `/webinar/hijrah`, `/`, `/api/health` | 200 |
| `/api/registration-status` | `enabled: true` |
| Registrasi sintetis, lalu kirim ulang | 200, 200; satu baris CRM |
| Redirect WhatsApp (tidak diikuti) | 303; `REDIRECT_REQUESTED` pada `lead_id` yang sama |
| Log runtime deployment baru | Tidak ada error maupun peringatan SSL (sampel 8 request) |
| Homepage dibanding baseline | Status, ukuran, dan aset identik |
| Chromium, WebKit desktop, WebKit iPhone 13 (tanpa submit) | Form tampil, tanpa overflow/error, scroll berjalan |

Data sintetis produksi sudah dihapus (baris CRM, baris log redirect, 1 lead dan 2 tiket di database). Penghitung baris database dikembalikan ke 2.

## 4. Operasional CRM

- Jangan mengetik di kolom U:V `02_LEADS`; isian manual akan merusak rumus seluruh kolom.
- Jangan mengubah nama tab `07_REDIRECT_LOG` atau kolom `lead_id`.
- Sort/sisip baris tidak lagi mengacaukan status redirect; tampilan filter tetap disarankan.
- Data tertunda tanpa registrasi baru dapat disusulkan dengan `node scripts/reconcile.js` (butuh environment produksi).

Rumus:

```
U1: =ARRAYFORMULA(IF(ROW(A:A)=1,"whatsapp_redirect_status",IF(A:A="",,IF(COUNTIF('07_REDIRECT_LOG'!A:A,A:A),"REDIRECT_REQUESTED","NOT_REQUESTED"))))
V1: =ARRAYFORMULA(IF(ROW(A:A)=1,"whatsapp_redirect_at_wib",IF(A:A="",,IFNA(VLOOKUP(A:A,'07_REDIRECT_LOG'!A:B,2,FALSE)))))
```

## 5. Keamanan dan kelayakan paket

- Pemindaian riwayat git tidak menemukan rahasia; `.env`, sumber server, dan `.git` menjawab 404.
- Variabel produksi yang sensitif bertipe *Secret*.
- **Paket Vercel:** Terms of Service (Last Updated 19 Oktober 2026) membatasi paket Hobby untuk penggunaan pribadi/non-komersial. Proyek ini komersial, sehingga perlu keputusan pemilik untuk upgrade ke Pro. Tidak ada pembelian yang dilakukan.
- Temuan pengaturan akses akun disampaikan langsung ke pemilik dan sengaja tidak dicantumkan di repositori publik ini.

## 6. Prosedur rollback

1. Di `02_LEADS`, ganti rumus U1 dengan teks `whatsapp_redirect_status` dan V1 dengan `whatsapp_redirect_at_wib`. Riwayat tetap ada di `07_REDIRECT_LOG`.
2. Rollback proyek API ke `dpl_FHArHvwUGxMWyz6VQCZ3c3Ltq4ys`.
3. Verifikasi health, registration-status, dan satu registrasi sintetis, lalu hapus data ujinya.
4. Kolom database baru tidak perlu dihapus.

Kode lama menulis pada nomor baris dari database. Ia menolak menimpa baris terisi (`SHEET_ROW_CONFLICT`, registrasi 503), yang bisa terjadi bila baris disisipkan manual; baris kosong di antara data juga mungkin muncul.

Roll-forward: kosongkan isian U:V yang ditulis kode lama, pasang lagi rumus, lalu deploy; rekonsiliasi mengisi ulang log redirect.

## 7. Sisa keputusan pemilik

1. Upgrade paket Vercel (kelayakan komersial).
2. Tinjau temuan pengaturan akses yang disampaikan terpisah.
3. Konten webinar yang belum dikonfirmasi dan pencabutan `noindex`.

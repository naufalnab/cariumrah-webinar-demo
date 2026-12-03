# Laporan deployment

Halaman publik GitHub Pages mengembalikan HTTP 200 untuk pengalaman demo. Bit aktivasi frontend kosong dan server default tertutup. Deployment backend dapat diverifikasi melalui `GET /api/health`. Endpoint `/api/registration-status` harus mengembalikan enabled false sebelum aktivasi. Selesaikan uji preview dengan database dan CRM terpisah, verifikasi respons 303 dan periksa tepat satu baris setelah retry. Gunakan hanya data sintetis di preview. Aktifkan produksi setelah pemilik mengonfirmasi akses, undangan, dan kebijakan retensi.

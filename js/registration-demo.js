/* Cari Umrah x Umrah Provider — CU-MK-004 V002
   Standalone client-side registration simulation (zero network, zero storage) */

export function initRegistrationDemo() {
  const byId = (id) => document.getElementById(id);
  const form = byId('form');
  const fillBtn = byId('fill');
  const resetBtn = byId('reset');
  const result = byId('result');
  const summary = byId('summary');
  const next = byId('next');

  if (!form || !fillBtn || !resetBtn || !result || !summary || !next) return;

  fillBtn.addEventListener('click', () => {
    const sample = {
      nama: 'Peserta Demo',
      wa: '080000000000',
      dom: 'Surabaya',
      tujuan: 'Tinggal sekaligus berusaha',
      modal: 'Rp900 juta–Rp1,2 miliar',
      waktu: '6–12 bulan',
      keluarga: 'Bersama keluarga',
      tanya: 'Bagaimana rincian biaya awal dan biaya tahunan?'
    };

    Object.entries(sample).forEach(([key, value]) => {
      const el = byId(key);
      if (el) el.value = value;
    });

    const optin = byId('optin');
    if (optin) optin.checked = true;
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const optinChecked = Boolean(byId('optin')?.checked);
    const rows = [
      ['Nama', byId('nama')?.value ?? ''],
      ['Domisili', byId('dom')?.value ?? ''],
      ['Tujuan', byId('tujuan')?.value ?? ''],
      ['Kesiapan dana', byId('modal')?.value ?? ''],
      ['Target waktu', byId('waktu')?.value ?? ''],
      ['Rencana', byId('keluarga')?.value ?? ''],
      ['Pertanyaan', byId('tanya')?.value?.trim() || '—'],
      ['Persetujuan follow-up', optinChecked ? 'Ya (simulasi)' : 'Tidak']
    ];

    summary.replaceChildren();
    rows.forEach(([label, val]) => {
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = val;
      summary.append(dt, dd);
    });

    next.textContent = optinChecked
      ? 'Usulan tindak lanjut: edukasi webinar dan verifikasi kebutuhan oleh tim. Kelayakan belum dinilai.'
      : 'Usulan tindak lanjut: edukasi webinar saja; tanpa kontak pemasaran tambahan.';

    form.hidden = true;
    result.hidden = false;
    result.focus();
  });

  resetBtn.addEventListener('click', () => {
    form.reset();
    summary.replaceChildren();
    result.hidden = true;
    form.hidden = false;
    byId('nama')?.focus();
  });
}

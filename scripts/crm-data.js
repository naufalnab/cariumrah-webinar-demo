import { interests, timelines } from '../js/webinar-options.js';

export const title = 'Cari Umrah — CRM Webinar Hijrah ke Madinah';
export const tabNames = ['00_README', '01_DASHBOARD', '02_LEADS', '03_FOLLOW_UP', '04_CAMPAIGNS', '05_CONFIGURATION', '06_EVENT_LOG', '07_REDIRECT_LOG'];

// U1 and V1 of 02_LEADS. Matched by lead_id, so they stay right however rows are moved.
// Whole-column references on purpose: A2:A would shift when a row is inserted above row 2,
// while the output does not, showing each status one participant off.
export const redirectFormulas = [
  '=ARRAYFORMULA(IF(ROW(A:A)=1,"whatsapp_redirect_status",IF(A:A="",,IF(COUNTIF(\'07_REDIRECT_LOG\'!A:A,A:A),"REDIRECT_REQUESTED","NOT_REQUESTED"))))',
  '=ARRAYFORMULA(IF(ROW(A:A)=1,"whatsapp_redirect_at_wib",IF(A:A="",,IFNA(VLOOKUP(A:A,\'07_REDIRECT_LOG\'!A:B,2,FALSE)))))',
];
export const columns = ('lead_id registered_at_wib webinar_id full_name whatsapp_e164 domicile occupation primary_interest hijrah_timeline webinar_consent marketing_consent consent_version utm_source utm_medium utm_campaign utm_content utm_term referrer landing_page registration_status whatsapp_redirect_status whatsapp_redirect_at_wib group_membership_status attendance_status follow_up_status assigned_to last_contacted_at next_follow_up_at notes updated_at_wib').split(' ');
export const campaign = 'webinar_hijrah_madinah';
export const landing = 'https://naufalnab.github.io/cariumrah-webinar-demo/';
export const links = [
  ['Instagram Bio', 'instagram', 'social', 'bio'],
  ['Instagram Story', 'instagram', 'social', 'story'],
  ['Instagram Reel', 'instagram', 'social', 'reel'],
  ['TikTok Bio', 'tiktok', 'social', 'bio'],
  ['YouTube Description', 'youtube', 'video', 'description'],
  ['Threads', 'threads', 'social', 'post'],
  ['WhatsApp Broadcast', 'whatsapp', 'messaging', 'broadcast'],
  ['Partner Referral', 'partner', 'referral', 'referral'],
  ['Facebook', 'facebook', 'social', 'post'],
  ['Direct', 'direct', 'direct', 'direct'],
];
export const statuses = {
  19: ['REGISTERED', 'CANCELLED'],
  20: ['NOT_REQUESTED', 'REDIRECT_REQUESTED'],
  22: ['UNKNOWN', 'JOINED_VERIFIED', 'NOT_JOINED_VERIFIED', 'LEFT_VERIFIED'],
  23: ['NOT_YET_RECORDED', 'ATTENDED', 'ABSENT'],
  24: ['NEW', 'CONTACTED', 'RESPONDED', 'QUALIFIED', 'FOLLOW_UP_REQUIRED', 'CONVERTED', 'NOT_INTERESTED', 'DO_NOT_CONTACT'],
};
const leads = (column) => "'02_LEADS'!" + column + '2:' + column;
const registered = leads('T') + ',"REGISTERED"';
const count = (column, value) => '=COUNTIFS(' + registered + ',' + leads(column) + ',"' + value + '")';
const time = leads('B');
const date = 'TEXT(TODAY(),"yyyy-mm-dd")';
const dateCount = (condition) => '=COUNTIFS(' + registered + ',' + time + ',' + condition + ')';
const metrics = [
  ['Total terdaftar', '=COUNTIF(' + registered + ')'],
  ['Hari ini (WIB)', dateCount(date + '&"*"')],
  ['7 hari terakhir', '=SUM(E9:E15)'],
  ['Permintaan pengalihan WhatsApp', count('U', 'REDIRECT_REQUESTED')],
  ['Keanggotaan terverifikasi', count('W', 'JOINED_VERIFIED')],
  ['Keanggotaan belum diketahui', count('W', 'UNKNOWN') + '+' + count('W', '').slice(1)],
  ['Perlu tindak lanjut', count('Y', 'FOLLOW_UP_REQUIRED')],
  ['Lead berkualifikasi', count('Y', 'QUALIFIED')],
  ['Hadir di webinar', count('X', 'ATTENDED')],
  ['Lead terkonversi', count('Y', 'CONVERTED')],
];
const groups = [
  ['Pendaftaran harian', ...Array.from({ length: 14 }, (_, i) => [
    '=TEXT(TODAY()-' + (13 - i) + ',"yyyy-mm-dd")', dateCount('TEXT(TODAY()-' + (13 - i) + ',"yyyy-mm-dd")&"*"')])],
  ['Kanal akuisisi', ...[...new Set(links.map((row) => row[1])), 'referral'].map((key) => [key, count('M', key)])],
  ['Ketertarikan', ...Object.entries(interests).map(([key, label]) => [label, count('H', key)])],
  ['Tahapan peserta', ...[0, 3, 4, 8, 9].map((i) => [metrics[i][0], '=B' + (i + 2)])],
  ['Status tindak lanjut', ...statuses[24].map((key) => [key, count('Y', key) + (key === 'NEW' ? '+' + count('Y', '').slice(1) : '')])],
  ['Rencana hijrah', ...Object.entries(timelines).map(([key, label]) => [label, count('I', key)]), ['Kosong', count('I', '')]],
];
const dashboard = [['Metrik', 'Jumlah'], ...metrics];
for (const [index, group] of groups.entries()) {
  const column = 3 + index * 3;
  group.forEach((entry, row) => {
    dashboard[row] ??= [];
    dashboard[row][column] = Array.isArray(entry) ? entry[0] : entry;
    dashboard[row][column + 1] = Array.isArray(entry) ? entry[1] : 'Jumlah';
  });
}
export const chartGroups = groups.map((group) => ({ title: group[0], length: group.length }));
export const workbook = [
  [['Panduan CRM webinar'], ['Gunakan 01_DASHBOARD untuk memantau hasil.'],
    ['Gunakan tampilan filter di 02_LEADS. Kolom U-V dihitung otomatis dari 07_REDIRECT_LOG; jangan diisi manual.'],
    ['03_FOLLOW_UP adalah tampilan otomatis. Laporkan perubahan di 02_LEADS.'],
    ['Kolom Y–AD digunakan untuk tindak lanjut. Verifikasi grup dan kehadiran secara manual di W–X.'],
    ['Kosong pada U/W/X/Y berarti NOT_REQUESTED/UNKNOWN/NOT_YET_RECORDED/NEW.'],
    ['04_CAMPAIGNS berisi tautan promosi, 05_CONFIGURATION berisi referensi, 06_EVENT_LOG untuk catatan operasi.'],
    ['Akses internal saja. Ekspor hanya bila perlu melalui prosedur penanganan data tim.']],
  dashboard,
  [[...columns.slice(0, 20), ...redirectFormulas, ...columns.slice(22)]],
  [['Lead ID', 'Nama', 'WhatsApp', 'Ketertarikan', 'Tindak lanjut', 'PIC', 'Kontak terakhir', 'Tindak lanjut berikutnya', 'Catatan'],
    [`=IFNA(FILTER({'02_LEADS'!A2:A,'02_LEADS'!D2:E,'02_LEADS'!H2:H,'02_LEADS'!Y2:AC},'02_LEADS'!T2:T="REGISTERED"),"")`]],
  [['Penempatan', 'Sumber', 'Media', 'Konten', 'Kampanye', 'URL'],
    ...links.map((row, index) => {
      const r = index + 2;
      return [...row, campaign, `="${landing}?utm_source="&ENCODEURL(B${r})&"&utm_medium="&ENCODEURL(C${r})&"&utm_campaign="&ENCODEURL(E${r})&"&utm_content="&ENCODEURL(D${r})`];
    })],
  [['Pengaturan', 'Nilai (referensi)'], ['webinar_id', 'CU-WBN-001'], ['webinar_title', 'Webinar Hijrah ke Madinah'],
    ['webinar_status', 'PLANNED'], ['registration_enabled', 'false'], ['consent_version', '1.0'],
    ['timezone', 'Asia/Jakarta'], ['campaign_name', campaign]],
  [['event_id', 'event_timestamp_wib', 'lead_id', 'event_type', 'campaign_id', 'result', 'error_code'],
    [`=IFNA(QUERY({ARRAYFORMULA(IF('02_LEADS'!A2:A="","",'02_LEADS'!A2:A&"-registered")),'02_LEADS'!B2:B,'02_LEADS'!A2:A,ARRAYFORMULA(IF('02_LEADS'!A2:A="","","registration_succeeded")),'02_LEADS'!O2:O,ARRAYFORMULA(IF('02_LEADS'!A2:A="","","OK"));ARRAYFORMULA(IF('02_LEADS'!U2:U="REDIRECT_REQUESTED",'02_LEADS'!A2:A&"-redirect","")),'02_LEADS'!V2:V,'02_LEADS'!A2:A,ARRAYFORMULA(IF('02_LEADS'!U2:U="REDIRECT_REQUESTED","whatsapp_redirect_requested","")),'02_LEADS'!O2:O,ARRAYFORMULA(IF('02_LEADS'!U2:U="REDIRECT_REQUESTED","OK",""))},"select * where Col1 is not null order by Col2 desc",0),"")`]],
  [['lead_id', 'redirect_requested_at_wib']],
];

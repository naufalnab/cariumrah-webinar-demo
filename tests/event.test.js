import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { eventStart } from '../js/event-config.js';
import { eventState } from '../js/event-status.js';
import { validate } from '../server/validation.js';

const at = (iso) => eventState(Date.parse(iso), false);

test('confirmed start is one instant in every time zone', () => {
  assert.equal(new Date(eventStart).toISOString(), '2027-01-03T13:00:00.000Z');
  assert.equal(Date.parse(eventStart), Date.parse('2027-01-03T16:00:00+03:00'));
});
test('countdown counts to the start and never goes negative', () => {
  assert.deepEqual(at('2027-01-01T18:58:59+07:00').parts, { days: 2, hours: 1, minutes: 1, seconds: 1 });
  assert.deepEqual(at('2027-02-01T00:00:00Z').parts, { days: 0, hours: 0, minutes: 0, seconds: 0 });
});
test('event-day, start and later states without an invented end', () => {
  assert.equal(at('2027-01-02T23:59:59+07:00').phase, 'upcoming');
  assert.equal(at('2027-01-03T00:00:00+07:00').phase, 'today');
  assert.equal(at('2027-01-03T20:00:00+07:00').phase, 'started');
  assert.doesNotMatch(at('2027-01-05T00:00:00+07:00').message, /selesai/);
  assert.equal(eventState(Date.parse('2027-01-05T00:00:00Z'), true).phase, 'ended');
});
test('property interest is accepted and earlier values remain valid', () => {
  const settings = { webinarId: 'CU-WBN-001', consentVersion: '1.0' };
  for (const primary_interest of ['property', 'settle', 'business', 'exploring']) {
    assert.ok(validate({ webinar_id: 'CU-WBN-001', consent_version: '1.0', full_name: 'Peserta Uji',
      domicile: 'Surabaya', whatsapp: '081234567890', primary_interest, webinar_consent: true,
      marketing_consent: false }, settings));
  }
});
test('production route build drops the prototype and uses absolute asset paths', async () => {
  execFileSync(process.execPath, ['scripts/build-route.js'], { env: { ...process.env, API_ORIGIN: '' } });
  const html = await readFile('dist-route/webinar/hijrah/index.html', 'utf8');
  assert.doesNotMatch(html, /PROTOTYPE|Simulasi|id="form"|(prototype|production):(start|end)/);
  assert.doesNotMatch(html, /(href|src|data-src-\w+)="(assets|css|js)\//);
  assert.equal(html.match(/id="daftar"/g).length, 1);
  assert.match(html, /noindex/);
  assert.doesNotMatch(await readFile('dist-route/webinar/hijrah/js/app.js', 'utf8'), /RegistrationDemo/);
});

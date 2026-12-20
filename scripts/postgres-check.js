// Registration storage against a real PostgreSQL server (pg driver, pooled connections).
// The spreadsheet stays simulated. Refuses any database that is not on this machine.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { confirmLead, registerLead, requestRedirect } from '../server/storage.js';

const url = new URL(process.env.TEST_DATABASE_URL ?? '');
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw Error('Only a local throwaway database is allowed');
process.env.REGISTRATION_HASH_SECRET = 'local-postgres-check-only-secret-0000';

const db = new pg.Pool({ connectionString: url.href, max: 8 });
const settings = { webinarId: 'CU-WBN-001', consentVersion: '1.0', landingPage: 'https://landing.example/' };
const data = (phone) => ({ full_name: 'Peserta Uji', whatsapp: phone, domicile: 'Surabaya', occupation: '',
  interest: 'property', timeline: '', utm: ['direct', '', '', '', ''], referrer: '' });
const sheet = new Map();
const persist = async (row, values) => {
  const existing = sheet.get(row);
  if (existing) return assert.deepEqual(values, existing);
  sheet.set(row, values);
};

try {
  const schema = await readFile('server/schema.sql', 'utf8');
  await db.query(schema);
  await db.query(schema); // applying it again must be safe

  const tickets = await Promise.all(Array.from({ length: 40 }, () => registerLead(data('+6281200000001'), settings, db, persist)));
  assert.equal(new Set(tickets).size, 40);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM webinar_lead')).rows[0].n, 1);
  assert.equal(sheet.size, 1);
  console.log('PASS 40 concurrent submissions of one number: 1 database row, 1 sheet row');

  let fail = true;
  const flaky = async (row, values) => {
    await persist(row, values);
    if (fail) { fail = false; throw Error('reply lost after write'); }
  };
  await assert.rejects(registerLead(data('+6281200000002'), settings, db, flaky));
  await registerLead(data('+6281200000002'), settings, db, flaky);
  assert.equal(sheet.size, 2);
  console.log('PASS retry after a lost spreadsheet reply: still one row');

  await assert.rejects(registerLead(data('+6281200000003'), settings, db, async () => { throw Error('down'); }));
  const pending = (await db.query('SELECT * FROM webinar_lead WHERE pending_row IS NOT NULL')).rows;
  assert.equal(pending.length, 1);
  await confirmLead(pending[0], db, persist);
  assert.equal(sheet.size, 3);
  console.log('PASS interrupted registration reconciled');

  const token = tickets[0];
  assert.equal(await requestRedirect(token, db, async () => true), true);
  await db.query("UPDATE webinar_ticket SET expires_at = NOW() - interval '1 second'");
  assert.equal(await requestRedirect(token, db, async () => true), false);
  console.log('PASS ticket redirect and expiry');
  console.log('server', (await db.query('SHOW server_version')).rows[0].server_version);
} finally {
  await db.end();
}

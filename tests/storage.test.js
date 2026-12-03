import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { registerLead, requestRedirect, allowAttempt } from '../server/storage.js';

const schema = await readFile(new URL('../server/schema.sql', import.meta.url), 'utf8');
const settings = { webinarId: 'CU-WBN-001', consentVersion: '1.0', landingPage: 'https://landing.example/' };
const data = { full_name: 'Peserta Uji', whatsapp: '+12025550123', domicile: 'Surabaya', occupation: '',
  interest: 'business', timeline: '', utm: ['direct', '', '', '', ''], referrer: '' };
process.env.REGISTRATION_HASH_SECRET = 'test-only-key-for-embedded-database';

async function fixture(context) {
  const db = new PGlite();
  context.after(() => db.close());
  await db.exec(schema);
  return db;
}

test('concurrent registration reserves one Sheets row and retains the original data', async (context) => {
  const db = await fixture(context);
  const sheet = new Map();
  const persist = async (row, values) => sheet.set(row, values);
  const tickets = await Promise.all(Array.from({ length: 8 }, () => registerLead(data, settings, db, persist)));
  await registerLead({ ...data, full_name: 'Different name' }, settings, db, persist);
  assert.equal(sheet.size, 1);
  const lead = sheet.get(2);
  assert.equal(lead[3], data.full_name);
  assert.equal(lead[19], 'REGISTERED');
  assert.equal(new Set(tickets).size, tickets.length);
  assert.equal((await db.query('SELECT pending_row FROM webinar_lead')).rows[0].pending_row, null);

  await registerLead(data, { ...settings, webinarId: 'CU-WBN-002' }, db, persist);
  assert.equal(sheet.size, 2);
});

test('retry after an ambiguous Sheets write uses the same row and original timestamp', async (context) => {
  const db = await fixture(context);
  const sheet = new Map();
  const persist = async (row, values) => {
    if (sheet.has(row)) return assert.deepEqual(values, sheet.get(row));
    sheet.set(row, values);
    throw Error('Timed out after write');
  };
  await assert.rejects(registerLead(data, settings, db, persist), /Timed out/);
  assert.equal((await db.query('SELECT COUNT(*) AS n FROM webinar_ticket')).rows[0].n, 0);
  await registerLead(data, settings, db, persist);
  assert.equal(sheet.size, 1);
});

test('redirect records a stable first timestamp and refuses expired capabilities', async (context) => {
  const db = await fixture(context);
  const token = await registerLead(data, settings, db, async () => {});
  const clicks = [];
  const redirect = async (...args) => { clicks.push(args); return true; };
  assert.equal(await requestRedirect(token, db, redirect), true);
  assert.equal(await requestRedirect(token, db, redirect), true);
  assert.deepEqual(clicks[0], clicks[1]);
  await db.query("UPDATE webinar_ticket SET expires_at = NOW() - interval '1 second'");
  assert.equal(await requestRedirect(token, db, redirect), false);
});

test('durable limiter refuses the 21st attempt from the same source', async (context) => {
  const db = await fixture(context);
  for (let i = 0; i < 20; i++) assert.equal(await allowAttempt('192.0.2.10', db), true);
  assert.equal(await allowAttempt('192.0.2.10', db), false);
  assert.equal(await allowAttempt('192.0.2.11', db), true);
});

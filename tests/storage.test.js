import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { registerLead, requestRedirect, allowAttempt, reconcile, strictTls } from '../server/storage.js';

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

const count = async (db, where) => (await db.query('SELECT COUNT(*)::int AS n FROM webinar_lead WHERE ' + where)).rows[0].n;

test('concurrent registration appends one CRM row and retains the original data', async (context) => {
  const db = await fixture(context);
  const appended = [];
  const persist = async (values) => { await new Promise((resolve) => setTimeout(resolve, 50)); appended.push(values); };
  const tickets = await Promise.all(Array.from({ length: 8 }, () => registerLead(data, settings, db, persist)));
  await registerLead({ ...data, full_name: 'Different name' }, settings, db, persist);
  assert.equal(appended.length, 1);
  assert.equal(appended[0][3], data.full_name);
  assert.equal(appended[0][19], 'REGISTERED');
  assert.equal(new Set(tickets).size, tickets.length);
  assert.equal(await count(db, 'pending_row IS NOT NULL'), 0);

  await registerLead(data, { ...settings, webinarId: 'CU-WBN-002' }, db, persist);
  assert.equal(appended.length, 2);
});

test('a failed CRM write gives no ticket, keeps the lead and is recovered later', async (context) => {
  const db = await fixture(context);
  const appended = [];
  const down = async () => { throw Error('SHEETS_503'); };
  const up = async (values) => appended.push(values);
  await assert.rejects(registerLead(data, settings, db, down), /SHEETS_503/);
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM webinar_ticket')).rows[0].n, 0);
  assert.equal(await count(db, 'pending_row IS NOT NULL AND sync_claimed_at IS NULL'), 1);
  assert.deepEqual(await reconcile(db, { persist: down }), { synced: 0, failed: 1 });
  assert.deepEqual(await reconcile(db, { persist: up }), { synced: 1, failed: 0 });
  assert.deepEqual(await reconcile(db, { persist: up }), { synced: 0, failed: 0 });
  assert.equal(appended.length, 1);
});

test('a lease left by a dead request expires', async (context) => {
  const db = await fixture(context);
  await assert.rejects(registerLead(data, settings, db, async () => { throw Error('crash'); }));
  await db.query("UPDATE webinar_lead SET sync_claimed_at = NOW() - interval '31 seconds'");
  assert.deepEqual(await reconcile(db, { persist: async () => {} }), { synced: 1, failed: 0 });
});

test('redirect records a stable first timestamp and refuses expired capabilities', async (context) => {
  const db = await fixture(context);
  const token = await registerLead(data, settings, db, async () => {});
  const clicks = [];
  const redirect = async (...args) => { clicks.push(args); };
  assert.equal(await requestRedirect(token, db, redirect), true);
  assert.equal(await requestRedirect(token, db, redirect), true);
  assert.equal(clicks.length, 1);
  await db.query("UPDATE webinar_ticket SET expires_at = NOW() - interval '1 second'");
  assert.equal(await requestRedirect(token, db, redirect), false);
});

test('a CRM outage during redirect still sends the participant on, then recovers', async (context) => {
  const db = await fixture(context);
  const token = await registerLead(data, settings, db, async () => {});
  context.mock.method(console, 'warn', () => {});
  assert.equal(await requestRedirect(token, db, async () => { throw Error('SHEETS_503'); }), true);
  assert.equal(await count(db, 'redirect_at IS NOT NULL AND NOT redirect_synced'), 1);
  const clicks = [];
  assert.deepEqual(await reconcile(db, { persistRedirect: async (...args) => clicks.push(args) }),
    { synced: 1, failed: 0 });
  assert.equal(clicks.length, 1);
  assert.equal(await count(db, 'redirect_synced'), 1);
});

test('TLS mode is made explicit and never weaker', () => {
  for (const mode of ['prefer', 'require', 'verify-ca', 'verify-full']) {
    assert.equal(strictTls(`postgresql://u:p@host/db?sslmode=${mode}&channel_binding=require`),
      'postgresql://u:p@host/db?sslmode=verify-full&channel_binding=require');
  }
  assert.equal(strictTls('postgresql://u:p@localhost/db'), 'postgresql://u:p@localhost/db');
});
test('durable limiter refuses the 21st attempt from the same source', async (context) => {
  const db = await fixture(context);
  for (let i = 0; i < 20; i++) assert.equal(await allowAttempt('192.0.2.10', db), true);
  assert.equal(await allowAttempt('192.0.2.10', db), false);
  assert.equal(await allowAttempt('192.0.2.11', db), true);
});

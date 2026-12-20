// Synthetic end-to-end check of the built route + real API handlers.
// Loopback only: staging-server uses PGlite, in-memory Sheets and a fake group.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

async function freePort() {
  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return port;
}
const webPort = await freePort();
let apiPort = await freePort();
while (apiPort === webPort) apiPort = await freePort();
const web = 'http://127.0.0.1:' + webPort;
const api = 'http://127.0.0.1:' + apiPort;
const route = '/webinar/hijrah';
execFileSync(process.execPath, ['scripts/build-route.js'], { env: { ...process.env, API_ORIGIN: '' }, stdio: 'inherit' });
const child = spawn(process.execPath, ['scripts/staging-server.js', '--route'], {
  env: { ...process.env, WEB_PORT: String(webPort), API_PORT: String(apiPort) }, stdio: 'inherit',
});
const call = (path, extra = {}) => fetch(api + path, { redirect: 'manual', signal: AbortSignal.timeout(10000), ...extra });
const control = async path => (await (await call('/staging/' + path)).json()).rows;
const status = async () => (await (await call('/api/registration-status', { headers: { Origin: web } })).json()).enabled;
const body = { webinar_id: 'CU-WBN-001', consent_version: '1.0', full_name: 'Peserta Uji',
  domicile: 'Surabaya', whatsapp: '081200000041', primary_interest: 'property',
  webinar_consent: true, marketing_consent: false,
  attribution: { utm_source: 'instagram', utm_campaign: 'webinar_hijrah_20270103' } };
async function register(overrides = {}) {
  const response = await call('/api/register', { method: 'POST',
    headers: { Origin: web, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({ ...body, ...overrides }) });
  return { status: response.status, data: await response.json() };
}
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try { ready = (await call('/api/health')).ok; } catch {}
    if (ready) break;
    if (child.exitCode !== null) break;
    await wait(100);
  }
  assert.ok(ready, 'local staging did not start');
  const landing = await fetch(web + route);
  assert.equal(landing.status, 200);
  const html = await landing.text();
  assert.match(html, /Webinar Hijrah/);
  assert.doesNotMatch(html, /PROTOTYPE INTERNAL/);
  assert.equal((await fetch(web + route + '/js/app.js')).status, 200);
  const asset = /data-src-desktop="([^"]+)"/.exec(html)?.[1];
  assert.ok(asset);
  assert.equal((await fetch(web + asset, { headers: { Range: 'bytes=0-1023' } })).status, 206);
  console.log('PASS canonical build, local assets and cinematic video range');

  await control('enabled?value=false');
  assert.equal(await status(), false);
  assert.equal((await register()).status, 403);
  await control('enabled?value=true');
  assert.equal(await status(), true);
  assert.equal((await register({ webinar_consent: false })).status, 400);
  assert.equal((await register({ whatsapp: '1234' })).status, 400);
  const first = await register();
  assert.equal(first.status, 200);
  assert.equal(first.data.registration_status, 'REGISTERED');
  const second = await register({ whatsapp: '+6281200000041' });
  assert.equal(second.status, 200);
  let rows = await control('rows');
  assert.equal(rows.length, 1);
  assert.equal(rows[0][7], 'property');
  assert.equal(rows[0][12], 'instagram');
  assert.equal(rows[0][10], false);
  console.log('PASS registration state, validation, normalized dedupe, interest and attribution');

  await control('fail-sheets?times=1');
  const failed = await register({ whatsapp: '081200000042' });
  assert.equal(failed.status, 503);
  assert.equal(failed.data.redirect_url, undefined);
  assert.equal((await control('rows')).length, 1);
  const retry = await register({ whatsapp: '081200000042' });
  assert.equal(retry.status, 200);
  assert.equal((await control('rows')).length, 2);
  console.log('PASS temporary sheet failure, no false success, durable retry');

  const redirect = await call(first.data.redirect_url);
  assert.equal(redirect.status, 303);
  assert.equal(redirect.headers.get('location'), api + '/staging/group');
  rows = await control('rows');
  assert.equal(rows[0][20], 'REDIRECT_REQUESTED');
  assert.ok(rows[0][21]);
  await control('expire-tickets');
  assert.equal((await call(first.data.redirect_url)).status, 410);
  console.log('PASS fake-group handoff, redirect status and expired ticket');
} finally {
  child.kill();
  await once(child, 'exit').catch(() => {});
}

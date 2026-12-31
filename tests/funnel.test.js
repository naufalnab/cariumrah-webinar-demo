import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, validate, spreadsheetText, inviteUrl } from '../server/validation.js';
import { config, handler } from '../server/http.js';

const settings = { enabled: true, webinarId: 'CU-WBN-001', consentVersion: '1.0',
  origins: ['https://landing.example'], destination: 'https://chat.whatsapp.com/' + 'Z'.repeat(22) };
const participant = { webinar_id: settings.webinarId, consent_version: settings.consentVersion,
  full_name: 'Peserta Uji', domicile: 'Surabaya', whatsapp: '081234567890',
  primary_interest: 'business', webinar_consent: true, marketing_consent: false };

async function call(route, options = {}) {
  const { deps, headers, body = participant, ...request } = options;
  const output = { headers: {}, setHeader(key, value) { this.headers[key] = value; },
    end(data) { this.data = data && JSON.parse(data); } };
  await handler(route, { settings, allowAttempt: async () => true,
    registerLead: async () => 'x'.repeat(43), requestRedirect: async () => false, ...deps })({
    method: route === 'register' ? 'POST' : 'GET', url: '/api/' + route,
    headers: { origin: settings.origins[0], 'content-type': 'application/json',
      'idempotency-key': '11111111-1111-4111-8111-111111111111', ...headers }, body, ...request,
  }, output);
  return output;
}

for (const phone of ['081234567890', '6281234567890', '+6281234567890']) {
  test('normalizes ' + phone, () => assert.equal(normalizePhone(phone), '+6281234567890'));
}
test('international and invalid numbers', () => {
  assert.equal(normalizePhone('+1 202 555 0123'), '+12025550123');
  assert.equal(normalizePhone('1234'), null);
});
test('validation rejects absent name, unchecked consent, unknown enum and honeypot', () => {
  for (const fields of [{ full_name: '' }, { webinar_consent: false },
    { primary_interest: 'constructor' }, { website: 'spam' }]) {
    assert.equal(validate({ ...participant, ...fields }, settings), null);
  }
});
test('referrer excludes credentials, path and query', () => {
  const data = validate({ ...participant, attribution: {
    referrer: 'https://social.example/path?private=1', utm_source: 'instagram' } }, settings);
  assert.equal(data.referrer, 'https://social.example');
  assert.equal(data.utm[0], 'instagram');
});
test('formula-like values and hostile invitation URLs', () => {
  assert.equal(spreadsheetText('=1+1'), '\u2019=1+1');
  for (const url of ['https://chat.whatsapp.com.evil.test/' + 'a'.repeat(22),
    'https://evil.test', 'http://chat.whatsapp.com/' + 'a'.repeat(22)]) assert.equal(inviteUrl(url), null);
});
test('configuration defaults to closed', () => assert.equal(config({}).enabled, false));
test('registration returns a capability only after persistence mock resolves', async () => {
  const response = await call('register');
  assert.equal(response.statusCode, 200);
  assert.equal(response.data.redirect_url, '/api/whatsapp-redirect?t=' + 'x'.repeat(43));
  assert.doesNotMatch(JSON.stringify(response.data), /Peserta|081234|chat.whatsapp/);
});
test('storage failures never return a capability or Google error', async () => {
  const response = await call('register', { deps: { registerLead: async () => { throw Error('private upstream error'); } } });
  assert.equal(response.statusCode, 503);
  assert.doesNotMatch(JSON.stringify(response.data), /private|redirect_url/);
});
test('blocks invalid origin', async () => assert.equal((await call('register', {
  headers: { origin: 'https://bad.example' } })).statusCode, 403));
test('blocks registration while paused', async () => assert.equal((await call('register', {
  deps: { settings: { ...settings, enabled: false } } })).statusCode, 403));
test('rejects oversized and malformed JSON', async () => {
  for (const body of ['z'.repeat(4097), '{']) assert.equal((await call('register', { body })).statusCode, 400);
});
test('rate limiter returns 429', async () => assert.equal((await call('register', {
  deps: { allowAttempt: async () => false } })).statusCode, 429));
test('redirect rejects changed and expired tickets', async () => {
  for (const token of ['modified', 'x'.repeat(43)]) assert.equal((await call('whatsapp-redirect', {
    url: '/api/whatsapp-redirect?t=' + token })).statusCode, 410);
});
test('redirect records request and returns the configured location', async () => {
  let recorded = false;
  const response = await call('whatsapp-redirect', {
    url: '/api/whatsapp-redirect?t=' + 'x'.repeat(43),
    deps: { requestRedirect: async () => (recorded = true) },
  });
  assert.equal(recorded, true);
  assert.equal(response.statusCode, 303);
  assert.equal(response.headers.Location, settings.destination);
});

test('same-origin preview status works without an Origin header on browser GET', async () => {
  const previewSettings = {...settings, origins:['https://test-preview.vercel.app'], previewHost:'test-preview.vercel.app'};
  const headers = {origin:undefined,host:'test-preview.vercel.app','sec-fetch-site':'same-origin'};
  assert.equal((await call('registration-status',{headers,deps:{settings:previewSettings}})).statusCode,200);
  for (const patch of [{host:'other.vercel.app'}, {'sec-fetch-site':'cross-site'}, {origin:'https://untrusted.example'}]) {
    assert.equal((await call('registration-status',{headers:{...headers,...patch},deps:{settings:previewSettings}})).statusCode,403);
  }
  assert.equal((await call('register',{headers,deps:{settings:previewSettings}})).statusCode,403);
});

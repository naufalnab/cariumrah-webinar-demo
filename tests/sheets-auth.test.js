import test from 'node:test';
import assert from 'node:assert/strict';
import { IdentityPoolClient, JWT } from 'google-auth-library';
import { createSheetsAuth, sheetsAuthConfigured } from '../server/sheets-auth.js';
import { config } from '../server/http.js';

const wif = {
  GOOGLE_AUTH_MODE: 'wif',
  GOOGLE_SERVICE_ACCOUNT_EMAIL: 'test@example.iam.gserviceaccount.com',
  GOOGLE_WIF_AUDIENCE: '//iam.googleapis.com/projects/123/locations/global/workloadIdentityPools/test-pool/providers/test-provider',
  VERCEL_ENV: 'preview',
};
const legacy = {
  GOOGLE_SERVICE_ACCOUNT_EMAIL: 'test@example.iam.gserviceaccount.com',
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'test-only-placeholder',
};
const other = {
  REGISTRATION_ENABLED: 'true',
  ALLOWED_ORIGINS: 'https://landing.example',
  PUBLIC_LANDING_PAGE_URL: 'https://landing.example/webinar/hijrah',
  DATABASE_URL: 'test-placeholder',
  GOOGLE_SHEETS_SPREADSHEET_ID: 'test-sheet',
  REGISTRATION_HASH_SECRET: 'x'.repeat(32),
  WHATSAPP_WEBINAR_GROUP_URL: 'https://chat.whatsapp.com/' + 'Z'.repeat(22),
};

test('legacy JWT configuration remains supported', () => {
  assert.equal(sheetsAuthConfigured(legacy), true);
  assert.ok(createSheetsAuth(legacy) instanceof JWT);
  assert.equal(config({ ...other, ...legacy }).enabled, true);
});
test('keyless preview config needs no permanent private key', () => {
  assert.equal(sheetsAuthConfigured(wif), true);
  assert.equal(config({ ...other, ...wif }).enabled, true);
});
test('Preview WIF rejects production, development, and missing environment even with a legacy key', () => {
  for (const environment of ['production', 'development', undefined]) {
    const env = { ...legacy, ...wif, VERCEL_ENV: environment };
    assert.equal(sheetsAuthConfigured(env), false);
    assert.equal(config({ ...other, ...env }).enabled, false);
    assert.throws(() => createSheetsAuth(env), /SHEETS_AUTH_UNAVAILABLE/);
  }
});
test('missing or malformed WIF audience fails closed without JWT fallback', () => {
  for (const audience of [undefined, 'https://wrong.example', '//iam.googleapis.com/projects/not-a-number/locations/global/workloadIdentityPools/p/providers/q']) {
    const env = { ...legacy, ...wif, GOOGLE_WIF_AUDIENCE: audience };
    assert.equal(sheetsAuthConfigured(env), false);
    assert.equal(config({ ...other, ...env }).enabled, false);
    assert.throws(() => createSheetsAuth(env), /SHEETS_AUTH_UNAVAILABLE/);
  }
});
test('unknown auth mode or missing service account stays closed', () => {
  for (const env of [{...legacy, GOOGLE_AUTH_MODE:'typo'}, {...wif, GOOGLE_SERVICE_ACCOUNT_EMAIL:undefined}]) {
    assert.equal(sheetsAuthConfigured(env), false);
    assert.equal(config({ ...other, ...env }).enabled, false);
  }
});
test('keyless client uses the runtime supplier and Sheets scope', async () => {
  let supplied = 0;
  const client = createSheetsAuth(wif, async () => {
    supplied += 1;
    return 'synthetic-token-only';
  });
  assert.ok(client instanceof IdentityPoolClient);
  assert.equal(supplied, 0);
  assert.equal(await client.retrieveSubjectToken(), 'synthetic-token-only');
  assert.equal(supplied, 1);
  assert.deepEqual(client.scopes, ['https://www.googleapis.com/auth/spreadsheets']);
});
test('auth readiness never bypasses registration flag or missing database', () => {
  assert.equal(config({...other, ...wif, REGISTRATION_ENABLED:'false'}).enabled, false);
  assert.equal(config({...other, ...wif, DATABASE_URL:undefined}).enabled, false);
});

test('opt-in preview origin uses only the exact Vercel deployment', () => {
  const env = {...other, ...wif, WEBINAR_PREVIEW_SAME_ORIGIN:'true', VERCEL_URL:'test-preview.vercel.app'};
  const settings = config(env);
  assert.deepEqual(settings.origins, ['https://test-preview.vercel.app']);
  assert.equal(settings.landingPage, 'https://test-preview.vercel.app/');
  assert.equal(settings.enabled, true);
  for (const patch of [{VERCEL_ENV:'production'}, {VERCEL_URL:'unexpected.example'}, {WEBINAR_PREVIEW_SAME_ORIGIN:'false'}]) {
    assert.equal(config({...env,...patch}).previewHost,null);
    assert.deepEqual(config({...env,...patch}).origins, ['https://landing.example']);
  }
});

test('production WIF requires the exact production identity and does not open registration', () => {
  const prod = { VERCEL_ENV: 'production', GOOGLE_AUTH_MODE: 'wif',
    GOOGLE_SERVICE_ACCOUNT_EMAIL: 'webinar-production@cari-umrah-webinar.iam.gserviceaccount.com',
    GOOGLE_WIF_AUDIENCE: '//iam.googleapis.com/projects/345770133263/locations/global/workloadIdentityPools/vercel-webinar-production/providers/vercel-production' };
  assert.ok(createSheetsAuth(prod) instanceof IdentityPoolClient);
  assert.equal(config({...other, ...prod}).enabled, true);
  assert.equal(config({...other, ...prod, REGISTRATION_ENABLED:'false'}).enabled, false);
  for (const patch of [{VERCEL_ENV:'preview'}, {GOOGLE_SERVICE_ACCOUNT_EMAIL:wif.GOOGLE_SERVICE_ACCOUNT_EMAIL},
    {GOOGLE_WIF_AUDIENCE:wif.GOOGLE_WIF_AUDIENCE}]) {
    assert.throws(() => createSheetsAuth({...prod, ...patch}), /SHEETS_AUTH_UNAVAILABLE/);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { JWT } from 'google-auth-library';
import { writeLead, writeRedirect } from '../server/sheets.js';

process.env.GOOGLE_SHEETS_SPREADSHEET_ID = 'test-sheet';
JWT.prototype.getAccessToken = async () => ({ token: 'test-token' });

function sheet(context, existing, reply = { updatedRows: 1 }) {
  const calls = [];
  context.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    calls.push({ url: decodeURIComponent(url), method: options.method ?? 'GET', body: options.body });
    return { ok: true, json: async () => (options.method === 'PUT' ? reply : { values: existing && [existing] }) };
  });
  return calls;
}
const row = ['id-1', '2026-12-13 10:00:00', 'CU-WBN-001', 'Peserta Uji'];

test('writes an empty row as RAW so cell text is never evaluated', async (context) => {
  const calls = sheet(context);
  await writeLead(5, row);
  assert.equal(calls[1].method, 'PUT');
  assert.match(calls[1].url, /02_LEADS!A5:T5\?valueInputOption=RAW/);
});
test('an identical existing row is a successful retry without a second write', async (context) => {
  const calls = sheet(context, row);
  await writeLead(5, row);
  assert.equal(calls.length, 1);
});
test('never overwrites a different row, and rejects an unconfirmed write', async (context) => {
  sheet(context, ['someone-else']);
  await assert.rejects(writeLead(5, row), /SHEET_ROW_CONFLICT/);
});
test('rejects an unconfirmed write', async (context) => {
  sheet(context, undefined, {});
  await assert.rejects(writeLead(5, row), /SHEET_WRITE_UNCONFIRMED/);
});
test('redirect status is written only for the matching registered lead', async (context) => {
  const registered = Array.from({ length: 20 }, (_, i) => (i === 0 ? 'id-1' : i === 19 ? 'REGISTERED' : ''));
  const calls = sheet(context, registered);
  assert.equal(await writeRedirect(5, 'another-id', 'now'), false);
  assert.equal(await writeRedirect(5, 'id-1', 'now'), true);
  assert.match(calls.at(-1).url, /02_LEADS!U5:V5/);
});

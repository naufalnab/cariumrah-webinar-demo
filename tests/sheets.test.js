import { redirectFormulas } from '../scripts/crm-data.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { JWT } from 'google-auth-library';
import { appendOnce, writeLead, writeRedirect } from '../server/sheets.js';

process.env.GOOGLE_SHEETS_SPREADSHEET_ID = 'test-sheet';
JWT.prototype.getAccessToken = async () => ({ token: 'test-token' });

// A fake spreadsheet that behaves like the two endpoints used: column read and append.
// `faults` is consumed one request at a time.
function spreadsheet(context, faults = [], column = 'A') {
  const tabs = { '02_LEADS': [], '07_REDIRECT_LOG': [] };
  const calls = [];
  context.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const path = decodeURIComponent(url);
    const method = options.method ?? 'GET';
    calls.push({ path, method });
    const fault = faults.shift();
    const tab = /values\/([^!]+)!/.exec(path)[1];
    if (fault === 'timeout') throw new DOMException('timed out', 'TimeoutError');
    if (typeof fault === 'number') return { ok: false, status: fault };
    if (method === 'GET') return { ok: true, json: async () => ({ values: tabs[tab].map((row) => [row[0]]) }) };
    tabs[tab].push(...JSON.parse(options.body).values);
    if (fault === 'lost-reply') throw new TypeError('connection reset');
    return { ok: true, json: async () => (fault === 'unconfirmed' ? {} : { updates: { updatedRows: 1, updatedRange: `'${tab}'!${column}2:T2` } }) };
  });
  return { tabs, calls };
}
const row = ['id-1', '2026-12-13 10:00:00', 'CU-WBN-001', 'Peserta Uji'];

test('appends a lead as RAW without inserting rows or naming a row number', async (context) => {
  const { calls } = spreadsheet(context);
  await writeLead(row);
  const write = calls.at(-1);
  assert.equal(write.method, 'POST');
  assert.match(write.path, /02_LEADS!A1:append\?valueInputOption=RAW&insertDataOption=OVERWRITE$/);
  assert.ok(calls.every((call) => call.method !== 'PUT'));
});

test('a lead already in the sheet is not appended again, wherever it was moved', async (context) => {
  const { tabs } = spreadsheet(context);
  tabs['02_LEADS'].push(['another'], [''], row, ['third']);
  await writeLead(row);
  assert.equal(tabs['02_LEADS'].filter((cells) => cells[0] === 'id-1').length, 1);
});

for (const fault of [429, 500, 503, 'timeout']) {
  test(`retries after ${fault} and writes once`, async (context) => {
    const { tabs } = spreadsheet(context, [fault]);
    await appendOnce('02_LEADS', row, { delay: 1 });
    assert.equal(tabs['02_LEADS'].length, 1);
  });
}

for (const reply of ['lost-reply', 'unconfirmed']) {
  test(`a write that landed but was ${reply} is not duplicated`, async (context) => {
    const { tabs } = spreadsheet(context, [undefined, reply]);
    await appendOnce('02_LEADS', row, { delay: 1 });
    assert.equal(tabs['02_LEADS'].length, 1);
  });
}

test('a row that lands outside column A is never reported as written', async (context) => {
  spreadsheet(context, [], 'S');
  await assert.rejects(appendOnce('02_LEADS', row, { attempts: 1 }), /SHEET_WRITE_UNCONFIRMED/);
});

test('a permission error fails at once', async (context) => {
  const { calls } = spreadsheet(context, [403]);
  await assert.rejects(writeLead(row), /SHEETS_403/);
  assert.equal(calls.length, 1);
});

test('a long outage is reported, never treated as success', async (context) => {
  const { tabs } = spreadsheet(context, [503, 503]);
  await assert.rejects(appendOnce('02_LEADS', row, { delay: 1 }), /SHEETS_503/);
  assert.equal(tabs['02_LEADS'].length, 0);
});

test('redirect events go to the append-only log, keyed by lead_id', async (context) => {
  const { tabs, calls } = spreadsheet(context);
  await writeRedirect('id-1', '2026-12-31 15:00:00');
  await writeRedirect('id-1', '2026-12-31 15:00:00');
  assert.deepEqual(tabs['07_REDIRECT_LOG'], [['id-1', '2026-12-31 15:00:00']]);
  assert.ok(calls.every((call) => !call.path.includes('02_LEADS')));
});

test('redirect formulas use whole columns so inserted rows cannot shift them', () => {
  for (const formula of redirectFormulas) {
    assert.match(formula, /^=ARRAYFORMULA\(IF\(ROW\(A:A\)=1,/);
    assert.doesNotMatch(formula, /[A-Z]2:[A-Z]/);
  }
});

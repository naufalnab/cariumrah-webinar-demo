import { createSheetsAuth } from './sheets-auth.js';

let auth;
export async function sheetsRequest(path = '', options = {}) {
  auth ??= createSheetsAuth();
  const { token } = await auth.getAccessToken();
  if (!token) throw new Error('SHEETS_AUTH_UNAVAILABLE');
  const response = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' +
    encodeURIComponent(process.env.GOOGLE_SHEETS_SPREADSHEET_ID) + path, {
    ...options,
    signal: AbortSignal.timeout(8000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error('SHEETS_' + response.status);
  return response.json();
}

function rangePath(row, columns) {
  const [first, last] = columns;
  return '/values/' + encodeURIComponent(`02_LEADS!${first}${row}:${last}${row}`);
}

export async function writeLead(row, values) {
  const path = rangePath(row, ['A', 'T']);
  const existing = (await sheetsRequest(path + '?valueRenderOption=UNFORMATTED_VALUE')).values?.[0];
  if (existing?.length) {
    if (values.every((value, index) => value === (existing[index] ?? ''))) return;
    throw new Error('SHEET_ROW_CONFLICT');
  }
  const result = await sheetsRequest(path + '?valueInputOption=RAW', {
    method: 'PUT', body: JSON.stringify({ values: [values] }),
  });
  if (result.updatedRows !== 1) throw new Error('SHEET_WRITE_UNCONFIRMED');
}

export async function writeRedirect(row, id, timestamp) {
  const values = (await sheetsRequest(rangePath(row, ['A', 'T']))).values?.[0];
  if (values?.[0] !== id || values[19] !== 'REGISTERED') return false;
  const result = await sheetsRequest(rangePath(row, ['U', 'V']) + '?valueInputOption=RAW', {
    method: 'PUT', body: JSON.stringify({ values: [['REDIRECT_REQUESTED', timestamp]] }),
  });
  if (result.updatedRows !== 1) throw new Error('SHEET_WRITE_UNCONFIRMED');
  return true;
}

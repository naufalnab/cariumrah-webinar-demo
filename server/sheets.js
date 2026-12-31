import { createSheetsAuth } from './sheets-auth.js';

// The API never writes to a row position. Leads and redirect events are appended, and every
// lookup is by the immutable lead_id, so sorting, inserting or deleting rows in the CRM
// cannot make one participant's write land on another's row. Columns U:V of 02_LEADS are
// spreadsheet formulas over the redirect log (see scripts/crm-data.js).
export const leadTab = '02_LEADS';
export const redirectTab = '07_REDIRECT_LOG';

let auth;
export async function sheetsRequest(path = '', options = {}) {
  auth ??= createSheetsAuth();
  const { token } = await auth.getAccessToken();
  if (!token) throw new Error('SHEETS_AUTH_UNAVAILABLE');
  const response = await fetch('https://sheets.googleapis.com/v4/spreadsheets/' +
    encodeURIComponent(process.env.GOOGLE_SHEETS_SPREADSHEET_ID) + path, {
    ...options,
    signal: AbortSignal.timeout(5000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error('SHEETS_' + response.status);
  return response.json();
}

const rangePath = (range) => '/values/' + encodeURIComponent(range);

async function contains(tab, id) {
  const { values = [] } = await sheetsRequest(rangePath(`${tab}!A2:A`));
  return values.some((cells) => cells[0] === id);
}

// The table is searched from the header cell A1. Searching whole columns let a blank row in
// the data make Sheets pick a later block and start the new row in column S.
// OVERWRITE fills the empty cells after the table. INSERT_ROWS would shift the open-ended
// ranges that the dashboard formulas use.
async function append(tab, values) {
  const result = await sheetsRequest(rangePath(`${tab}!A1`) +
    ':append?valueInputOption=RAW&insertDataOption=OVERWRITE', {
    method: 'POST', body: JSON.stringify({ values: [values] }),
  });
  const { updatedRows, updatedRange } = result.updates ?? {};
  if (updatedRows !== 1 || !/!A\d+(:|$)/.test(updatedRange)) throw new Error('SHEET_WRITE_UNCONFIRMED');
}

// Each attempt looks the lead up again first: a write that timed out may have landed.
export async function appendOnce(tab, values, { attempts = 2, delay = 300 } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      if (!await contains(tab, values[0])) await append(tab, values);
      return;
    } catch (error) {
      // Only rate limits, server errors and lost connections are worth another try.
      const permanent = /^SHEETS_(?!429|5)\d/.test(error.message);
      if (permanent || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, delay * attempt));
    }
  }
}

export const writeLead = (values) => appendOnce(leadTab, values);

export const writeRedirect = (id, timestamp) => appendOnce(redirectTab, [id, timestamp]);

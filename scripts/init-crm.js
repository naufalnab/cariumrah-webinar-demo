import { sheetsRequest } from '../server/sheets.js';
import { title, tabNames, workbook, statuses, chartGroups } from './crm-data.js';

const rgb = (red, green, blue) => ({ red: red / 255, green: green / 255, blue: blue / 255 });
const dark = rgb(7, 61, 54);
const cream = rgb(250, 249, 246);
const gold = rgb(210, 173, 106);
const range = (sheetId, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex) =>
  ({ sheetId, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex });
const rowLimit = 10000;
export function crmRequests(existing = []) {
  const usedIds = new Set(existing.map((sheet) => sheet.sheetId));
  const ids = tabNames.map((title) => {
  const current = existing.find((sheet) => sheet.title === title);
  if (current) return current.sheetId;
  let id = 1;
  while (usedIds.has(id)) id++;
  usedIds.add(id);
  return id;
  });
  const requests = [{ updateSpreadsheetProperties: { properties: { title, timeZone: 'Asia/Jakarta', locale: 'en_US' },
    fields: 'title,timeZone,locale' } }];
  for (const [index, tab] of tabNames.entries()) {
    const sheetId = ids[index];
    const columnCount = index === 1 ? 23 : Math.max(12, workbook[index][0].length);
    const properties = { sheetId, title: tab, tabColorStyle: { rgbColor: dark },
      gridProperties: { rowCount: index === 6 ? rowLimit * 2 : index === 2 || index === 3 ? rowLimit : 1000, columnCount, frozenRowCount: 1 } };
    requests.push(existing.some((sheet) => sheet.sheetId === sheetId)
      ? { updateSheetProperties: { properties, fields: 'tabColorStyle,gridProperties' } }
      : { addSheet: { properties } });
    requests.push({ updateCells: { start: { sheetId, rowIndex: 0, columnIndex: 0 },
      rows: workbook[index].map((row) => ({ values: Array.from(row, (value) => {
        if (value === undefined) return {};
        return { userEnteredValue: value.startsWith('=') ? { formulaValue: value } : { stringValue: value } };
      }) })), fields: 'userEnteredValue' } });
    requests.push({ repeatCell: { range: range(sheetId, 0, 1, 0, columnCount), fields: 'userEnteredFormat',
      cell: { userEnteredFormat: { backgroundColor: dark, textFormat: { bold: true, foregroundColor: cream } } } } });
    requests.push({ updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: 0,
      endIndex: columnCount }, properties: { pixelSize: index === 0 ? 760 : index === 1 ? 180 : 160 }, fields: 'pixelSize' } });
  }

  const lead = ids[2];
  requests.push({ setBasicFilter: { filter: { range: range(lead, 0, rowLimit, 0, 30) } } });
  requests.push({ repeatCell: { range: range(lead, 1, rowLimit, 4, 5), fields: 'userEnteredFormat.numberFormat',
    cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } } } });
  requests.push({ addProtectedRange: { protectedRange: { range: range(lead, 0, rowLimit, 0, 19),
    description: 'Dikelola oleh API. Pertahankan posisi baris.', warningOnly: true } } });
  for (const [index, values] of Object.entries(statuses)) {
    const column = Number(index);
    if (column === 20) continue; // computed from the redirect log
    requests.push({ setDataValidation: { range: range(lead, 1, rowLimit, column, column + 1),
      rule: { condition: { type: 'ONE_OF_LIST', values: values.map((value) => ({ userEnteredValue: value })) },
        strict: true, showCustomUi: true } } });
  }
  requests.push({ addConditionalFormatRule: { index: 0, rule: {
    ranges: [range(lead, 1, rowLimit, 24, 25)],
    booleanRule: { condition: { type: 'TEXT_EQ', values: [{ userEnteredValue: 'FOLLOW_UP_REQUIRED' }] },
      format: { backgroundColor: gold } },
  } } });
  for (const [index, group] of chartGroups.entries()) {
    const sheetId = ids[1];
    const column = 3 + index * 3;
    const source = (start) => ({ sourceRange: { sources: [range(sheetId, 0, group.length, start, start + 1)] } });
    requests.push({ addChart: { chart: {
      spec: { title: group.title, basicChart: { chartType: index === 0 ? 'LINE' : 'BAR',
        headerCount: 1, legendPosition: 'NO_LEGEND', domains: [{ domain: source(column) }],
        series: [{ series: source(column + 1), targetAxis: 'LEFT_AXIS', colorStyle: { rgbColor: dark } }] } },
      position: { overlayPosition: { anchorCell: { sheetId, rowIndex: 17 + 19 * Math.floor(index / 2),
        columnIndex: index % 2 === 0 ? 0 : 4 }, widthPixels: 620, heightPixels: 350 } },
    } } });
  }
  return requests;
}
if (process.argv.includes('--apply')) {
  const metadata = await sheetsRequest('?fields=sheets(properties)');
  const existing = metadata.sheets.map(({ properties }) => properties);
  if (existing.some((sheet) => tabNames.includes(sheet.title))) {
    throw Error('Use a fresh spreadsheet. A CRM tab already exists.');
  }
  await sheetsRequest(':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: crmRequests(existing) }) });
  console.log('CRM initialized with seven tabs');
}

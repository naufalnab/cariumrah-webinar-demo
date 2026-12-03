import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { tabNames, workbook } from './crm-data.js';

const resolve = createRequire(pathToFileURL(process.env.CRM_TOOL_MODULE_ROOT + '/builder.cjs'));
const { Workbook, SpreadsheetFile } = await import(pathToFileURL(resolve.resolve('@oai/artifact-tool')).href);
const file = Workbook.create();
const sheets = tabNames.map((name) => file.worksheets.add(name));
for (const [index, sheet] of sheets.entries()) {
  const rows = workbook[index];
  const width = Math.max(...rows.map((row) => row.length));
  sheet.getRangeByIndexes(0, 0, rows.length, width).values = rows.map((row) =>
    Array.from({ length: width }, (_, column) => row[column]?.startsWith('=') ? null : row[column] ?? null));
  if (index === 1) {
    for (let row = 1; row <= 10; row++) sheet.getCell(row, 1).formulas = [[rows[row][1]]];
  }
  const header = sheet.getRangeByIndexes(0, 0, 1, width);
  header.format = { fill: '#073D36', font: { name: 'Arial', color: '#FAF9F6', bold: true } };
  header.format.columnWidthPx = index === 0 ? 760 : 175;
  sheet.freezePanes.freezeRows(1);
}
const output = 'artifacts/cu-mk-004';
await mkdir(output, { recursive: true });
const xlsx = await SpreadsheetFile.exportXlsx(file);
await xlsx.save(output + '/crm-seed.xlsx');

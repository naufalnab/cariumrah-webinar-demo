import { confirmLead, database } from '../server/storage.js';

const db = database();
try {
  const { rows } = await db.query('SELECT * FROM webinar_lead WHERE pending_row IS NOT NULL ORDER BY row_number');
  for (const lead of rows) {
    try {
      await confirmLead(lead);
      console.log('Confirmed row %d', lead.row_number);
    } catch {
      console.error('Row %d still requires reconciliation', lead.row_number);
      process.exitCode = 1;
    }
  }
  await db.query('DELETE FROM webinar_ticket WHERE expires_at < NOW()');
  await db.query('DELETE FROM webinar_rate WHERE bucket < $1', [Math.floor(Date.now() / 600000) - 2]);
} finally {
  await db.end();
}

import { database, reconcile } from '../server/storage.js';

const db = database();
try {
  const { synced, failed } = await reconcile(db);
  console.log('CRM writes recovered: %d, still pending: %d', synced, failed);
  if (failed) process.exitCode = 1;
  await db.query('DELETE FROM webinar_ticket WHERE expires_at < NOW()');
  await db.query('DELETE FROM webinar_rate WHERE bucket < $1', [Math.floor(Date.now() / 600000) - 2]);
} finally {
  await db.end();
}

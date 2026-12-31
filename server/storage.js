import pg from 'pg';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { spreadsheetText } from './validation.js';
import { writeLead, writeRedirect } from './sheets.js';

// pg treats prefer/require/verify-ca as verify-full today and warns that pg 9 will weaken
// them. Ask for verify-full explicitly so certificate and hostname checks stay in place.
export function strictTls(connectionString) {
  return connectionString?.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/, '$1verify-full');
}

let pool;
export function database() {
  return pool ??= new pg.Pool({ connectionString: strictTls(process.env.DATABASE_URL), max: 3,
    connectionTimeoutMillis: 4000, query_timeout: 5000 });
}

const hash = (value) => createHash('sha256').update(value).digest('hex');
const keyed = (value) => createHmac('sha256', process.env.REGISTRATION_HASH_SECRET).update(value).digest('hex');
const wib = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function allowAttempt(ip, db = database()) {
  const bucket = Math.floor(Date.now() / 600000);
  const { rows: [rate] } = await db.query(
    `INSERT INTO webinar_rate VALUES ($1, $2, 1)
     ON CONFLICT (bucket, client_key) DO UPDATE SET hits = webinar_rate.hits + 1 RETURNING hits`,
    [bucket, keyed('ip:' + ip)]);
  return rate.hits <= 20;
}

// Writes a pending lead to the CRM exactly once. The lease makes concurrent requests for the
// same lead wait instead of both appending; it expires if the holder dies.
export async function confirmLead(lead, db = database(), persist = writeLead, { waits = 40, delay = 300 } = {}) {
  for (let attempt = 0; attempt < waits; attempt++) {
    const { rows: [claimed] } = await db.query(
      `UPDATE webinar_lead SET sync_claimed_at = NOW()
       WHERE lead_id = $1 AND pending_row IS NOT NULL
         AND (sync_claimed_at IS NULL OR sync_claimed_at < NOW() - interval '30 seconds')
       RETURNING pending_row`, [lead.lead_id]);
    if (claimed) {
      try {
        await persist(claimed.pending_row);
      } catch (error) {
        await db.query('UPDATE webinar_lead SET sync_claimed_at = NULL WHERE lead_id = $1', [lead.lead_id]);
        throw error;
      }
      await db.query('UPDATE webinar_lead SET pending_row = NULL, sync_claimed_at = NULL WHERE lead_id = $1',
        [lead.lead_id]);
      return;
    }
    const { rows: [current] } = await db.query('SELECT pending_row FROM webinar_lead WHERE lead_id = $1',
      [lead.lead_id]);
    if (!current?.pending_row) return;
    await sleep(delay);
  }
  throw new Error('SYNC_BUSY');
}

async function confirmRedirect(lead, db, persist) {
  await persist(lead.lead_id, lead.redirect_at);
  await db.query('UPDATE webinar_lead SET redirect_synced = TRUE WHERE lead_id = $1', [lead.lead_id]);
}

// Retries CRM writes that failed earlier. Runs after successful requests and from
// scripts/reconcile.js, so a short Sheets outage heals without an operator.
export async function reconcile(db = database(),
  { limit = 100, persist = writeLead, persistRedirect = writeRedirect } = {}) {
  const result = { synced: 0, failed: 0 };
  const attempt = async (work) => {
    try { await work(); result.synced++; } catch { result.failed++; }
  };
  const leads = await db.query(
    `SELECT lead_id FROM webinar_lead WHERE pending_row IS NOT NULL
       AND (sync_claimed_at IS NULL OR sync_claimed_at < NOW() - interval '30 seconds')
     ORDER BY row_number LIMIT $1`, [limit]);
  for (const lead of leads.rows) await attempt(() => confirmLead(lead, db, persist, { waits: 1 }));
  const redirects = await db.query(
    `SELECT lead_id, redirect_at FROM webinar_lead
     WHERE redirect_at IS NOT NULL AND NOT redirect_synced AND pending_row IS NULL
     ORDER BY row_number LIMIT $1`, [limit]);
  for (const lead of redirects.rows) await attempt(() => confirmRedirect(lead, db, persistRedirect));
  return result;
}

export async function registerLead(data, config, db = database(), persist = writeLead) {
  const identity = keyed(JSON.stringify([config.webinarId, data.whatsapp]));
  const id = randomUUID();
  const row = [id, wib(), config.webinarId, spreadsheetText(data.full_name), data.whatsapp,
    spreadsheetText(data.domicile), spreadsheetText(data.occupation), data.interest, data.timeline,
    true, false, config.consentVersion, ...data.utm.map(spreadsheetText), data.referrer,
    config.landingPage, 'REGISTERED'];
  const lookup = () => db.query('SELECT * FROM webinar_lead WHERE identity_key = $1', [identity]);
  let lead = (await lookup()).rows[0];
  if (!lead) {
    const created = await db.query(
    `INSERT INTO webinar_lead (lead_id, identity_key, pending_row)
     VALUES ($1, $2, $3) ON CONFLICT (identity_key) DO NOTHING RETURNING *`,
      [id, identity, JSON.stringify(row)]);
    lead = created.rows[0] ?? (await lookup()).rows[0];
  }
  if (lead.pending_row) await confirmLead(lead, db, persist);

  const token = randomBytes(32).toString('base64url');
  await db.query(`INSERT INTO webinar_ticket VALUES ($1, $2, NOW() + interval '20 minutes')`,
    [hash(token), lead.lead_id]);
  return token;
}

// A valid ticket always reaches the group: if the CRM log cannot be written now, the event
// stays in the database with redirect_synced = false until reconcile() writes it.
export async function requestRedirect(token, db = database(), persist = writeRedirect) {
  const { rows: [lead] } = await db.query(
    `UPDATE webinar_lead AS lead SET redirect_at = COALESCE(lead.redirect_at, $2)
     FROM webinar_ticket AS ticket
     WHERE ticket.token_hash = $1 AND ticket.expires_at > NOW()
       AND lead.lead_id = ticket.lead_id AND lead.pending_row IS NULL
     RETURNING lead.*`, [hash(token), wib()]);
  if (!lead) return false;
  if (!lead.redirect_synced) {
    try { await confirmRedirect(lead, db, persist); } catch { console.warn('CRM_REDIRECT_PENDING'); }
  }
  return true;
}

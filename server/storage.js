import pg from 'pg';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { spreadsheetText } from './validation.js';
import { writeLead, writeRedirect } from './sheets.js';

let pool;
export function database() {
  return pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3,
    connectionTimeoutMillis: 4000, query_timeout: 5000 });
}

const hash = (value) => createHash('sha256').update(value).digest('hex');
const keyed = (value) => createHmac('sha256', process.env.REGISTRATION_HASH_SECRET).update(value).digest('hex');
const wib = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');

export async function allowAttempt(ip, db = database()) {
  const bucket = Math.floor(Date.now() / 600000);
  const { rows: [rate] } = await db.query(
    `INSERT INTO webinar_rate VALUES ($1, $2, 1)
     ON CONFLICT (bucket, client_key) DO UPDATE SET hits = webinar_rate.hits + 1 RETURNING hits`,
    [bucket, keyed('ip:' + ip)]);
  return rate.hits <= 20;
}

export async function confirmLead(lead, db = database(), persist = writeLead) {
  if (!lead.pending_row) return;
  await persist(lead.row_number, lead.pending_row);
  await db.query('UPDATE webinar_lead SET pending_row = NULL WHERE lead_id = $1', [lead.lead_id]);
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
  await confirmLead(lead, db, persist);

  const token = randomBytes(32).toString('base64url');
  await db.query(`INSERT INTO webinar_ticket VALUES ($1, $2, NOW() + interval '20 minutes')`,
    [hash(token), lead.lead_id]);
  return token;
}

export async function requestRedirect(token, db = database(), persist = writeRedirect) {
  const { rows: [lead] } = await db.query(
    `UPDATE webinar_lead AS lead SET redirect_at = COALESCE(lead.redirect_at, $2)
     FROM webinar_ticket AS ticket
     WHERE ticket.token_hash = $1 AND ticket.expires_at > NOW()
       AND lead.lead_id = ticket.lead_id AND lead.pending_row IS NULL
     RETURNING lead.*`, [hash(token), wib()]);
  return lead ? persist(lead.row_number, lead.lead_id, lead.redirect_at) : false;
}

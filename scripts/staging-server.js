// Local staging: the real API handlers and SQL schema, with an embedded database,
// an in-memory spreadsheet and a test destination instead of WhatsApp.
// Binds to 127.0.0.1 only. Never give it production credentials.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { handler } from '../server/http.js';
import { allowAttempt, reconcile, registerLead, requestRedirect } from '../server/storage.js';

process.env.REGISTRATION_HASH_SECRET = randomBytes(32).toString('hex');
const root = resolve(process.argv.includes('--route') ? 'dist-route' : '.');
const webPort = Number(process.env.WEB_PORT ?? 4173);
const apiPort = Number(process.env.API_PORT ?? 4174);
const web = `http://127.0.0.1:${webPort}`;
const api = `http://127.0.0.1:${apiPort}`;

const db = new PGlite();
await db.exec(await readFile('server/schema.sql', 'utf8'));
const sheet = new Map();
const clicks = new Map();
let failures = 0;
let enabled = true;
const failing = () => { if (failures > 0) { failures--; throw Error('SHEETS_503'); } };
const persist = async (values) => { failing(); sheet.set(values[0], values); };
const redirect = async (id, at) => { failing(); if (!clicks.has(id)) clicks.set(id, at); };
const view = () => [...sheet.values()].map((values) => Object.assign([...values], clicks.has(values[0])
  ? { 20: 'REDIRECT_REQUESTED', 21: clicks.get(values[0]) } : {}));
const dependencies = {
  get settings() {
    return { enabled, origins: [web], landingPage: web + '/', destination: api + '/staging/group',
      webinarId: 'CU-WBN-001', consentVersion: '1.0' };
  },
  allowAttempt: (ip) => allowAttempt(ip, db),
  registerLead: (data, settings) => registerLead(data, settings, db, persist),
  requestRedirect: (token) => requestRedirect(token, db, redirect),
  recover: () => reconcile(db, { limit: 1, persist, persistRedirect: redirect }),
};

const send = (response, status, type, body) => {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  response.end(body);
};

// Test controls. They exist only in this local server.
async function control(url, response) {
  if (url.pathname === '/staging/group') {
    return send(response, 200, 'text/html; charset=utf-8', '<!doctype html><title>Grup uji</title><h1>Tujuan uji (bukan grup WhatsApp)</h1>');
  }
  if (url.pathname === '/staging/fail-sheets') failures = Number(url.searchParams.get('times') ?? 1);
  if (url.pathname === '/staging/enabled') enabled = url.searchParams.get('value') === 'true';
  if (url.pathname === '/staging/reset-rate') await db.query('DELETE FROM webinar_rate');
  if (url.pathname === '/staging/expire-tickets') await db.query("UPDATE webinar_ticket SET expires_at = NOW() - interval '1 second'");
  if (url.pathname === '/staging/reconcile') await reconcile(db, { persist, persistRedirect: redirect });
  send(response, 200, 'application/json', JSON.stringify({ rows: view() }));
}

createServer(async (request, response) => {
  const url = new URL(request.url, api);
  if (url.pathname.startsWith('/staging/')) return control(url, response);
  const route = url.pathname.match(/^\/api\/(health|register|registration-status|whatsapp-redirect)$/)?.[1];
  if (!route) return send(response, 404, 'text/plain', 'Not found');
  return handler(route, dependencies)(request, response);
}).listen(apiPort, '127.0.0.1');

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' };
createServer(async (request, response) => {
  let path = decodeURIComponent(new URL(request.url, web).pathname);
  if (path === '/webinar/hijrah' || path === '/') path += path.endsWith('/') ? 'index.html' : '/index.html';
  if (path.endsWith('js/funnel-config.js')) return send(response, 200, 'text/javascript', `export const apiOrigin = '${api}';\n`);
  const file = resolve(root, '.' + path);
  // Only public site folders are served, never .env files, sources or evidence.
  const relative = file.slice(root.length + 1).split(sep);
  const allowed = ['index.html', 'css', 'js', 'assets', 'webinar'].includes(relative[0]);
  try {
    if (!file.startsWith(root + sep) || !allowed || !(await stat(file)).isFile()) throw Error('blocked');
  } catch {
    return send(response, 404, 'text/plain', 'Not found');
  }
  const type = types[extname(file)] ?? 'application/octet-stream';
  const { size } = await stat(file);
  // Video seeking (the scroll-driven hero) needs byte ranges.
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) return send(response, 416, 'text/plain', 'Bad range');
  response.writeHead(range ? 206 : 200, { 'Content-Type': type, 'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1, ...(range && { 'Content-Range': `bytes ${start}-${end}/${size}` }) });
  createReadStream(file, { start, end }).pipe(response);
}).listen(webPort, '127.0.0.1');

console.log(`Staging web ${web}${process.argv.includes('--route') ? '/webinar/hijrah' : '/'}  API ${api}`);

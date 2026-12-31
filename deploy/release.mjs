// Build step of the Vercel project. deploy/make-bundle.mjs copies this to the bundle root.
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { config } from './server/http.js';

// Binary assets are fetched from a pinned public commit instead of being uploaded each time.
const source = 'https://raw.githubusercontent.com/naufalnab/cariumrah-webinar-demo/967394930d16c5e5513f5766ec62d8eb57be328d/';
const files = ['assets/campaign/og-hijrah.jpg', 'assets/brand/logo-cream.webp', 'assets/hero/first-frame.webp',
  'assets/brand/umroh-provider.webp', 'assets/hero/hero-desktop.mp4', 'assets/hero/hero-mobile.mp4'];
await Promise.all(files.map(async (path) => {
  const response = await fetch(source + path);
  if (!response.ok) throw Error(path + ' ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.ok(bytes.length > 1000);
  if (path.endsWith('.mp4')) assert.equal(bytes.toString('ascii', 4, 8), 'ftyp');
  await mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
  await writeFile(path, bytes);
}));

const preview = process.env.VERCEL_ENV === 'preview';
process.env.API_ORIGIN = preview ? '' : 'https://cariumrah-webinar-api.vercel.app';
await import('./scripts/build-route.js');
// A protected preview calls its own API, so production is never touched from a preview.
if (preview) await writeFile('dist-route/webinar/hijrah/js/funnel-config.js', 'export const apiOrigin = location.origin;\n');

const html = await readFile('dist-route/webinar/hijrah/index.html', 'utf8');
assert.ok(!/PROTOTYPE|Simulasi/.test(html) && html.includes('24 Januari 2027') && html.includes('id="registration-live"'));
await writeFile('dist-route/robots.txt', 'User-agent: *\nDisallow: /\n');
assert.ok(config({ ...process.env, REGISTRATION_ENABLED: 'true' }).enabled);

// Preview only: apply the additive, re-runnable schema to the preview database.
// Production is migrated by hand before a release.
if (preview) {
  const { database } = await import('./server/storage.js');
  const db = database();
  await db.query(await readFile('server/schema.sql', 'utf8'));
  await db.end();
}
console.log('Verified landing assets & configuration');

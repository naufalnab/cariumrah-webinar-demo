// Builds the production variant served at cariumrah.com/webinar/hijrah.
// Prototype-only blocks are removed and asset URLs become absolute, because the
// canonical URL has no trailing slash and relative paths would resolve one level up.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const base = '/webinar/hijrah';
const out = 'dist-route' + base;
const apiOrigin = process.env.API_ORIGIN ?? '';
if (apiOrigin && !/^https:\/\/[a-z0-9.-]+$/i.test(apiOrigin)) throw Error('API_ORIGIN must be an HTTPS origin without a path');

const html = (await readFile('index.html', 'utf8'))
  .replace(/[ \t]*<!-- prototype:start -->[\s\S]*?<!-- prototype:end -->\n/g, '')
  .replace(/[ \t]*<!-- production:start\n([\s\S]*?)[ \t]*production:end -->\n/g, '$1')
  .replace(/\b(href|src|data-src-desktop|data-src-mobile)="(assets|css|js)\//g, `$1="${base}/$2/`);

await rm('dist-route', { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const entry of ['css', 'js', 'assets/brand', 'assets/hero', 'assets/campaign/og-hijrah.jpg']) {
  await cp(entry, out + '/' + entry, { recursive: true });
}
await rm(out + '/js/registration-demo.js');
const app = (await readFile('js/app.js', 'utf8'))
  .replace("import { initRegistrationDemo } from './registration-demo.js';\n", '')
  .replace('  initRegistrationDemo();\n', '');
await writeFile(out + '/js/app.js', app);
await writeFile(out + '/js/funnel-config.js', `export const apiOrigin = '${apiOrigin}';\n`);
await writeFile(out + '/index.html', html);
console.log('Built %s (API %s)', out, apiOrigin || 'not connected');

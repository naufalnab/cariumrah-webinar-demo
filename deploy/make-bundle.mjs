// Assembles the exact source tree that is deployed to the backend project:
//   node deploy/make-bundle.mjs <empty-directory>
//   vercel link, then vercel deploy [--prod] from that directory.
import { cp, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = resolve(process.argv[2] ?? '');
if (!process.argv[2]) throw Error('usage: node deploy/make-bundle.mjs <empty-directory>');
await mkdir(out, { recursive: true });
if ((await readdir(out)).length) throw Error('target directory is not empty: ' + out);

for (const entry of ['api', 'server', 'js', 'css', 'index.html', 'package.json', 'package-lock.json',
  'scripts/build-route.js']) {
  await cp(join(root, entry), join(out, entry), { recursive: true });
}
for (const entry of ['release.mjs', 'vercel.json']) await cp(join(root, 'deploy', entry), join(out, entry));
console.log('Bundle ready in ' + out);

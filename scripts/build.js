import { cp, mkdir, writeFile } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
for (const entry of ['index.html', 'css', 'js', 'assets', '.nojekyll']) {
  await cp(entry, 'dist/' + entry, { recursive: true });
}

// A protected Vercel preview can exercise its own API without exposing a
// separate preview backend to the public. Never enable this on production.
if (process.env.VERCEL_ENV === 'preview' && process.env.WEBINAR_PREVIEW_SAME_ORIGIN === 'true') {
  await writeFile('dist/js/funnel-config.js', 'export const apiOrigin = location.origin;\n');
}

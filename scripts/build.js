import { cp, mkdir } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
for (const entry of ['index.html', 'css', 'js', 'assets', '.nojekyll']) {
  await cp(entry, 'dist/' + entry, { recursive: true });
}

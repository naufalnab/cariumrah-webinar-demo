import { readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

for (const folder of ['api', 'js', 'scripts', 'server', 'tests']) {
  for (const name of readdirSync(folder).filter((name) => name.endsWith('.js'))) {
    const file = folder + '/' + name;
    const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
    if (result.status !== 0) process.exit(1);
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{20,}/
      .test(readFileSync(file, 'utf8'))) throw Error('Potential credential in ' + file);
  }
}

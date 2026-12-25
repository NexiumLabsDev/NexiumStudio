/** Writes release/SHA256SUMS.txt. Names have no folders, matching a GitHub release page. */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

const DOWNLOAD = /\.(exe|zip|dmg|AppImage|deb|tar\.gz)$/;
const lines = [];

for (const platform of ['windows', 'macos', 'linux']) {
  const names = await readdir(`release/${platform}`).catch(() => []);
  for (const name of names.filter((item) => DOWNLOAD.test(item)).sort()) {
    const hash = createHash('sha256');
    await pipeline(createReadStream(`release/${platform}/${name}`), hash);
    lines.push(`${hash.digest('hex')}  ${name}`);
  }
}

await writeFile('release/SHA256SUMS.txt', `${lines.join('\n')}\n`);
console.log(lines.join('\n'));

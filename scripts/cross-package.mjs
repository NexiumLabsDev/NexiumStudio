/**
 * Builds macOS and Linux downloads from any operating system, using the official
 * Electron binaries. Run `npm run build` first, or use `npm run dist:cross`.
 *
 *   node scripts/cross-package.mjs [linux-x64] [mac-arm64] [mac-x64]
 *
 * Releases built natively (`npm run dist:mac`, `npm run dist:linux`) are preferable
 * where possible: only those produce a .dmg, a sealed bundle and an AppImage.
 */
import { mkdir, readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { downloadArtifact } from '@electron/get';
import { packageLinux } from './packaging/linux.mjs';
import { packageMac } from './packaging/mac.mjs';
import { appResources } from './packaging/resources.mjs';

const APP_ID = 'lol.nexiumlabs.studio';
const PLATFORMS = {
  linux: { electron: 'linux', folder: 'release/linux', package: packageLinux },
  mac: { electron: 'darwin', folder: 'release/macos', package: packageMac },
};

const manifest = JSON.parse(await readFile('package.json', 'utf8'));
const electronVersion = createRequire(import.meta.url)('electron/package.json').version;
const requested = process.argv.slice(2);

for (const target of requested.length ? requested : ['linux-x64', 'mac-arm64', 'mac-x64']) {
  const [name, arch] = target.split('-');
  const platform = PLATFORMS[name];
  if (!platform || !['x64', 'arm64'].includes(arch)) throw new Error(`Unknown target: ${target}`);

  console.log(`Packaging ${target}`);
  await mkdir(platform.folder, { recursive: true });
  const electron = await downloadArtifact({
    version: electronVersion,
    platform: platform.electron,
    arch,
    artifactName: 'electron',
  });
  const resources = await appResources({ platform: platform.electron, arch, manifest });

  const outputs = await platform.package({
    electron,
    resources,
    manifest,
    appId: APP_ID,
    arch,
    output: platform.folder,
  });
  for (const output of outputs) {
    const { size } = await stat(output);
    console.log(`  ${output}  ${(size / 1024 / 1024).toFixed(1)} MB`);
  }
}

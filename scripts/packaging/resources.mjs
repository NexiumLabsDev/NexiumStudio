/** Builds the `resources` folder of the app for a platform other than the host. */
import { execSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPackageWithOptions } from '@electron/asar';
import { extract } from 'tar';
import { readTree } from './entries.mjs';

/** Downloads one npm package into `destination`, verified by npm against the registry. */
async function fetchPackage(name, version, destination) {
  const downloads = await mkdtemp(join(tmpdir(), 'nexium-pack-'));
  execSync(`npm pack ${name}@${version} --pack-destination "${downloads}"`, { stdio: 'ignore' });
  const [tarball] = await readdir(downloads);
  await mkdir(destination, { recursive: true });
  await extract({ file: join(downloads, tarball), cwd: destination, strip: 1 });
  await rm(downloads, { recursive: true, force: true });
}

/** Returns `app.asar` and `app.asar.unpacked` for the given platform as entries. */
export async function appResources({ platform, arch, manifest }) {
  const work = await mkdtemp(join(tmpdir(), 'nexium-app-'));
  const app = join(work, 'app');
  const output = join(work, 'resources');
  try {
    await cp('dist', join(app, 'dist'), {
      recursive: true,
      filter: (source) => !source.endsWith('.map'),
    });
    const { name, productName, version, description, author, license, type, main } = manifest;
    await writeFile(
      join(app, 'package.json'),
      JSON.stringify({ name, productName, version, description, author, license, type, main }),
    );

    const ptyVersion = manifest.dependencies['@lydell/node-pty'];
    for (const module of ['node-pty', `node-pty-${platform}-${arch}`]) {
      await fetchPackage(
        `@lydell/${module}`,
        ptyVersion,
        join(app, 'node_modules/@lydell', module),
      );
    }

    await createPackageWithOptions(app, join(output, 'app.asar'), {
      unpackDir: 'node_modules/@lydell',
    });
    // macOS starts terminals through a small helper that must stay executable.
    return await readTree(output, (path) => (path.endsWith('/spawn-helper') ? 0o755 : 0o644));
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

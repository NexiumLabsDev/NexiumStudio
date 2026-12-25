/**
 * Archives are assembled from in-memory entries rather than from files on disk, so
 * Unix permissions and symlinks survive packaging on any host, Windows included.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { promisify } from 'node:util';
import yauzl from 'yauzl';

const TYPE_MASK = 0o170000;
const REGULAR = 0o100000;
const DIRECTORY = 0o040000;
const SYMLINK = 0o120000;

export const isDirectory = (entry) => (entry.mode & TYPE_MASK) === DIRECTORY;
export const isSymlink = (entry) => (entry.mode & TYPE_MASK) === SYMLINK;

export const file = (path, data, permissions = 0o644) => ({
  path,
  data: Buffer.from(data),
  mode: REGULAR | permissions,
});

export const directory = (path) => ({ path, data: Buffer.alloc(0), mode: DIRECTORY | 0o755 });

export const symlink = (path, target) => ({
  path,
  data: Buffer.from(target),
  mode: SYMLINK | 0o777,
});

/** Every file and symlink of a zip archive, keeping the modes recorded in it. */
export async function readZip(archive) {
  const zip = await promisify(yauzl.open)(archive, { lazyEntries: true });
  const openStream = promisify(zip.openReadStream.bind(zip));
  const entries = [];

  await new Promise((resolve, reject) => {
    zip.on('error', reject);
    zip.on('end', resolve);
    zip.on('entry', (entry) => {
      if (entry.fileName.endsWith('/')) return zip.readEntry();
      openStream(entry)
        .then(buffer)
        .then((data) => {
          const mode = entry.externalFileAttributes >>> 16 || REGULAR | 0o644;
          entries.push({ path: entry.fileName, data, mode });
          zip.readEntry();
        })
        .catch(reject);
    });
    zip.readEntry();
  });

  return entries;
}

/** The files below `root`. `permissions` decides the mode of each one. */
export async function readTree(root, permissions = () => 0o644) {
  const entries = [];
  for (const item of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue;
    const absolute = join(item.parentPath, item.name);
    const path = absolute.slice(root.length + 1).replaceAll('\\', '/');
    entries.push(file(path, await readFile(absolute), permissions(path)));
  }
  return entries;
}

export const under = (prefix, entries) =>
  entries.map((entry) => ({ ...entry, path: `${prefix}/${entry.path}` }));

/** Adds the parent directories, which dpkg expects to be listed before their contents. */
export function withDirectories(entries) {
  const directories = new Set();
  for (const { path } of entries) {
    const parts = path.split('/').slice(0, -1);
    parts.forEach((_, index) => directories.add(parts.slice(0, index + 1).join('/')));
  }
  return [...[...directories].map(directory), ...entries].sort((a, b) =>
    a.path < b.path ? -1 : 1,
  );
}

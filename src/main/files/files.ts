import { cp, lstat, mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import type { DirEntry, Encoding, FileContent, OpenTarget, WriteResult } from '../../shared/types';
import { decode, encode } from './encoding';

const MAX_TEXT_SIZE = 20 * 1024 * 1024;
const MAX_IMAGE_SIZE = 25 * 1024 * 1024;

const imageTypes: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
};

export async function statTarget(path: string): Promise<OpenTarget | null> {
  try {
    const info = await stat(path);
    return { path: resolve(path), kind: info.isDirectory() ? 'directory' : 'file' };
  } catch {
    return null;
  }
}

export async function listDirectory(directory: string): Promise<DirEntry[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const result = await Promise.all(
    entries.map(async (entry): Promise<DirEntry> => {
      const path = join(directory, entry.name);
      const isSymlink = entry.isSymbolicLink();
      let isDirectory = entry.isDirectory();
      if (isSymlink) {
        isDirectory = await stat(path).then(
          (info) => info.isDirectory(),
          () => false,
        );
      }
      return { name: entry.name, path, kind: isDirectory ? 'directory' : 'file', isSymlink };
    }),
  );

  return result
    .filter((entry) => entry.name !== '.git' && entry.name !== '.DS_Store')
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    });
}

export async function readText(path: string): Promise<FileContent> {
  const info = await stat(path);
  if (!info.isFile()) throw new Error('This path is not a regular file.');
  if (info.size > MAX_TEXT_SIZE) return { kind: 'too-large', size: info.size };

  const decoded = decode(await readFile(path));
  if (!decoded) return { kind: 'binary', size: info.size };
  return { kind: 'text', mtime: info.mtimeMs, ...decoded };
}

export async function readImage(path: string): Promise<string> {
  const type = imageTypes[extname(path).toLowerCase()];
  if (!type) throw new Error('Unsupported image format.');
  const info = await stat(path);
  if (info.size > MAX_IMAGE_SIZE) throw new Error('This image is too large to preview.');
  return `data:${type};base64,${(await readFile(path)).toString('base64')}`;
}

export async function writeText(
  path: string,
  content: string,
  encoding: Encoding,
  expectedMtime: number | null,
): Promise<WriteResult> {
  if (expectedMtime !== null) {
    const current = await stat(path).catch(() => null);
    if (current && current.mtimeMs !== expectedMtime) {
      return { ok: false, reason: 'changed-on-disk' };
    }
  }

  const encoded = encode(content, encoding);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, encoded.data);
  return { ok: true, mtime: (await stat(path)).mtimeMs, encoding: encoded.encoding };
}

export async function createFile(path: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, '', { flag: 'wx' });
}

export async function createDirectory(path: string): Promise<void> {
  if (await exists(path)) throw new Error('A file or folder with that name already exists.');
  await mkdir(path, { recursive: true });
}

export async function renamePath(from: string, to: string): Promise<void> {
  if (isInside(to, from)) throw new Error('A folder cannot be moved into itself.');
  // On case-insensitive disks, a change of letter case "exists" but is the same file.
  if ((await exists(to)) && !(await isSameFile(from, to))) {
    throw new Error('A file or folder with that name already exists.');
  }
  await mkdir(dirname(to), { recursive: true });
  await rename(from, to);
}

export async function copyPath(from: string, to: string): Promise<void> {
  if (isInside(to, from)) throw new Error('A folder cannot be copied into itself.');
  if (await exists(to)) throw new Error('A file or folder with that name already exists.');
  await cp(from, to, { recursive: true, errorOnExist: true, force: false });
}

export async function exists(path: string): Promise<boolean> {
  return lstat(path).then(
    () => true,
    () => false,
  );
}

async function isSameFile(a: string, b: string): Promise<boolean> {
  const [first, second] = await Promise.all([lstat(a), lstat(b)]);
  return first.ino === second.ino && first.dev === second.dev;
}

function isInside(child: string, parent: string): boolean {
  return resolve(child).startsWith(resolve(parent) + sep);
}

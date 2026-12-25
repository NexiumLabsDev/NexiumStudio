import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decode, encode } from '../../src/main/files/encoding';
import * as files from '../../src/main/files/files';
import { walk } from '../../src/main/files/walk';
import { project } from './project';

describe('encoding', () => {
  const samples: [string, Buffer][] = [
    ['utf8', Buffer.from('héllo\r\n')],
    ['utf8bom', Buffer.from('\uFEFFhello')],
    ['utf16le', Buffer.from('\uFEFFhello', 'utf16le')],
    ['utf16be', Buffer.from('\uFEFFhello', 'utf16le').swap16()],
    ['latin1', Buffer.from([0x63, 0x61, 0x66, 0xe9])],
  ];

  it.each(samples)('round-trips %s byte for byte', (encoding, bytes) => {
    const decoded = decode(bytes)!;
    expect(decoded.encoding).toBe(encoding);
    expect(encode(decoded.content, decoded.encoding).data.equals(bytes)).toBe(true);
  });

  it('treats data with null bytes as binary', () => {
    expect(decode(Buffer.from([1, 0, 2]))).toBeNull();
  });

  it('switches to UTF-8 when latin1 cannot hold the text', () => {
    expect(encode('price €5', 'latin1').encoding).toBe('utf8');
  });
});

describe('files', () => {
  it('reports a conflict instead of overwriting newer content', async () => {
    const root = await project({ 'a.txt': 'one' });
    const path = join(root, 'a.txt');
    const result = await files.writeText(path, 'mine', 'utf8', 1);
    expect(result).toEqual({ ok: false, reason: 'changed-on-disk' });
    expect(await readFile(path, 'utf8')).toBe('one');
  });

  it('never renames on top of another file', async () => {
    const root = await project({ 'a.txt': 'a', 'b.txt': 'b' });
    await expect(files.renamePath(join(root, 'a.txt'), join(root, 'b.txt'))).rejects.toThrow(
      'already exists',
    );
  });

  it('allows a rename that only changes letter case', async () => {
    const root = await project({ 'readme.md': 'x' });
    await files.renamePath(join(root, 'readme.md'), join(root, 'README.md'));
    expect((await files.listDirectory(root)).map((entry) => entry.name)).toEqual(['README.md']);
  });

  it('refuses to move a folder into itself', async () => {
    const root = await project({ 'folder/a.txt': 'a' });
    const folder = join(root, 'folder');
    await expect(files.renamePath(folder, join(folder, 'inner'))).rejects.toThrow('into itself');
  });

  it('lists folders before files in natural order', async () => {
    const root = await project({ 'b10.txt': '', 'b2.txt': '', 'z/a': '', '.git/HEAD': '' });
    const names = (await files.listDirectory(root)).map((entry) => entry.name);
    expect(names).toEqual(['z', 'b2.txt', 'b10.txt']);
  });
});

describe('walk', () => {
  it('honours nested .gitignore files and skips dependencies', async () => {
    const root = await project({
      '.gitignore': 'dist/\n*.log\n',
      'src/.gitignore': 'generated.ts\n!keep.log\n',
      'src/app.ts': '',
      'src/generated.ts': '',
      'src/keep.log': '',
      'debug.log': '',
      'dist/out.js': '',
      'node_modules/pkg/index.js': '',
    });
    const found: string[] = [];
    for await (const file of walk(root)) found.push(file.relativePath);
    expect(found.sort()).toEqual(['.gitignore', 'src/.gitignore', 'src/app.ts', 'src/keep.log']);
  });
});

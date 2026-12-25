/** Writers for the three container formats used by the macOS and Linux downloads. */
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { gzipSync } from 'node:zlib';
import yazl from 'yazl';
import { file, isDirectory, isSymlink } from './entries.mjs';

export async function writeZip(entries, destination) {
  const zip = new yazl.ZipFile();
  for (const entry of entries) {
    // A symlink is stored as its target, marked as a link by the file mode.
    zip.addBuffer(entry.data, entry.path, { mode: entry.mode, compress: !isSymlink(entry) });
  }
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(destination));
}

const BLOCK = 512;

function tarHeader({ name, mode, size, type, link = '' }) {
  const header = Buffer.alloc(BLOCK);
  const octal = (value, offset, length) =>
    header.write(value.toString(8).padStart(length - 1, '0'), offset);

  header.write(name, 0, 100);
  octal(mode, 100, 8);
  octal(0, 108, 8); // Owner and group: root.
  octal(0, 116, 8);
  octal(size, 124, 12);
  octal(Math.floor(Date.now() / 1000), 136, 12);
  header.write(type, 156);
  header.write(link, 157, 100);
  header.write('ustar\x0000', 257);
  header.write('root', 265);
  header.write('root', 297);

  // The checksum is computed with its own field filled with spaces.
  header.fill(' ', 148, 156);
  const checksum = header.reduce((total, byte) => total + byte, 0);
  header.write(`${checksum.toString(8).padStart(6, '0')}\0 `, 148);
  return header;
}

const padded = (data) => [data, Buffer.alloc((BLOCK - (data.length % BLOCK)) % BLOCK)];

export function tarGz(entries) {
  const blocks = [];
  for (const entry of entries) {
    const name = isDirectory(entry) ? `${entry.path}/` : entry.path;
    const link = isSymlink(entry) ? entry.data.toString() : '';
    const data = isDirectory(entry) || isSymlink(entry) ? Buffer.alloc(0) : entry.data;

    // Names beyond 100 bytes are carried by a GNU long name record.
    if (Buffer.byteLength(name) > 100) {
      const long = Buffer.from(`${name}\0`);
      blocks.push(tarHeader({ name: '././@LongLink', mode: 0, size: long.length, type: 'L' }));
      blocks.push(...padded(long));
    }

    const type = isDirectory(entry) ? '5' : isSymlink(entry) ? '2' : '0';
    blocks.push(tarHeader({ name, mode: entry.mode & 0o7777, size: data.length, type, link }));
    blocks.push(...padded(data));
  }
  blocks.push(Buffer.alloc(BLOCK * 2));
  return gzipSync(Buffer.concat(blocks), { level: 9 });
}

/** A .deb is an `ar` archive holding a version marker and two tarballs. */
export function deb({ control, data }) {
  const members = [
    ['debian-binary', Buffer.from('2.0\n')],
    ['control.tar.gz', tarGz([file('control', control)])],
    ['data.tar.gz', tarGz(data)],
  ];

  const chunks = [Buffer.from('!<arch>\n')];
  for (const [name, content] of members) {
    const header = [
      name.padEnd(16),
      String(Math.floor(Date.now() / 1000)).padEnd(12),
      '0'.padEnd(6),
      '0'.padEnd(6),
      '100644'.padEnd(8),
      String(content.length).padEnd(10),
      '`\n',
    ].join('');
    chunks.push(Buffer.from(header), content);
    if (content.length % 2) chunks.push(Buffer.from('\n'));
  }
  return Buffer.concat(chunks);
}

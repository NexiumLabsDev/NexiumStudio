/** Generates every icon format from build/mark.png. Run with `npm run icons`. */
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const mark = await sharp('build/mark.png').trim().toBuffer();

const tile = (size) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="#10231a"/>
      <stop offset="1" stop-color="#040806"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#79ff9f" stop-opacity="0.22"/>
      <stop offset="1" stop-color="#79ff9f" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="64" y="64" width="896" height="896" rx="208" fill="url(#bg)"/>
  <rect x="64" y="64" width="896" height="896" rx="208" fill="url(#glow)"/>
  <rect x="68" y="68" width="888" height="888" rx="204" fill="none" stroke="#beffd6" stroke-opacity="0.22" stroke-width="8"/>
</svg>`);

async function appIcon(size) {
  const inner = Math.max(1, Math.round(size * 0.66));
  const resized = await sharp(mark)
    .resize(inner, inner, { fit: 'contain', background: '#00000000' })
    .png()
    .toBuffer();
  return sharp(tile(size))
    .composite([{ input: resized, gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** An .ico is a directory of PNG images. */
function ico(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + index * 16;
    header.writeUInt8(size % 256, entry);
    header.writeUInt8(size % 256, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

/** An .icns is a list of typed PNG chunks. */
function icns(chunks) {
  const body = chunks.map(({ type, data }) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, 'ascii');
    head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  });
  const header = Buffer.alloc(8);
  header.write('icns', 0, 'ascii');
  header.writeUInt32BE(
    body.reduce((total, part) => total + part.length, 8),
    4,
  );
  return Buffer.concat([header, ...body]);
}

await mkdir('build/icons', { recursive: true });
await mkdir('src/renderer/public', { recursive: true });

await writeFile('build/icon.png', await appIcon(1024));

const icoSizes = [16, 24, 32, 48, 64, 128, 256];
await writeFile(
  'build/icon.ico',
  ico(await Promise.all(icoSizes.map(async (size) => ({ size, data: await appIcon(size) })))),
);

const icnsTypes = { icp4: 16, icp5: 32, ic07: 128, ic08: 256, ic09: 512, ic10: 1024 };
await writeFile(
  'build/icon.icns',
  icns(
    await Promise.all(
      Object.entries(icnsTypes).map(async ([type, size]) => ({ type, data: await appIcon(size) })),
    ),
  ),
);

// Linux desktops pick the size they need from this folder.
for (const size of [16, 32, 48, 64, 128, 256, 512]) {
  await writeFile(`build/icons/${size}x${size}.png`, await appIcon(size));
}

// The bare mark is used inside the interface.
await sharp(mark)
  .resize(256, 256, { fit: 'contain', background: '#00000000' })
  .png()
  .toFile('src/renderer/public/icon.png');

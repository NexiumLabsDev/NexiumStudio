import type { Encoding } from '../../shared/types';

const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const UTF16LE_BOM = Buffer.from([0xff, 0xfe]);
const UTF16BE_BOM = Buffer.from([0xfe, 0xff]);

/** Returns null when the buffer does not look like text. */
export function decode(buffer: Buffer): { content: string; encoding: Encoding } | null {
  if (buffer.subarray(0, 3).equals(UTF8_BOM)) {
    return { content: buffer.toString('utf8', 3), encoding: 'utf8bom' };
  }
  if (buffer.subarray(0, 2).equals(UTF16LE_BOM)) {
    return { content: buffer.toString('utf16le', 2), encoding: 'utf16le' };
  }
  if (buffer.subarray(0, 2).equals(UTF16BE_BOM)) {
    const swapped = Buffer.from(buffer.subarray(2)).swap16();
    return { content: swapped.toString('utf16le'), encoding: 'utf16be' };
  }
  if (buffer.subarray(0, 8000).includes(0)) return null;

  try {
    const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer);
    return { content, encoding: 'utf8' };
  } catch {
    // latin1 maps every byte to one character, so untouched bytes survive a save.
    return { content: buffer.toString('latin1'), encoding: 'latin1' };
  }
}

export function encode(content: string, encoding: Encoding): { data: Buffer; encoding: Encoding } {
  switch (encoding) {
    case 'utf8bom':
      return { data: Buffer.concat([UTF8_BOM, Buffer.from(content, 'utf8')]), encoding };
    case 'utf16le':
      return { data: Buffer.concat([UTF16LE_BOM, Buffer.from(content, 'utf16le')]), encoding };
    case 'utf16be': {
      const body = Buffer.from(content, 'utf16le').swap16();
      return { data: Buffer.concat([UTF16BE_BOM, body]), encoding };
    }
    case 'latin1':
      // eslint-disable-next-line no-control-regex
      if (/[^\x00-\xff]/.test(content)) return encode(content, 'utf8');
      return { data: Buffer.from(content, 'latin1'), encoding };
    default:
      return { data: Buffer.from(content, 'utf8'), encoding: 'utf8' };
  }
}

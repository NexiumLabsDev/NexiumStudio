/**
 * Collects the licences of everything compiled into the app. Minification strips
 * the comments that carry them, and the licences require they ship with it.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const BUNDLED = [
  '@fontsource-variable/bricolage-grotesque',
  '@fontsource-variable/geist-mono',
  '@fontsource-variable/manrope',
  '@lydell/node-pty',
  '@xterm/addon-fit',
  '@xterm/addon-web-links',
  '@xterm/xterm',
  'dompurify',
  'ignore',
  'lucide-react',
  'marked',
  'monaco-editor',
  'react',
  'react-dom',
  'scheduler',
  'zustand',
];

export async function writeNotices() {
  const sections = [];
  for (const name of BUNDLED) {
    const folder = `node_modules/${name}`;
    const manifest = JSON.parse(await readFile(`${folder}/package.json`, 'utf8'));
    const files = await readdir(folder);
    const licences = files.filter((file) => /^(licen[cs]e|notice|thirdpartynotices)/i.test(file));
    const texts = await Promise.all(licences.map((file) => readFile(`${folder}/${file}`, 'utf8')));
    const body = texts.join('\n').trim() || `Licensed under ${manifest.license}.`;
    sections.push(`${name} ${manifest.version}\n${'-'.repeat(72)}\n${body}`);
  }
  await mkdir('dist', { recursive: true });
  await writeFile('dist/THIRD_PARTY_NOTICES.txt', `${sections.join('\n\n\n')}\n`);
}

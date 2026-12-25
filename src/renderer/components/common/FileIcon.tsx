import { File, Folder, FolderOpen, Image } from 'lucide-react';
import { basename, extension, isImage } from '../../lib/paths';

type Badge = [label: string, color: string];

const badges: Record<string, Badge> = {
  ts: ['TS', '#7cc0ff'],
  tsx: ['TX', '#7cc0ff'],
  js: ['JS', '#e3dc95'],
  jsx: ['JX', '#e3dc95'],
  mjs: ['JS', '#e3dc95'],
  cjs: ['JS', '#e3dc95'],
  json: ['{}', '#ffb980'],
  html: ['<>', '#ff9d7a'],
  ejs: ['<%', '#b4ffc9'],
  vue: ['V', '#79ff9f'],
  svelte: ['S', '#ff9d7a'],
  css: ['#', '#8fbfff'],
  scss: ['#', '#ff9dc8'],
  less: ['#', '#8fbfff'],
  md: ['M↓', '#9aaba0'],
  mdx: ['M↓', '#9aaba0'],
  py: ['PY', '#8fd4ff'],
  rs: ['RS', '#ffb080'],
  go: ['GO', '#62e6d0'],
  java: ['J', '#ff9d9d'],
  kt: ['KT', '#c9b8ff'],
  c: ['C', '#8fbfff'],
  h: ['H', '#c9b8ff'],
  cpp: ['C+', '#8fbfff'],
  hpp: ['H+', '#c9b8ff'],
  cs: ['C#', '#c9b8ff'],
  rb: ['RB', '#ff9d9d'],
  php: ['<?', '#c9b8ff'],
  swift: ['SW', '#ffb080'],
  lua: ['LU', '#8fbfff'],
  sh: ['$_', '#79ff9f'],
  ps1: ['>_', '#8fbfff'],
  bat: ['>_', '#9aaba0'],
  sql: ['DB', '#62e6d0'],
  sqlite: ['DB', '#62e6d0'],
  yml: ['Y', '#c9b8ff'],
  yaml: ['Y', '#c9b8ff'],
  toml: ['T', '#c9b8ff'],
  xml: ['<>', '#b4ffc9'],
  svg: ['SV', '#ffb980'],
};

const named: Record<string, Badge> = {
  'package.json': ['{}', '#79ff9f'],
  '.gitignore': ['Gi', '#ff9d7a'],
  '.env': ['.E', '#e3dc95'],
  dockerfile: ['DK', '#8fbfff'],
  license: ['©', '#e3dc95'],
};

export function FileIcon({ path }: { path: string }) {
  if (isImage(path)) return <Image className="file-icon" size={15} color="#c9b8ff" />;
  const badge = named[basename(path).toLowerCase()] ?? badges[extension(path)];
  if (!badge) return <File className="file-icon" size={15} />;
  return (
    <span className="file-icon file-badge" style={{ color: badge[1] }} aria-hidden="true">
      {badge[0]}
    </span>
  );
}

export function FolderIcon({ open }: { open: boolean }) {
  const Icon = open ? FolderOpen : Folder;
  return <Icon className="file-icon folder-icon" size={15} />;
}

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SearchQuery } from '../../src/shared/types';
import { compileGlobs } from '../../src/main/search/pattern';
import { replaceInFiles, searchFiles } from '../../src/main/search/search';
import { fuzzyFilter } from '../../src/renderer/lib/fuzzy';
import { project } from './project';

const query = (text: string, options: Partial<SearchQuery> = {}): SearchQuery => ({
  text,
  isRegex: false,
  matchCase: false,
  wholeWord: false,
  include: '',
  exclude: '',
  ...options,
});

describe('search', () => {
  it('reports 1-based positions', async () => {
    const root = await project({ 'a.js': 'const x = 1;\n  X = 2;\n' });
    const { files, matchCount } = await searchFiles(root, query('x'));
    expect(matchCount).toBe(2);
    expect(files[0]!.matches.map(({ line, column }) => [line, column])).toEqual([
      [1, 7],
      [2, 3],
    ]);
  });

  it('supports whole words and include globs', async () => {
    const root = await project({ 'src/a.ts': 'cat concat', 'b.md': 'cat' });
    const result = await searchFiles(root, query('cat', { wholeWord: true, include: '*.ts' }));
    expect(result.matchCount).toBe(1);
    expect(result.files[0]!.relativePath).toBe('src/a.ts');
  });

  it('replaces literally and keeps line endings', async () => {
    const root = await project({ 'a.txt': 'a.b\r\naxb\r\n' });
    const path = join(root, 'a.txt');
    expect(await replaceInFiles(query('a.b'), '$1', [path])).toBe(1);
    expect(await readFile(path, 'utf8')).toBe('$1\r\naxb\r\n');
  });

  it('expands capture groups in regex mode', async () => {
    const root = await project({ 'a.txt': 'key=value' });
    const path = join(root, 'a.txt');
    await replaceInFiles(query('(\\w+)=(\\w+)', { isRegex: true }), '$2=$1', [path]);
    expect(await readFile(path, 'utf8')).toBe('value=key');
  });

  it('rejects an invalid regular expression', async () => {
    const root = await project();
    await expect(searchFiles(root, query('(', { isRegex: true }))).rejects.toThrow();
  });
});

describe('globs', () => {
  it.each([
    ['*.ts', 'src/deep/a.ts', true],
    ['src', 'src/a.js', true],
    ['src', 'lib/src.js', false],
    ['src/**/*.js', 'src/a.js', true],
    ['{lib,test}/*.js', 'test/a.js', true],
    ['*.min.js, dist', 'dist/a.css', true],
  ])('%s against %s', (glob, path, expected) => {
    expect(compileGlobs(glob)!(path)).toBe(expected);
  });
});

describe('fuzzy matching', () => {
  it('prefers matches in the file name', () => {
    const files = ['app/index/styles.css', 'src/index.ts', 'docs/intro.md'];
    const [best] = fuzzyFilter(files, 'index', (file) => file);
    expect(best!.item).toBe('src/index.ts');
  });
});

import { readFile, stat, writeFile } from 'node:fs/promises';
import type {
  SearchFileResult,
  SearchMatch,
  SearchQuery,
  SearchResponse,
} from '../../shared/types';
import { decode, encode } from '../files/encoding';
import { walk } from '../files/walk';
import { buildPattern, compileGlobs } from './pattern';

const MAX_FILE_SIZE = 2 * 1024 * 1024;
const MAX_MATCHES = 5000;
const PREVIEW_LENGTH = 220;
const LINE_BREAK = /(\r\n|\n|\r)/;

export async function searchFiles(root: string, query: SearchQuery): Promise<SearchResponse> {
  const response: SearchResponse = { files: [], matchCount: 0, truncated: false };
  if (!query.text) return response;

  const pattern = buildPattern(query);
  const include = compileGlobs(query.include);
  const exclude = compileGlobs(query.exclude);

  for await (const file of walk(root)) {
    if (include && !include(file.relativePath)) continue;
    if (exclude?.(file.relativePath)) continue;

    const info = await stat(file.path).catch(() => null);
    if (!info || info.size > MAX_FILE_SIZE) continue;
    const buffer = await readFile(file.path).catch(() => null);
    const decoded = buffer && decode(buffer);
    if (!decoded) continue;

    const result: SearchFileResult = { ...file, matches: [] };
    const lines = decoded.content.split(/\r\n|\n|\r/);
    for (let index = 0; index < lines.length && !response.truncated; index++) {
      for (const match of matchLine(lines[index]!, pattern)) {
        result.matches.push({ line: index + 1, ...match });
        if (++response.matchCount >= MAX_MATCHES) {
          response.truncated = true;
          break;
        }
      }
    }

    if (result.matches.length > 0) response.files.push(result);
    if (response.truncated) break;
  }

  response.files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return response;
}

function matchLine(line: string, pattern: RegExp): Omit<SearchMatch, 'line'>[] {
  const matches: Omit<SearchMatch, 'line'>[] = [];
  pattern.lastIndex = 0;
  let found: RegExpExecArray | null;
  while ((found = pattern.exec(line))) {
    const length = found[0].length;
    if (length === 0) {
      pattern.lastIndex++;
      continue;
    }
    const start = Math.max(0, found.index - 40);
    matches.push({
      column: found.index + 1,
      length,
      preview: line.slice(start, start + PREVIEW_LENGTH),
      previewColumn: found.index - start,
    });
  }
  return matches;
}

/** Replaces every match in the given files and returns the number of replacements. */
export async function replaceInFiles(
  query: SearchQuery,
  replacement: string,
  paths: string[],
): Promise<number> {
  const pattern = buildPattern(query);
  // Outside regex mode "$1" is literal text.
  const value = query.isRegex ? replacement : replacement.replaceAll('$', '$$$$');
  let total = 0;

  for (const path of paths) {
    const decoded = decode(await readFile(path));
    if (!decoded) continue;

    const parts = decoded.content.split(LINE_BREAK);
    let changed = 0;
    for (let i = 0; i < parts.length; i += 2) {
      const count = matchLine(parts[i]!, pattern).length;
      if (count === 0) continue;
      pattern.lastIndex = 0;
      parts[i] = parts[i]!.replace(pattern, value);
      changed += count;
    }

    if (changed > 0) {
      await writeFile(path, encode(parts.join(''), decoded.encoding).data);
      total += changed;
    }
  }
  return total;
}

import type { SearchQuery } from '../../shared/types';

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function buildPattern(query: SearchQuery): RegExp {
  let source = query.isRegex ? query.text : escapeRegex(query.text);
  if (query.wholeWord) source = `(?<!\\w)(?:${source})(?!\\w)`;
  return new RegExp(source, query.matchCase ? 'g' : 'gi');
}

/**
 * Compiles a comma separated glob list such as `*.ts, src/**, {a,b}/*.js`.
 * Returns null for an empty list.
 */
export function compileGlobs(list: string): ((relativePath: string) => boolean) | null {
  const patterns = splitList(list).map(globToRegex);
  if (patterns.length === 0) return null;
  return (relativePath) => patterns.some((pattern) => pattern.test(relativePath));
}

function splitList(list: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of list) {
    if (char === '{') depth++;
    if (char === '}') depth--;
    if (char === ',' && depth === 0) {
      items.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  items.push(current);
  return items.map((item) => item.trim().replace(/^\.\//, '').replace(/\/$/, '')).filter(Boolean);
}

function globToRegex(glob: string): RegExp {
  let source = '';
  let braces = 0;
  for (let i = 0; i < glob.length; i++) {
    const char = glob[i]!;
    if (char === '*' && glob[i + 1] === '*') {
      i++;
      if (glob[i + 1] === '/') {
        i++;
        source += '(?:.*/)?';
      } else {
        source += '.*';
      }
    } else if (char === '*') {
      source += '[^/]*';
    } else if (char === '?') {
      source += '[^/]';
    } else if (char === '{') {
      braces++;
      source += '(?:';
    } else if (char === '}' && braces > 0) {
      braces--;
      source += ')';
    } else if (char === ',' && braces > 0) {
      source += '|';
    } else {
      source += escapeRegex(char);
    }
  }
  // A pattern without a slash matches any path segment; a folder matches its contents.
  const anchor = glob.includes('/') ? '^' : '(?:^|/)';
  return new RegExp(`${anchor}${source}(?:/|$)`);
}

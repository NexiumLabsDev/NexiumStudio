import ignore, { type Ignore } from 'ignore';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const ALWAYS_SKIP = new Set(['.git', '.hg', '.svn', 'node_modules', '.DS_Store']);
const MAX_FILES = 60_000;

interface Rules {
  /** Directory the rules apply to, relative to the root, with a trailing slash. */
  base: string;
  matcher: Ignore;
}

export interface WalkedFile {
  path: string;
  /** Always uses forward slashes. */
  relativePath: string;
}

/**
 * Yields the files of a project, honouring .gitignore files. Symlinked
 * directories are not followed.
 */
export async function* walk(root: string): AsyncGenerator<WalkedFile> {
  const queue: { directory: string; prefix: string; rules: Rules[] }[] = [
    { directory: root, prefix: '', rules: [] },
  ];
  let count = 0;

  while (queue.length > 0) {
    const { directory, prefix, rules: inherited } = queue.shift()!;
    const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);

    let rules = inherited;
    if (entries.some((entry) => entry.name === '.gitignore')) {
      const source = await readFile(join(directory, '.gitignore'), 'utf8').catch(() => '');
      rules = [...inherited, { base: prefix, matcher: ignore().add(source) }];
    }

    for (const entry of entries) {
      if (ALWAYS_SKIP.has(entry.name)) continue;
      const relativePath = prefix + entry.name;
      const isDirectory = entry.isDirectory();
      if (isIgnored(rules, relativePath, isDirectory)) continue;

      const path = join(directory, entry.name);
      if (isDirectory) {
        queue.push({ directory: path, prefix: `${relativePath}/`, rules });
      } else if (entry.isFile()) {
        yield { path, relativePath };
        if (++count >= MAX_FILES) return;
      }
    }
  }
}

function isIgnored(rules: Rules[], relativePath: string, isDirectory: boolean): boolean {
  let ignored = false;
  for (const { base, matcher } of rules) {
    const local = relativePath.slice(base.length) + (isDirectory ? '/' : '');
    const result = matcher.test(local);
    if (result.ignored) ignored = true;
    if (result.unignored) ignored = false;
  }
  return ignored;
}

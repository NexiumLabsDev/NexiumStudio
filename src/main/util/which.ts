import { accessSync, constants, statSync } from 'node:fs';
import { delimiter, extname, join } from 'node:path';

/**
 * Resolves a program to an absolute path using PATH only.
 *
 * Windows would otherwise look in the working directory first, which would let
 * a cloned repository ship its own `git.exe`.
 */
export function which(program: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const directories = (env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean);
  const extensions =
    process.platform === 'win32' && !extname(program) ? ['.exe', '.cmd', '.bat'] : [''];

  for (const directory of directories) {
    if (directory === '.') continue;
    for (const extension of extensions) {
      const candidate = join(directory, program + extension);
      if (isExecutable(candidate)) return candidate;
    }
  }
  return null;
}

export function isExecutable(path: string): boolean {
  try {
    if (!statSync(path).isFile()) return false;
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

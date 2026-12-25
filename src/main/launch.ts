import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { OpenTarget } from '../shared/types';

/** Finds the file or folder named on the command line, as in `nexium-studio .`. */
export function targetFromArguments(
  argv: string[],
  workingDirectory: string,
  isPackaged: boolean,
): OpenTarget | null {
  const candidates = argv.slice(1).filter((argument) => !argument.startsWith('-'));
  // Unpackaged runs have the app directory as their first real argument.
  if (!isPackaged) candidates.shift();

  for (const argument of candidates.reverse()) {
    const target = describe(resolve(workingDirectory, argument));
    if (target) return target;
  }
  return null;
}

export function describe(path: string): OpenTarget | null {
  try {
    return { path, kind: statSync(path).isDirectory() ? 'directory' : 'file' };
  } catch {
    return null;
  }
}

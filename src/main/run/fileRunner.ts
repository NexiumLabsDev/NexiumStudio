import { tmpdir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';
import type { RunTarget } from '../../shared/types';
import { which } from '../util/which';
import { quote } from './quote';

type Command = (file: string, outputBinary: string) => string;

const isWindows = process.platform === 'win32';

function python(): string {
  if (!isWindows) return 'python3';
  return which('py') ? 'py' : 'python';
}

const compile =
  (compiler: string): Command =>
  (file, output) =>
    `${compiler} ${quote(file)} -o ${quote(output)} && ${quote(output)}`;

const interpret =
  (program: () => string): Command =>
  (file) =>
    `${program()} ${quote(file)}`;

const runners: Record<string, Command> = {
  '.js': interpret(() => 'node'),
  '.mjs': interpret(() => 'node'),
  '.cjs': interpret(() => 'node'),
  '.ts': interpret(() => 'node'),
  '.mts': interpret(() => 'node'),
  '.py': interpret(python),
  '.rb': interpret(() => 'ruby'),
  '.php': interpret(() => 'php'),
  '.pl': interpret(() => 'perl'),
  '.lua': interpret(() => 'lua'),
  '.r': interpret(() => 'Rscript'),
  '.go': interpret(() => 'go run'),
  '.java': interpret(() => 'java'),
  '.dart': interpret(() => 'dart run'),
  '.swift': interpret(() => 'swift'),
  '.sh': interpret(() => 'bash'),
  '.ps1': (file) =>
    `${isWindows ? 'powershell -ExecutionPolicy Bypass' : 'pwsh'} -File ${quote(file)}`,
  '.bat': (file) => quote(file),
  '.cmd': (file) => quote(file),
  '.c': compile('gcc'),
  '.cpp': compile('g++'),
  '.cc': compile('g++'),
  '.cxx': compile('g++'),
  '.rs': compile('rustc'),
};

/** Returns how to run a single file, or null when the type is not runnable. */
export function fileTarget(file: string): RunTarget | null {
  const extension = extname(file).toLowerCase();
  const command = runners[extension];
  if (!command) return null;
  if (!isWindows && (extension === '.bat' || extension === '.cmd')) return null;

  const name = basename(file, extname(file));
  const output = join(tmpdir(), `nexium-${name}${isWindows ? '.exe' : ''}`);
  return {
    id: `file:${file}`,
    group: 'Current file',
    label: basename(file),
    command: command(file, output),
    cwd: dirname(file),
  };
}

import * as pty from '@lydell/node-pty';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename } from 'node:path';
import type { TerminalInfo, TerminalOptions } from '../../shared/types';
import { detectShells } from './shells';

interface Listener {
  data(id: number, data: string): void;
  exit(id: number, exitCode: number): void;
}

interface Entry {
  process: pty.IPty;
  owner: number;
}

export class TerminalManager {
  private readonly terminals = new Map<number, Entry>();
  private nextId = 1;

  create(
    owner: number,
    options: TerminalOptions,
    preferredShell: string,
    listener: Listener,
  ): TerminalInfo {
    const shells = detectShells();
    const wanted = options.shellId || preferredShell;
    const shell = shells.find((candidate) => candidate.id === wanted) ?? shells[0];
    if (!shell) throw new Error('No shell could be found on this system.');

    const [file, args] = options.command
      ? commandLine(shell.path, options.command)
      : [shell.path, shell.args];

    const child = pty.spawn(file, args, {
      name: 'xterm-256color',
      cwd: options.cwd && existsSync(options.cwd) ? options.cwd : homedir(),
      cols: Math.max(options.cols, 2),
      rows: Math.max(options.rows, 1),
      env: terminalEnvironment(),
    });

    const id = this.nextId++;
    this.terminals.set(id, { process: child, owner });
    child.onData((data) => listener.data(id, data));
    child.onExit(({ exitCode }) => {
      if (this.terminals.delete(id)) listener.exit(id, exitCode);
    });

    return { id, title: options.command ? options.command : shell.name };
  }

  write(id: number, data: string): void {
    this.terminals.get(id)?.process.write(data);
  }

  resize(id: number, cols: number, rows: number): void {
    if (cols < 2 || rows < 1) return;
    try {
      this.terminals.get(id)?.process.resize(cols, rows);
    } catch {
      // The process can exit between the resize request and this call.
    }
  }

  kill(id: number): void {
    const entry = this.terminals.get(id);
    if (!entry) return;
    this.terminals.delete(id);
    try {
      entry.process.kill();
    } catch {
      // Already gone.
    }
  }

  killOwnedBy(owner: number): void {
    for (const [id, entry] of this.terminals) {
      if (entry.owner === owner) this.kill(id);
    }
  }

  killAll(): void {
    for (const id of [...this.terminals.keys()]) this.kill(id);
  }
}

/** Arguments that run one command through the platform shell and then exit. */
function commandLine(shellPath: string, command: string): [string, string[] | string] {
  if (process.platform === 'win32') {
    // node-pty passes a string through untouched, which keeps cmd's quoting intact.
    return [process.env.ComSpec ?? 'cmd.exe', `/d /s /c "${command}"`];
  }
  const name = basename(shellPath);
  // Interactive login shells pick up PATH entries added by version managers.
  const flags = name === 'bash' || name === 'zsh' ? ['-ilc'] : ['-lc'];
  return [shellPath, [...flags, command]];
}

function terminalEnvironment(): Record<string, string> {
  const env = { ...process.env } as Record<string, string>;
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NEXIUM_DEV_URL;
  env.TERM = 'xterm-256color';
  env.COLORTERM = 'truecolor';
  env.TERM_PROGRAM = 'NexiumStudio';
  if (process.platform !== 'win32' && !env.LANG) env.LANG = 'en_US.UTF-8';
  return env;
}

import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { ShellProfile } from '../../shared/types';
import { isExecutable, which } from '../util/which';

export function detectShells(): ShellProfile[] {
  return process.platform === 'win32' ? windowsShells() : unixShells();
}

function windowsShells(): ShellProfile[] {
  const systemRoot = process.env.SystemRoot ?? 'C:\\Windows';
  const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files';
  const candidates: ShellProfile[] = [
    { id: 'pwsh', name: 'PowerShell', path: which('pwsh') ?? '', args: ['-NoLogo'] },
    {
      id: 'powershell',
      name: 'Windows PowerShell',
      path: join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      args: ['-NoLogo'],
    },
    { id: 'cmd', name: 'Command Prompt', path: join(systemRoot, 'System32', 'cmd.exe'), args: [] },
    {
      id: 'git-bash',
      name: 'Git Bash',
      path: join(programFiles, 'Git', 'bin', 'bash.exe'),
      args: ['--login', '-i'],
    },
    { id: 'wsl', name: 'WSL', path: join(systemRoot, 'System32', 'wsl.exe'), args: [] },
  ];
  return candidates.filter((shell) => shell.path && isExecutable(shell.path));
}

function unixShells(): ShellProfile[] {
  const listed = readShellList();
  const preferred = [process.env.SHELL, '/bin/zsh', '/bin/bash', ...listed, '/bin/sh'];
  const shells = new Map<string, ShellProfile>();

  for (const path of preferred) {
    if (!path || !isExecutable(path)) continue;
    const name = basename(path);
    if (!shells.has(name)) shells.set(name, { id: name, name, path, args: ['-l'] });
  }
  return [...shells.values()];
}

function readShellList(): string[] {
  try {
    return readFileSync('/etc/shells', 'utf8')
      .split('\n')
      .filter((line) => line.startsWith('/'))
      .filter((line) => !/(nologin|false|screen|tmux|git-shell)$/.test(line));
  } catch {
    return [];
  }
}

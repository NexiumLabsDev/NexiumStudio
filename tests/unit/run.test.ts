import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileTarget } from '../../src/main/run/fileRunner';
import { findRunTargets } from '../../src/main/run/projectRunner';
import { quote } from '../../src/main/run/quote';
import { project } from './project';

describe('quote', () => {
  it('leaves simple values alone', () => {
    expect(quote('src/index.js', 'linux')).toBe('src/index.js');
  });

  it('neutralises shell syntax', () => {
    expect(quote("it's; rm -rf ~", 'linux')).toBe("'it'\\''s; rm -rf ~'");
    expect(quote('a & b', 'win32')).toBe('"a & b"');
  });
});

describe('run targets', () => {
  it('finds scripts and picks the package manager from the lock file', async () => {
    const root = await project({
      'package.json': JSON.stringify({ scripts: { lint: 'x', dev: 'y' } }),
      'pnpm-lock.yaml': '',
    });
    const targets = await findRunTargets(root, null);
    expect(targets.map((target) => target.command)).toEqual([
      'pnpm run dev',
      'pnpm run lint',
      'pnpm install',
    ]);
  });

  it('reads custom tasks and ignores folders outside the project', async () => {
    const root = await project({
      '.nexium/tasks.json': JSON.stringify({
        tasks: [
          { name: 'ok', command: 'echo ok', cwd: 'sub' },
          { name: 'escape', command: 'echo no', cwd: '../..' },
          { name: 'incomplete' },
        ],
      }),
    });
    const targets = await findRunTargets(root, null);
    expect(targets.map((target) => [target.label, target.cwd])).toEqual([
      ['ok', join(root, 'sub')],
    ]);
  });

  it('detects Make, Cargo and Go projects', async () => {
    const root = await project({
      Makefile: 'VAR := 1\nbuild:\n\techo\n.PHONY: build\nclean: build\n',
      'Cargo.toml': '',
      'go.mod': '',
    });
    const commands = (await findRunTargets(root, null)).map((target) => target.command);
    expect(commands).toContain('cargo run');
    expect(commands).toContain('go run .');
    expect(commands).toContain('make build');
    expect(commands).toContain('make clean');
    expect(commands).not.toContain('make VAR');
  });

  it('runs a script whose path contains spaces', async () => {
    const root = await project({ 'my folder/a b.js': 'process.stdout.write("ran")' });
    const target = fileTarget(join(root, 'my folder', 'a b.js'))!;
    const output = execFileSync(target.command, { cwd: target.cwd, shell: true });
    expect(output.toString()).toBe('ran');
  });

  it('has no runner for plain text', () => {
    expect(fileTarget('notes.txt')).toBeNull();
  });
});

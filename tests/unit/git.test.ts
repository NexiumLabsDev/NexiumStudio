import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { delimiter, dirname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as git from '../../src/main/git/git';
import { parseStatus } from '../../src/main/git/parseStatus';
import { which } from '../../src/main/util/which';
import { project } from './project';

// Machines without Git use the copy that ships with the dugite dev dependency.
beforeAll(() => {
  if (which('git')) return;
  const require = createRequire(import.meta.url);
  const root = join(dirname(require.resolve('dugite/package.json')), 'git');
  const bin = join(root, process.platform === 'win32' ? 'cmd' : 'bin');
  process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;
});

async function repository(files: Record<string, string>) {
  const root = await project(files);
  const run = (...args: string[]) => execFileSync(which('git')!, args, { cwd: root });
  run('init', '-q', '-b', 'main');
  run('config', 'user.name', 'Test');
  run('config', 'user.email', 'test@example.com');
  run('config', 'core.autocrlf', 'false');
  return { root, run };
}

async function repoStatus(root: string) {
  const status = await git.status(root);
  if (status.state !== 'repo') throw new Error(status.state);
  return status;
}

describe('parseStatus', () => {
  it('reads branch details and renames', () => {
    const output = [
      '# branch.oid abc',
      '# branch.head main',
      '# branch.upstream origin/main',
      '# branch.ab +2 -1',
      '2 R. N... 100644 100644 100644 aaa bbb R100 new name.txt',
      'old name.txt',
      '? untracked file',
      '',
    ].join('\0');

    expect(parseStatus(output)).toMatchObject({
      branch: 'main',
      upstream: 'origin/main',
      ahead: 2,
      behind: 1,
      staged: [{ relativePath: 'new name.txt', originalPath: 'old name.txt', status: 'renamed' }],
      unstaged: [{ relativePath: 'untracked file', status: 'untracked' }],
    });
  });
});

describe('git', () => {
  it('detects a folder without a repository', async () => {
    expect(await git.status(await project())).toEqual({ state: 'no-repo' });
  });

  it('stages, unstages and commits, including before the first commit', async () => {
    const { root } = await repository({ '[id].js': 'a', 'b c.txt': 'b' });
    const file = join(root, '[id].js');

    await git.stage(root, [file]);
    expect((await repoStatus(root)).staged.map((change) => change.relativePath)).toEqual([
      '[id].js',
    ]);
    await git.unstage(root, [file]);
    expect((await repoStatus(root)).staged).toEqual([]);

    await git.stage(root, [file, join(root, 'b c.txt')]);
    await git.commit(root, 'first');
    const status = await repoStatus(root);
    expect(status.hasCommits).toBe(true);
    expect([...status.staged, ...status.unstaged]).toEqual([]);
  });

  it('produces diffs and restores files', async () => {
    const { root } = await repository({ 'a.txt': 'before\n' });
    const file = join(root, 'a.txt');
    await git.stage(root, [file]);
    await git.commit(root, 'first');
    await writeFile(file, 'after\n');

    expect(await git.diff(root, file, false)).toEqual({
      original: 'before\n',
      modified: 'after\n',
    });
    await git.restore(root, [file]);
    expect((await repoStatus(root)).unstaged).toEqual([]);
  });

  it('creates and switches branches', async () => {
    const { root } = await repository({ 'a.txt': 'a' });
    await git.stage(root, [join(root, 'a.txt')]);
    await git.commit(root, 'first');
    await git.createBranch(root, 'feature');
    expect((await repoStatus(root)).branch).toBe('feature');
    await git.checkout(root, 'main');
    expect(await git.branches(root)).toEqual(['feature', 'main']);
    await expect(git.checkout(root, '--force')).rejects.toThrow('not a valid branch');
  });
});

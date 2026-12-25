import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import type { GitChange, GitDiff, GitStatus } from '../../shared/types';
import { decode } from '../files/encoding';
import { which } from '../util/which';
import { parseStatus, type ParsedChange } from './parseStatus';

class GitMissingError extends Error {}

function git(cwd: string, args: string[]): Promise<string> {
  const binary = which('git');
  if (!binary) return Promise.reject(new GitMissingError('Git is not installed or not on PATH.'));

  return new Promise((resolvePromise, reject) => {
    execFile(
      binary,
      // fsmonitor is disabled so that opening a repository never runs its hooks.
      ['-c', 'core.fsmonitor=false', '-c', 'core.quotepath=false', '--literal-pathspecs', ...args],
      {
        cwd,
        maxBuffer: 64 * 1024 * 1024,
        windowsHide: true,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' },
      },
      (error, stdout, stderr) => {
        if (error) reject(new Error(stderr.trim() || stdout.trim() || error.message));
        else resolvePromise(stdout);
      },
    );
  });
}

async function repositoryRoot(folder: string): Promise<string> {
  return resolve((await git(folder, ['rev-parse', '--show-toplevel'])).trim());
}

export async function status(folder: string): Promise<GitStatus> {
  let root: string;
  try {
    root = await repositoryRoot(folder);
  } catch (error) {
    if (error instanceof GitMissingError) return { state: 'no-git' };
    if (/not a git repository/i.test((error as Error).message)) return { state: 'no-repo' };
    throw error;
  }

  const output = await git(root, [
    'status',
    '--porcelain=v2',
    '--branch',
    '--untracked-files=all',
    '-z',
  ]);
  const parsed = parseStatus(output);
  const toChange = (change: ParsedChange): GitChange => ({
    ...change,
    path: join(root, change.relativePath),
  });

  return {
    state: 'repo',
    root,
    ...parsed,
    staged: parsed.staged.map(toChange),
    unstaged: parsed.unstaged.map(toChange),
  };
}

export async function diff(folder: string, path: string, staged: boolean): Promise<GitDiff> {
  const root = await repositoryRoot(folder);
  const file = toRelative(root, path);
  const show = (spec: string) => git(root, ['show', spec]).catch(() => '');

  if (staged) {
    return { original: await show(`HEAD:${file}`), modified: await show(`:${file}`) };
  }
  const buffer = await readFile(path).catch(() => null);
  return {
    original: await show(`:${file}`),
    modified: (buffer && decode(buffer)?.content) || '',
  };
}

export async function stage(folder: string, paths: string[]): Promise<void> {
  const root = await repositoryRoot(folder);
  await git(root, ['add', '-A', '--', ...paths.map((path) => toRelative(root, path))]);
}

export async function unstage(folder: string, paths: string[]): Promise<void> {
  const root = await repositoryRoot(folder);
  const files = paths.map((path) => toRelative(root, path));
  const hasCommits = await git(root, ['rev-parse', '--verify', '-q', 'HEAD']).then(
    () => true,
    () => false,
  );
  await git(
    root,
    hasCommits
      ? ['restore', '--staged', '--', ...files]
      : ['rm', '--cached', '-r', '-q', '--', ...files],
  );
}

/** Restores tracked files from the index. Untracked files are handled by the caller. */
export async function restore(folder: string, paths: string[]): Promise<void> {
  const root = await repositoryRoot(folder);
  await git(root, ['restore', '--worktree', '--', ...paths.map((path) => toRelative(root, path))]);
}

export async function untracked(folder: string, paths: string[]): Promise<Set<string>> {
  const current = await status(folder);
  if (current.state !== 'repo') return new Set();
  const wanted = new Set(paths.map((path) => resolve(path)));
  return new Set(
    current.unstaged
      .filter((change) => change.status === 'untracked' && wanted.has(resolve(change.path)))
      .map((change) => change.path),
  );
}

export async function commit(folder: string, message: string): Promise<void> {
  await git(folder, ['commit', '-m', message]);
}

export async function branches(folder: string): Promise<string[]> {
  const output = await git(folder, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']);
  return output.split('\n').filter(Boolean);
}

export async function checkout(folder: string, branch: string): Promise<void> {
  await git(folder, ['switch', checkBranchName(branch)]);
}

export async function createBranch(folder: string, branch: string): Promise<void> {
  await git(folder, ['switch', '-c', checkBranchName(branch)]);
}

export async function init(folder: string): Promise<void> {
  await git(folder, ['init']);
}

export async function pull(folder: string): Promise<string> {
  return (await git(folder, ['pull', '--no-edit'])).trim();
}

export async function push(folder: string): Promise<string> {
  const current = await status(folder);
  if (current.state !== 'repo') throw new Error('This folder is not a Git repository.');
  const args = current.upstream ? ['push'] : ['push', '-u', 'origin', current.branch];
  return (await git(folder, args)).trim();
}

function toRelative(root: string, path: string): string {
  return relative(root, path).replaceAll('\\', '/');
}

function checkBranchName(name: string): string {
  const branch = name.trim();
  if (!branch || branch.startsWith('-')) throw new Error('That is not a valid branch name.');
  return branch;
}

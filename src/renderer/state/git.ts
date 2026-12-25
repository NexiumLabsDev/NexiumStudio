import { create } from 'zustand';
import type { ChangeStatus, GitStatus } from '../../shared/types';
import { invoke } from '../lib/bridge';
import { useWorkspace } from './workspace';

interface GitState {
  status: GitStatus | null;
  /** A command that talks to a remote or changes history is running. */
  busy: boolean;
}

export const useGit = create<GitState>(() => ({ status: null, busy: false }));

let timer: ReturnType<typeof setTimeout> | undefined;
let request = 0;

export function scheduleGitRefresh(delay = 300): void {
  clearTimeout(timer);
  timer = setTimeout(() => void refreshGit(), delay);
}

export async function refreshGit(): Promise<void> {
  const { root } = useWorkspace.getState();
  const current = ++request;
  if (!root) {
    useGit.setState({ status: null });
    return;
  }
  const status = await invoke('git:status', root).catch(() => null);
  if (current === request) useGit.setState({ status });
}

/** Status of each changed file, for colouring the explorer and tabs. */
export function changedFiles(status: GitStatus | null): Map<string, ChangeStatus> {
  const files = new Map<string, ChangeStatus>();
  if (status?.state !== 'repo') return files;
  for (const change of [...status.staged, ...status.unstaged]) {
    files.set(change.path, change.status);
  }
  return files;
}

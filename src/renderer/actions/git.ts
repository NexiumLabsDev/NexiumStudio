import { invoke } from '../lib/bridge';
import { refreshGit, useGit } from '../state/git';
import { notify, pick, prompt, reportError } from '../state/overlay';
import { refreshTree, useWorkspace } from '../state/workspace';

/** Runs a Git operation and refreshes afterwards, whether or not it worked. */
export async function gitAction(
  operation: (root: string) => Promise<unknown>,
  success?: string,
): Promise<boolean> {
  const { root } = useWorkspace.getState();
  if (!root) return false;
  useGit.setState({ busy: true });
  try {
    await operation(root);
    if (success) notify(success, 'success');
    return true;
  } catch (error) {
    reportError(error);
    return false;
  } finally {
    // Stay busy until the view shows the result, so it cannot act on stale state.
    await refreshGit();
    useGit.setState({ busy: false });
  }
}

export const pull = () => gitAction((root) => invoke('git:pull', root), 'Pulled latest changes.');
export const push = () => gitAction((root) => invoke('git:push', root), 'Pushed to remote.');

export async function switchBranch(): Promise<void> {
  const { root } = useWorkspace.getState();
  const status = useGit.getState().status;
  if (!root || status?.state !== 'repo') return;

  const branches = await invoke('git:branches', root).catch(() => []);
  const create = '\0new';
  const choice = await pick('Switch to a branch', [
    { id: create, label: 'Create new branch…' },
    ...branches.map((name) => ({
      id: name,
      label: name,
      hint: name === status.branch ? 'current' : undefined,
    })),
  ]);
  if (!choice || choice === status.branch) return;

  if (choice === create) {
    const name = await prompt('New branch name', { action: 'Create' });
    if (name) await gitAction((folder) => invoke('git:createBranch', folder, name));
  } else {
    await gitAction((folder) => invoke('git:checkout', folder, choice));
    await refreshTree();
  }
}

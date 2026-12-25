/** Whether a newer version exists, and whether this window is showing the notice. */
import { create } from 'zustand';
import type { UpdateState } from '../../shared/types';
import { invoke, on } from '../lib/bridge';
import { notify, reportError } from './overlay';

interface UpdateStore {
  update: UpdateState | null;
  /** The version whose notice was closed with "Later". */
  dismissed: string | null;
}

export const useUpdate = create<UpdateStore>(() => ({ update: null, dismissed: null }));

export function listenToUpdates(): () => void {
  const stop = on('update:changed', (update) => useUpdate.setState({ update }));
  // A window opened after the check still needs to hear about it.
  void invoke('update:state').then((update) => useUpdate.setState({ update }));
  return stop;
}

export function showUpdateNotice(): void {
  useUpdate.setState({ dismissed: null });
}

export async function checkForUpdates(): Promise<void> {
  showUpdateNotice();
  const update = await invoke('update:check');
  useUpdate.setState({ update });
  if (!update) notify('Nexium Studio is up to date.', 'success');
}

/** Installs where possible, and otherwise opens the download page. */
export function applyUpdate(): void {
  const { update } = useUpdate.getState();
  if (!update) return;
  const action = update.canInstall
    ? invoke('update:install')
    : invoke('app:openExternal', update.page);
  void action.catch(reportError);
}

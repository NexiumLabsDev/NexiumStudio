import type { RunTarget } from '../../shared/types';
import { invoke } from '../lib/bridge';
import { isUntitled } from '../lib/paths';
import { activeTab } from '../state/editors';
import { showView } from '../state/layout';
import { notify, pick } from '../state/overlay';
import { runTask, useTerminals } from '../state/terminals';
import { useWorkspace } from '../state/workspace';
import { saveAll } from './files';

function activeFile(): string | null {
  const tab = activeTab();
  return tab?.path && !isUntitled(tab.path) ? tab.path : null;
}

export function findTargets(): Promise<RunTarget[]> {
  return invoke('run:targets', useWorkspace.getState().root, activeFile());
}

export async function start(target: RunTarget): Promise<void> {
  // Running saves your files, but never interrupts with a Save As dialog.
  await saveAll({ untitled: false });
  await runTask(target);
}

/** Repeats the last task, or asks which one to run the first time. */
export async function runProject(): Promise<void> {
  const targets = await findTargets();
  const { lastTarget } = useTerminals.getState();
  const { root } = useWorkspace.getState();
  const repeat =
    lastTarget &&
    lastTarget.group !== 'Current file' &&
    targets.find((target) => target.id === lastTarget.id && lastTarget.cwd.startsWith(root ?? ''));
  if (repeat) return start(repeat);

  if (targets.length === 0) {
    notify('Nothing to run here. Open a project or a script file.');
    showView('run');
    return;
  }
  if (targets.length === 1) return start(targets[0]!);

  const choice = await pick(
    'Choose what to run',
    targets.map((target) => ({
      id: target.id,
      label: target.label,
      detail: target.command,
      hint: target.group,
    })),
  );
  const target = targets.find((item) => item.id === choice);
  if (target) await start(target);
}

export async function runCurrentFile(): Promise<void> {
  await saveAll({ untitled: false });
  const target = (await findTargets()).find((item) => item.group === 'Current file');
  if (target) await runTask(target);
  else notify('This file type cannot be run directly.');
}

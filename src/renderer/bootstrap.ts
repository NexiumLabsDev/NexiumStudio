/** Connects the stores to the main process and to each other. */
import { commandInfo, type CommandId } from '../shared/commands';
import type { PresenceContext } from '../shared/types';
import * as files from './actions/files';
import { runCommand } from './commands/handlers';
import { installKeybindings } from './commands/keybindings';
import { applyIndentation, dirtyPaths, syncWithDisk, useDocuments } from './editor/documents';
import { invoke, on } from './lib/bridge';
import { basename, dirname, isUntitled, join } from './lib/paths';
import { activeTab, allTabs, useEditors, type TabKind } from './state/editors';
import { scheduleGitRefresh, useGit } from './state/git';
import { reportError } from './state/overlay';
import { useSettings } from './state/settings';
import { listenToTerminals } from './state/terminals';
import { keepThemeCurrent } from './state/theme';
import { listenToUpdates } from './state/update';
import { loadDirectory, refreshTree, useWorkspace } from './state/workspace';

export function start(): () => void {
  const disposers = [
    keepThemeCurrent(),
    installKeybindings(),
    listenToTerminals(),
    listenToUpdates(),
    listenToMain(),
    keepWatchesCurrent(),
    keepSessionSaved(),
    keepTitleCurrent(),
    keepPresenceCurrent(),
    acceptDroppedFiles(),
    refreshOnFocus(),
  ];
  void boot().catch(reportError);
  return () => disposers.forEach((dispose) => dispose());
}

async function boot(): Promise<void> {
  const info = await invoke('app:boot');
  useSettings.setState(info.settings);
  useWorkspace.setState({ recent: info.recent });

  if (info.openPath) await files.openTarget(info.openPath);
  if (allTabs().length === 0) files.openPage('welcome');
}

function listenToMain(): () => void {
  const stops = [
    on('menu:command', ({ command }) => {
      if (command in commandInfo) runCommand(command as CommandId);
    }),
    on('app:open', (target) => void files.openTarget(target)),
    on('settings:changed', (settings) => {
      useSettings.setState(settings);
      applyIndentation();
    }),
    on('fs:changed', ({ directory }) => handleChange(directory)),
    on('window:close-request', () => void handleClose()),
  ];
  return () => stops.forEach((stop) => stop());
}

function handleChange(directory: string): void {
  if (useWorkspace.getState().children[directory]) void loadDirectory(directory);
  for (const path of Object.keys(useDocuments.getState().byPath)) {
    if (!isUntitled(path) && dirname(path) === directory) void syncWithDisk(path);
  }
  scheduleGitRefresh();
}

let closing = false;

async function handleClose(): Promise<void> {
  if (closing) return;
  closing = true;
  try {
    const proceed = await files.confirmUnsaved(dirtyPaths());
    if (proceed) await files.saveSession();
    await invoke('window:confirmClose', proceed);
  } finally {
    closing = false;
  }
}

/** Tells the main process which directories the UI depends on. */
function keepWatchesCurrent(): () => void {
  let previous = '';
  let timer: ReturnType<typeof setTimeout>;

  const update = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const { root, expanded } = useWorkspace.getState();
      const git = useGit.getState().status;
      const directories = new Set<string>(expanded);
      if (root) directories.add(root);
      // Commits and checkouts made elsewhere show up here.
      if (git?.state === 'repo') directories.add(join(git.root, '.git'));
      for (const path of Object.keys(useDocuments.getState().byPath)) {
        if (!isUntitled(path)) directories.add(dirname(path));
      }
      const list = [...directories].sort();
      const key = list.join('\n');
      if (key === previous) return;
      previous = key;
      void invoke('workspace:watch', list);
    }, 100);
  };

  const stops = [
    useWorkspace.subscribe(update),
    useDocuments.subscribe(update),
    useGit.subscribe(update),
  ];
  return () => stops.forEach((stop) => stop());
}

function keepSessionSaved(): () => void {
  let timer: ReturnType<typeof setTimeout>;
  let previous = '';
  const update = () => {
    const key = JSON.stringify([
      useEditors
        .getState()
        .groups.map((group) => [group.activeId, group.tabs.map((tab) => tab.id)]),
      [...useWorkspace.getState().expanded],
    ]);
    if (key === previous) return;
    previous = key;
    clearTimeout(timer);
    timer = setTimeout(() => void files.saveSession(), 800);
  };
  const stops = [useEditors.subscribe(update), useWorkspace.subscribe(update)];
  return () => {
    clearTimeout(timer);
    stops.forEach((stop) => stop());
  };
}

function keepTitleCurrent(): () => void {
  const update = () => {
    const { root } = useWorkspace.getState();
    document.title = root ? `${basename(root)} - Nexium Studio` : 'Nexium Studio';
  };
  update();
  return useWorkspace.subscribe(update);
}

const ACTIONS: Partial<Record<TabKind, PresenceContext['action']>> = {
  file: 'editing',
  image: 'viewing',
  preview: 'previewing',
  diff: 'reviewing',
};

/** Tells the main process what to show as the Discord status. */
function keepPresenceCurrent(): () => void {
  let previous = '';
  let timer: ReturnType<typeof setTimeout>;

  const update = () => {
    clearTimeout(timer);
    // Waits for the tabs to settle, for instance while a session is restored.
    timer = setTimeout(() => {
      const { root } = useWorkspace.getState();
      const tab = activeTab();
      const action = tab && ACTIONS[tab.kind];
      const context: PresenceContext = {
        folder: root ? basename(root) : null,
        file: action && tab.path ? basename(tab.path) : null,
        action: action ?? 'editing',
      };
      const key = JSON.stringify(context);
      if (key === previous) return;
      previous = key;
      void invoke('presence:update', context);
    }, 500);
  };

  update();
  const stops = [useEditors.subscribe(update), useWorkspace.subscribe(update)];
  return () => {
    clearTimeout(timer);
    stops.forEach((stop) => stop());
  };
}

function acceptDroppedFiles(): () => void {
  const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files');
  const over = (event: DragEvent) => {
    if (hasFiles(event)) event.preventDefault();
  };
  const drop = async (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const paths = [...event.dataTransfer!.files].map((file) => window.nexium.getPathForFile(file));
    for (const path of paths.filter(Boolean)) {
      const target = await invoke('fs:stat', path);
      if (target) await files.openTarget(target);
    }
  };
  window.addEventListener('dragover', over, true);
  window.addEventListener('drop', drop, true);
  return () => {
    window.removeEventListener('dragover', over, true);
    window.removeEventListener('drop', drop, true);
  };
}

function refreshOnFocus(): () => void {
  const focus = () => {
    void refreshTree();
    scheduleGitRefresh(100);
    for (const path of Object.keys(useDocuments.getState().byPath)) void syncWithDisk(path);
  };
  window.addEventListener('focus', focus);
  return () => window.removeEventListener('focus', focus);
}

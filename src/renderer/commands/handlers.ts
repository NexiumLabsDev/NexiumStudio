/** What each command in `shared/commands` does. */
import type { CommandId } from '../../shared/commands';
import { themes } from '../../shared/themes';
import * as files from '../actions/files';
import { pull, push, switchBranch } from '../actions/git';
import { runCurrentFile, runProject } from '../actions/run';
import { activeEditor, runEditorAction } from '../editor/instances';
import { invoke } from '../lib/bridge';
import { isMarkdown } from '../lib/paths';
import {
  activateTab,
  activeGroup,
  activeTab,
  makeTab,
  openTab,
  splitEditor,
} from '../state/editors';
import { refreshGit } from '../state/git';
import { showPanel, showView, useLayout } from '../state/layout';
import { notify, openPalette, pick, reportError } from '../state/overlay';
import { updateSettings, useSettings } from '../state/settings';
import { useWorkspace } from '../state/workspace';
import {
  closeTerminal,
  getTerminalView,
  openTerminal,
  stopTask,
  useTerminals,
} from '../state/terminals';
import { saveAsTemplate } from '../state/templates';
import { checkForUpdates } from '../state/update';

function toggleTerminal(): void {
  const { panelVisible, panelTab } = useLayout.getState();
  if (panelVisible && panelTab === 'terminal') {
    useLayout.setState({ panelVisible: false });
    activeEditor()?.focus();
    return;
  }
  showPanel('terminal');
  const { sessions, activeId } = useTerminals.getState();
  if (sessions.length === 0) void openTerminal();
  else requestAnimationFrame(() => getTerminalView(activeId!)?.terminal.focus());
}

function cycleTab(step: number): void {
  const { id, tabs, activeId } = activeGroup();
  if (tabs.length === 0) return;
  const index = tabs.findIndex((tab) => tab.id === activeId);
  activateTab(id, tabs[(index + step + tabs.length) % tabs.length]!.id);
}

function markdownPreview(): void {
  const tab = activeTab();
  if (tab?.kind !== 'file' || !isMarkdown(tab.path!)) {
    notify('Open a Markdown file to preview it.');
    return;
  }
  const source = activeGroup().id;
  splitEditor();
  const target = activeGroup();
  openTab(makeTab('preview', tab.path), { groupId: target.id });
  void files.closeTab(target.id, tab);
  activateTab(source, tab.id);
}

async function selectShell(): Promise<void> {
  const shells = await invoke('terminal:shells');
  const current = useSettings.getState().defaultShell;
  const choice = await pick(
    'Choose the default shell',
    shells.map((shell) => ({
      id: shell.id,
      label: shell.name,
      detail: shell.path,
      hint: shell.id === current ? 'default' : undefined,
    })),
  );
  if (!choice) return;
  updateSettings({ defaultShell: choice });
  await openTerminal({ shellId: choice });
}

async function selectTheme(): Promise<void> {
  const current = useSettings.getState().theme;
  const choice = await pick(
    'Choose a color theme',
    themes.map((theme) => ({
      id: theme.id,
      label: theme.name,
      detail: theme.mode,
      hint: theme.id === current ? 'current' : undefined,
    })),
  );
  if (choice) updateSettings({ theme: choice });
}

async function saveFolderAsTemplate(): Promise<void> {
  const { root } = useWorkspace.getState();
  if (root) await saveAsTemplate(root);
  else notify('Open the folder you want to save as a template first.');
}

/** Cut, copy and paste from a menu act on whatever had focus. */
function clipboard(command: 'cut' | 'copy' | 'paste'): void {
  const editor = activeEditor();
  if (!editor) return void document.execCommand(command);
  editor.focus();
  editor.trigger(
    'menu',
    `editor.action.clipboard${command[0]!.toUpperCase()}${command.slice(1)}Action`,
    null,
  );
}

export const handlers: Record<CommandId, () => unknown> = {
  'file.new': files.newFile,
  'file.newProject': () => files.openPage('templates'),
  'file.saveTemplate': saveFolderAsTemplate,
  'file.open': files.chooseFile,
  'file.openFolder': files.chooseFolder,
  'file.clone': files.cloneRepository,
  'file.save': files.saveActive,
  'file.saveAs': files.saveActiveAs,
  'file.saveAll': () => files.saveAll(),
  'file.revert': files.revertActive,
  'file.closeTab': files.closeActiveTab,
  'file.closeAll': files.closeAllTabs,
  'file.closeFolder': files.closeFolderForGood,
  'window.new': () => invoke('window:new'),
  'window.close': () => invoke('window:close'),
  'app.quit': () => invoke('window:quit'),

  'edit.undo': () => runEditorAction('undo'),
  'edit.redo': () => runEditorAction('redo'),
  'edit.cut': () => clipboard('cut'),
  'edit.copy': () => clipboard('copy'),
  'edit.paste': () => clipboard('paste'),
  'edit.selectAll': () => runEditorAction('editor.action.selectAll'),
  'edit.find': () => runEditorAction('actions.find'),
  'edit.replace': () => runEditorAction('editor.action.startFindReplaceAction'),
  'edit.toggleComment': () => runEditorAction('editor.action.commentLine'),
  'edit.format': () => runEditorAction('editor.action.formatDocument'),
  'edit.findInFiles': () => showView('search'),

  'view.commandPalette': () => openPalette('commands'),
  'view.explorer': () => showView('explorer'),
  'view.search': () => showView('search'),
  'view.git': () => showView('git'),
  'view.run': () => showView('run'),
  'view.problems': () => showPanel('problems'),
  'view.toggleSidebar': () =>
    useLayout.setState((state) => ({ sidebarVisible: !state.sidebarVisible })),
  'view.togglePanel': () => {
    const { panelVisible, panelTab } = useLayout.getState();
    if (!panelVisible && panelTab === 'terminal') toggleTerminal();
    else useLayout.setState({ panelVisible: !panelVisible });
  },
  'view.splitEditor': splitEditor,
  'view.markdownPreview': markdownPreview,
  'view.wordWrap': () => updateSettings({ wordWrap: !useSettings.getState().wordWrap }),
  'view.minimap': () => updateSettings({ minimap: !useSettings.getState().minimap }),
  'view.zoomIn': () => window.nexium.zoom(0.5),
  'view.zoomOut': () => window.nexium.zoom(-0.5),
  'view.zoomReset': () => window.nexium.zoom(0),
  'view.fullScreen': () => invoke('window:fullscreen'),
  'view.theme': selectTheme,
  'view.devTools': () => invoke('window:devtools'),

  'go.file': () => openPalette('files'),
  'go.line': () => runEditorAction('editor.action.gotoLine'),
  'go.symbol': () => runEditorAction('editor.action.quickOutline'),
  'go.definition': () => runEditorAction('editor.action.revealDefinition'),
  'go.nextTab': () => cycleTab(1),
  'go.previousTab': () => cycleTab(-1),

  'run.project': runProject,
  'run.file': runCurrentFile,
  'run.stop': stopTask,

  'terminal.new': () => openTerminal(),
  'terminal.toggle': toggleTerminal,
  'terminal.clear': () => {
    const { activeId } = useTerminals.getState();
    if (activeId !== null) getTerminalView(activeId)?.terminal.clear();
  },
  'terminal.kill': () => {
    const { activeId } = useTerminals.getState();
    if (activeId !== null) closeTerminal(activeId);
  },
  'terminal.selectShell': selectShell,

  'git.refresh': refreshGit,
  'git.checkout': switchBranch,
  'git.pull': pull,
  'git.push': push,

  'help.settings': () => files.openPage('settings'),
  'help.shortcuts': () => files.openPage('shortcuts'),
  'help.welcome': () => files.openPage('welcome'),
  'help.website': () => invoke('app:openExternal', 'https://nexiumlabs.lol'),
  'help.checkUpdates': checkForUpdates,
};

export function runCommand(id: CommandId): void {
  try {
    void Promise.resolve(handlers[id]()).catch(reportError);
  } catch (error) {
    reportError(error);
  }
}

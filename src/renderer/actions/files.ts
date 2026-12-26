/** Everything that opens, saves or closes files and folders. */
import type { OpenTarget, Session } from '../../shared/types';
import {
  createUntitled,
  dirtyPaths,
  disposeDocument,
  getDocument,
  moveDocument,
  openDocument,
  revertDocument,
  writeDocument,
} from '../editor/documents';
import { activeEditor, runEditorAction } from '../editor/instances';
import { invoke } from '../lib/bridge';
import { basename, dirname, isImage, isUntitled, isWithin, join, untitledPath } from '../lib/paths';
import {
  activateTab,
  activeGroup,
  activeTab,
  allTabs,
  makeTab,
  openTab,
  removeTab,
  resetEditors,
  retargetTabs,
  useEditors,
  type Tab,
} from '../state/editors';
import { refreshGit, scheduleGitRefresh } from '../state/git';
import { ask, confirm, notify, prompt, reportError } from '../state/overlay';
import { useSettings } from '../state/settings';
import { closeAllTerminals, runTask } from '../state/terminals';
import { loadDirectory, setExpanded, useWorkspace } from '../state/workspace';

export function openFile(
  path: string,
  options: { transient?: boolean; line?: number; column?: number; length?: number } = {},
): void {
  const kind = isImage(path) ? 'image' : 'file';
  if (kind === 'file') void openDocument(path);
  openTab(makeTab(kind, path), { transient: options.transient });
  if (options.line) {
    useEditors.setState({
      reveal: {
        path,
        line: options.line,
        column: options.column ?? 1,
        length: options.length ?? 0,
        token: Date.now(),
      },
    });
  }
}

export function openPage(kind: 'welcome' | 'settings' | 'shortcuts' | 'templates'): void {
  openTab(makeTab(kind));
}

export function openDiff(path: string, staged: boolean): void {
  openTab(makeTab('diff', path, staged), { transient: true });
}

export function newFile(): void {
  const used = new Set(allTabs().map((tab) => tab.path));
  let index = 1;
  while (used.has(untitledPath(index))) index++;
  const path = untitledPath(index);
  createUntitled(path);
  openTab(makeTab('file', path));
}

export async function chooseFile(): Promise<void> {
  const paths = await invoke('dialog:openFile');
  for (const path of paths) openFile(path);
}

export async function chooseFolder(): Promise<void> {
  const path = await invoke('dialog:openFolder');
  if (path) await openFolder(path);
}

export async function openFolder(path: string): Promise<void> {
  if (useWorkspace.getState().root === path) return;
  if (!(await invoke('fs:stat', path))) {
    notify(`${path} no longer exists.`, 'error');
    return;
  }
  if (!(await closeFolder())) return;

  const session = useSettings.getState().restoreSession
    ? await invoke('workspace:loadSession', path)
    : null;
  useWorkspace.setState({ root: path, expanded: new Set(), children: {}, selected: null });
  await loadDirectory(path);
  const recent = await invoke('workspace:opened', path);
  useWorkspace.setState({ recent });
  if (session) await restoreSession(session);
  await refreshGit();
}

/** Returns false when the user cancels because of unsaved work. */
export async function closeFolder(): Promise<boolean> {
  if (!(await confirmUnsaved(dirtyPaths()))) return false;
  await saveSession();
  disposeAllDocuments();
  closeAllTerminals();
  resetEditors();
  useWorkspace.setState({ root: null, expanded: new Set(), children: {}, selected: null });
  await refreshGit();
  return true;
}

export async function closeFolderForGood(): Promise<void> {
  if (await closeFolder()) await invoke('workspace:closed');
}

export async function openTarget(target: OpenTarget): Promise<void> {
  if (target.kind === 'directory') await openFolder(target.path);
  else openFile(target.path);
}

export async function saveSession(): Promise<void> {
  const { root, expanded } = useWorkspace.getState();
  if (!root) return;
  const session: Session = {
    groups: useEditors.getState().groups.map((group) => {
      const files = group.tabs.filter(
        (tab) => (tab.kind === 'file' || tab.kind === 'image') && !isUntitled(tab.path!),
      );
      const active = group.tabs.find((tab) => tab.id === group.activeId);
      return { files: files.map((tab) => tab.path!), active: active?.path ?? null };
    }),
    expanded: [...expanded],
  };
  await invoke('workspace:saveSession', root, session).catch(reportError);
}

async function restoreSession(session: Session): Promise<void> {
  await Promise.all(session.expanded.map((directory) => setExpanded(directory, true)));
  for (const [index, group] of session.groups.entries()) {
    const found = await Promise.all(group.files.map((path) => invoke('fs:stat', path)));
    const files = group.files.filter((_, i) => found[i]?.kind === 'file');
    if (files.length === 0) continue;

    if (index > 0 && activeGroup().tabs.length > 0) {
      const previous = useEditors.getState().groups;
      const id = Math.max(...previous.map((item) => item.id)) + 1;
      useEditors.setState({
        groups: [...previous, { id, tabs: [], activeId: null }],
        activeGroup: id,
      });
    }
    for (const path of files) openFile(path);
    const active = activeGroup().tabs.find((tab) => tab.path === group.active);
    if (active) activateTab(activeGroup().id, active.id);
  }
}

/** Disposes models that no tab refers to any more. */
function releaseDocument(path: string | undefined): void {
  if (!path || allTabs().some((tab) => tab.path === path)) return;
  disposeDocument(path);
}

function disposeAllDocuments(): void {
  for (const tab of allTabs()) {
    if (tab.path) disposeDocument(tab.path);
  }
}

/** Asks what to do with unsaved files. Returns false to abort. */
export async function confirmUnsaved(paths: string[]): Promise<boolean> {
  if (paths.length === 0) return true;
  const names = paths.map(basename).join(', ');
  const choice = await ask(
    paths.length === 1 ? `Save changes to ${names}?` : `Save changes to ${paths.length} files?`,
    paths.length === 1 ? 'Your changes will be lost if you do not save them.' : names,
    [
      { label: "Don't Save", value: 'discard', kind: 'danger' },
      { label: 'Cancel', value: 'cancel' },
      { label: paths.length === 1 ? 'Save' : 'Save All', value: 'save', kind: 'primary' },
    ],
  );
  if (choice === 'discard') return true;
  if (choice !== 'save') return false;
  for (const path of paths) {
    if (!(await save(path))) return false;
  }
  return true;
}

export async function closeTab(groupId: number, tab: Tab): Promise<boolean> {
  const sharedElsewhere = allTabs().filter((item) => item.path === tab.path).length > 1;
  if (tab.kind === 'file' && tab.path && !sharedElsewhere && getDocument(tab.path)?.dirty) {
    activateTab(groupId, tab.id);
    if (!(await confirmUnsaved([tab.path]))) return false;
  }
  removeTab(groupId, tab.id);
  releaseDocument(tab.path);
  return true;
}

export async function closeActiveTab(): Promise<void> {
  const tab = activeTab();
  if (tab) await closeTab(activeGroup().id, tab);
}

export async function closeTabs(groupId: number, tabs: Tab[]): Promise<void> {
  for (const tab of tabs) {
    if (!(await closeTab(groupId, tab))) return;
  }
}

export async function closeAllTabs(): Promise<void> {
  for (const group of useEditors.getState().groups) {
    await closeTabs(group.id, group.tabs);
  }
}

export async function save(path: string): Promise<boolean> {
  if (isUntitled(path)) return saveAs(path);
  const doc = getDocument(path);
  if (!doc || doc.status !== 'ready') return true;

  try {
    await formatIfWanted(path);
    let result = await writeDocument(path);
    if (result === 'conflict') {
      const overwrite = await confirm(
        `${basename(path)} changed on disk`,
        'Saving now will replace the newer version with yours.',
        'Overwrite',
        'danger',
      );
      if (!overwrite) return false;
      result = await writeDocument(path, path, true);
    }
    scheduleGitRefresh();
    return result === 'saved';
  } catch (error) {
    reportError(error);
    return false;
  }
}

async function formatIfWanted(path: string): Promise<void> {
  const editor = activeEditor();
  if (useSettings.getState().formatOnSave && activeTab()?.path === path && editor) {
    await runEditorAction('editor.action.formatDocument');
  }
}

export async function saveAs(path: string): Promise<boolean> {
  const { root } = useWorkspace.getState();
  const suggested = isUntitled(path) ? (root ? join(root, basename(path)) : basename(path)) : path;
  const target = await invoke('dialog:saveFile', suggested);
  if (!target) return false;
  if (target === path) return save(path);

  try {
    await writeDocument(path, target);
  } catch (error) {
    reportError(error);
    return false;
  }
  // Swap the tabs over to the new file.
  for (const group of useEditors.getState().groups) {
    for (const tab of group.tabs.filter((item) => item.path === target))
      removeTab(group.id, tab.id);
  }
  disposeDocument(target);
  retargetTabs((current) => (current === path ? target : current));
  disposeDocument(path);
  await openDocument(target);
  await loadDirectory(dirname(target));
  scheduleGitRefresh();
  return true;
}

export async function saveActive(): Promise<void> {
  const tab = activeTab();
  if (tab?.kind === 'file') await save(tab.path!);
}

export async function saveActiveAs(): Promise<void> {
  const tab = activeTab();
  if (tab?.kind === 'file') await saveAs(tab.path!);
}

export async function saveAll(options: { untitled?: boolean } = {}): Promise<void> {
  const { untitled = true } = options;
  for (const path of dirtyPaths().filter((item) => untitled || !isUntitled(item))) {
    if (!(await save(path))) return;
  }
}

export async function revertActive(): Promise<void> {
  const tab = activeTab();
  if (tab?.kind === 'file') await revertDocument(tab.path!).catch(reportError);
}

/** Follows a renamed or moved file or folder in open tabs. */
export function applyRename(from: string, to: string): void {
  const rename = (path: string) => (isWithin(path, from) ? to + path.slice(from.length) : path);
  const affected = allTabs().filter((tab) => tab.path && isWithin(tab.path, from));
  for (const path of new Set(affected.map((tab) => tab.path!))) {
    moveDocument(path, rename(path));
  }
  retargetTabs(rename);
}

export async function deletePath(path: string, isDirectory: boolean): Promise<void> {
  if (useSettings.getState().confirmDelete) {
    const confirmed = await confirm(
      `Delete ${basename(path)}?`,
      isDirectory
        ? 'The folder and everything in it will be moved to the trash.'
        : 'The file will be moved to the trash.',
      'Move to Trash',
      'danger',
    );
    if (!confirmed) return;
  }
  try {
    await invoke('fs:trash', path);
  } catch (error) {
    reportError(error);
    return;
  }
  for (const group of useEditors.getState().groups) {
    for (const tab of group.tabs) {
      if (tab.path && isWithin(tab.path, path)) removeTab(group.id, tab.id);
    }
  }
  for (const open of dirtyPaths()) {
    if (isWithin(open, path)) disposeDocument(open);
  }
  await loadDirectory(dirname(path));
  scheduleGitRefresh();
}

export async function cloneRepository(): Promise<void> {
  const url = await prompt('Clone repository', {
    placeholder: 'https://github.com/owner/project.git',
    action: 'Choose folder',
  });
  if (!url) return;
  if (url.startsWith('-') || /["'`\s$;&|<>]/.test(url)) {
    notify('That does not look like a repository address.', 'error');
    return;
  }
  const parent = await invoke('dialog:openFolder');
  if (!parent) return;

  const name =
    url
      .replace(/\/+$/, '')
      .split(/[/:]/)
      .pop()!
      .replace(/\.git$/, '') || 'repository';
  await runTask({
    id: `clone:${url}`,
    group: 'Git',
    label: `clone ${name}`,
    command: `git clone -- ${url}`,
    cwd: parent,
  });
  notify('Open the cloned folder once the download finishes.');
}

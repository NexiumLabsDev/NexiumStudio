/** Which tabs are open, in which editor group. File contents live in `editor/documents`. */
import { create } from 'zustand';

export type TabKind =
  'file' | 'image' | 'diff' | 'preview' | 'welcome' | 'settings' | 'shortcuts' | 'templates';

export interface Tab {
  id: string;
  kind: TabKind;
  path?: string;
  /** For diff tabs: compare the index with HEAD instead of the working tree. */
  staged?: boolean;
  /** A temporary tab that the next single click replaces. */
  transient?: boolean;
}

export interface Group {
  id: number;
  tabs: Tab[];
  activeId: string | null;
}

interface EditorState {
  groups: Group[];
  activeGroup: number;
  /** A position the next editor showing `path` should jump to. */
  reveal: { path: string; line: number; column: number; length: number; token: number } | null;
}

let nextGroupId = 1;
const emptyGroup = (): Group => ({ id: nextGroupId++, tabs: [], activeId: null });

export const useEditors = create<EditorState>(() => {
  const group = emptyGroup();
  return { groups: [group], activeGroup: group.id, reveal: null };
});

export function makeTab(kind: TabKind, path?: string, staged?: boolean): Tab {
  const suffix = path ? `:${staged ? 'staged:' : ''}${path}` : '';
  return { id: `${kind}${suffix}`, kind, path, staged };
}

export function activeGroup(): Group {
  const { groups, activeGroup: id } = useEditors.getState();
  return groups.find((group) => group.id === id) ?? groups[0]!;
}

export function activeTab(): Tab | null {
  const group = activeGroup();
  return group.tabs.find((tab) => tab.id === group.activeId) ?? null;
}

export function allTabs(): Tab[] {
  return useEditors.getState().groups.flatMap((group) => group.tabs);
}

function updateGroup(id: number, change: (group: Group) => Group): void {
  useEditors.setState((state) => ({
    groups: state.groups.map((group) => (group.id === id ? change(group) : group)),
  }));
}

export function openTab(tab: Tab, options: { transient?: boolean; groupId?: number } = {}): void {
  const groupId = options.groupId ?? activeGroup().id;
  updateGroup(groupId, (group) => {
    const existing = group.tabs.find((item) => item.id === tab.id);
    if (existing) {
      const tabs = options.transient
        ? group.tabs
        : group.tabs.map((item) => (item === existing ? { ...item, transient: false } : item));
      return { ...group, tabs, activeId: tab.id };
    }

    const added = { ...tab, transient: options.transient ?? false };
    const replaced = options.transient ? group.tabs.findIndex((item) => item.transient) : -1;
    let tabs: Tab[];
    if (replaced >= 0) {
      tabs = group.tabs.with(replaced, added);
    } else {
      const active = group.tabs.findIndex((item) => item.id === group.activeId);
      tabs = group.tabs.toSpliced(active + 1, 0, added);
    }
    return { ...group, tabs, activeId: tab.id };
  });
  useEditors.setState({ activeGroup: groupId });
}

/** Keeps a transient tab open, for example once its file has been edited. */
export function pinTabs(path: string): void {
  if (!allTabs().some((tab) => tab.path === path && tab.transient)) return;
  useEditors.setState((state) => ({
    groups: state.groups.map((group) => ({
      ...group,
      tabs: group.tabs.map((tab) => (tab.path === path ? { ...tab, transient: false } : tab)),
    })),
  }));
}

export function activateTab(groupId: number, tabId: string): void {
  updateGroup(groupId, (group) => ({ ...group, activeId: tabId }));
  useEditors.setState({ activeGroup: groupId });
}

export function focusGroup(groupId: number): void {
  if (useEditors.getState().activeGroup !== groupId) useEditors.setState({ activeGroup: groupId });
}

export function removeTab(groupId: number, tabId: string): void {
  updateGroup(groupId, (group) => {
    const index = group.tabs.findIndex((tab) => tab.id === tabId);
    if (index < 0) return group;
    const tabs = group.tabs.toSpliced(index, 1);
    const activeId =
      group.activeId === tabId
        ? (tabs[Math.min(index, tabs.length - 1)]?.id ?? null)
        : group.activeId;
    return { ...group, tabs, activeId };
  });
  collapseEmptyGroups();
}

function collapseEmptyGroups(): void {
  const { groups, activeGroup: id } = useEditors.getState();
  const filled = groups.filter((group) => group.tabs.length > 0);
  const next = filled.length > 0 ? filled : [groups[0]!];
  if (next.length === groups.length) return;
  useEditors.setState({
    groups: next,
    activeGroup: next.some((group) => group.id === id) ? id : next[next.length - 1]!.id,
  });
}

export function moveTab(
  from: { groupId: number; tabId: string },
  to: { groupId: number; index: number },
): void {
  const source = useEditors.getState().groups.find((group) => group.id === from.groupId);
  const tab = source?.tabs.find((item) => item.id === from.tabId);
  if (!source || !tab) return;

  if (from.groupId === to.groupId) {
    const current = source.tabs.indexOf(tab);
    const index = to.index > current ? to.index - 1 : to.index;
    updateGroup(to.groupId, (group) => ({
      ...group,
      tabs: group.tabs.toSpliced(current, 1).toSpliced(index, 0, tab),
      activeId: tab.id,
    }));
    return;
  }

  updateGroup(to.groupId, (group) => {
    const others = group.tabs.filter((item) => item.id !== tab.id);
    return { ...group, tabs: others.toSpliced(to.index, 0, tab), activeId: tab.id };
  });
  useEditors.setState({ activeGroup: to.groupId });
  removeTab(from.groupId, from.tabId);
}

export function splitEditor(): void {
  const current = activeGroup();
  const tab = activeTab();
  if (!tab) return;
  const group = emptyGroup();
  group.tabs = [{ ...tab, transient: false }];
  group.activeId = tab.id;
  useEditors.setState((state) => {
    const index = state.groups.findIndex((item) => item.id === current.id);
    return { groups: state.groups.toSpliced(index + 1, 0, group), activeGroup: group.id };
  });
}

export function resetEditors(): void {
  const group = emptyGroup();
  useEditors.setState({ groups: [group], activeGroup: group.id, reveal: null });
}

/** Points every tab under `from` at its new location after a rename. */
export function retargetTabs(rename: (path: string) => string): void {
  useEditors.setState((state) => ({
    groups: state.groups.map((group) => {
      let activeId = group.activeId;
      const tabs = group.tabs.map((tab) => {
        if (!tab.path) return tab;
        const path = rename(tab.path);
        if (path === tab.path) return tab;
        const next = { ...makeTab(tab.kind, path, tab.staged), transient: tab.transient };
        if (activeId === tab.id) activeId = next.id;
        return next;
      });
      return { ...group, tabs, activeId };
    }),
  }));
}

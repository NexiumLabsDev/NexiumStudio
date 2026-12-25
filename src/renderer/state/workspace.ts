/** The open folder and the parts of its tree that have been loaded. */
import { create } from 'zustand';
import type { DirEntry } from '../../shared/types';
import { invoke } from '../lib/bridge';
import { dirname, isWithin } from '../lib/paths';

interface WorkspaceState {
  root: string | null;
  recent: string[];
  expanded: Set<string>;
  children: Record<string, DirEntry[]>;
  selected: string | null;
}

export const useWorkspace = create<WorkspaceState>(() => ({
  root: null,
  recent: [],
  expanded: new Set(),
  children: {},
  selected: null,
}));

const listings = new Map<string, number>();

export async function loadDirectory(directory: string): Promise<void> {
  const listing = (listings.get(directory) ?? 0) + 1;
  listings.set(directory, listing);
  try {
    const entries = await invoke('workspace:listDirectory', directory);
    // A newer listing was requested while this one was in flight.
    if (listings.get(directory) !== listing) return;
    useWorkspace.setState((state) => ({
      children: { ...state.children, [directory]: entries },
    }));
  } catch {
    // The folder is gone; forget it.
    useWorkspace.setState((state) => {
      const children = { ...state.children };
      delete children[directory];
      const expanded = new Set(state.expanded);
      expanded.delete(directory);
      return { children, expanded };
    });
  }
}

export async function setExpanded(directory: string, open: boolean): Promise<void> {
  useWorkspace.setState((state) => {
    const expanded = new Set(state.expanded);
    if (open) expanded.add(directory);
    else expanded.delete(directory);
    return { expanded };
  });
  if (open) await loadDirectory(directory);
}

export function toggleExpanded(directory: string): void {
  void setExpanded(directory, !useWorkspace.getState().expanded.has(directory));
}

export function collapseAll(): void {
  useWorkspace.setState({ expanded: new Set() });
}

export async function refreshTree(): Promise<void> {
  const { root, expanded } = useWorkspace.getState();
  if (!root) return;
  await Promise.all([root, ...expanded].map(loadDirectory));
}

/** Expands the folders above a file and selects it. */
export async function revealInTree(path: string): Promise<void> {
  const { root } = useWorkspace.getState();
  if (!root || !isWithin(path, root)) return;
  const parents: string[] = [];
  for (let parent = dirname(path); parent !== root && isWithin(parent, root);) {
    parents.unshift(parent);
    parent = dirname(parent);
  }
  for (const parent of parents) await setExpanded(parent, true);
  useWorkspace.setState({ selected: path });
}

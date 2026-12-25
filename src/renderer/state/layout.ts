import { create } from 'zustand';

export type SidebarView = 'explorer' | 'search' | 'git' | 'run';
export type PanelTab = 'terminal' | 'problems';

interface LayoutState {
  sidebar: SidebarView;
  sidebarVisible: boolean;
  sidebarWidth: number;
  panelVisible: boolean;
  panelTab: PanelTab;
  panelHeight: number;
  /** Bumped to ask the search view to take focus. */
  searchFocus: number;
}

const SIZE_KEY = 'layout';

function savedSizes(): Partial<LayoutState> {
  try {
    return JSON.parse(localStorage.getItem(SIZE_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export const useLayout = create<LayoutState>(() => ({
  sidebar: 'explorer',
  sidebarVisible: true,
  sidebarWidth: 272,
  panelVisible: false,
  panelTab: 'terminal',
  panelHeight: 260,
  searchFocus: 0,
  ...savedSizes(),
}));

useLayout.subscribe(({ sidebarWidth, panelHeight, sidebarVisible }) => {
  localStorage.setItem(SIZE_KEY, JSON.stringify({ sidebarWidth, panelHeight, sidebarVisible }));
});

export function showView(view: SidebarView): void {
  useLayout.setState((state) => ({
    sidebar: view,
    sidebarVisible: true,
    searchFocus: view === 'search' ? state.searchFocus + 1 : state.searchFocus,
  }));
}

/** Clicking the active view's icon again hides the sidebar. */
export function toggleView(view: SidebarView): void {
  const { sidebar, sidebarVisible } = useLayout.getState();
  if (sidebar === view && sidebarVisible) useLayout.setState({ sidebarVisible: false });
  else showView(view);
}

export function showPanel(tab: PanelTab): void {
  useLayout.setState({ panelVisible: true, panelTab: tab });
}

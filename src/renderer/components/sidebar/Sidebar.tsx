import { useLayout } from '../../state/layout';
import { Explorer } from './Explorer';
import { GitView } from './GitView';
import { RunView } from './RunView';
import { SearchView } from './SearchView';

export function Sidebar() {
  const view = useLayout((state) => state.sidebar);
  const width = useLayout((state) => state.sidebarWidth);
  const visible = useLayout((state) => state.sidebarVisible);

  return (
    <aside className="sidebar card" style={{ width }} hidden={!visible}>
      {view === 'explorer' && <Explorer />}
      {/* Search stays mounted so results survive switching views. */}
      <SearchView hidden={view !== 'search'} />
      {view === 'git' && <GitView />}
      {view === 'run' && <RunView />}
    </aside>
  );
}

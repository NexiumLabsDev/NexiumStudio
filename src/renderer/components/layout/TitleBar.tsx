import { PanelBottom, PanelLeft, Play, Search } from 'lucide-react';
import { useState } from 'react';
import { commandInfo, menus, type CommandId, type Menu } from '../../../shared/commands';
import { runCommand } from '../../commands/handlers';
import { isMac } from '../../lib/bridge';
import { basename } from '../../lib/paths';
import { useLayout } from '../../state/layout';
import { useSettings } from '../../state/settings';
import { shortcutFor, useShortcutLabel } from '../../state/shortcuts';
import { useWorkspace } from '../../state/workspace';
import { IconButton } from '../common/IconButton';
import { MenuList } from '../overlay/ContextMenu';

export function TitleBar() {
  const root = useWorkspace((state) => state.root);
  const sidebarVisible = useLayout((state) => state.sidebarVisible);
  const panelVisible = useLayout((state) => state.panelVisible);
  const runKeys = useShortcutLabel()('run.project');

  return (
    <header className={isMac ? 'titlebar is-mac' : 'titlebar'}>
      <div className="titlebar-left">
        <img className="titlebar-mark" src="./icon.png" alt="" draggable={false} />
        {!isMac && <MenuBar />}
      </div>

      <button type="button" className="command-center" onClick={() => runCommand('go.file')}>
        <Search size={13} />
        <span>{root ? basename(root) : 'Nexium Studio'}</span>
      </button>

      <div className="titlebar-right">
        <button
          type="button"
          className="run-button"
          title={runKeys ? `Run Project (${runKeys})` : 'Run Project'}
          onClick={() => runCommand('run.project')}
        >
          <Play size={12} fill="currentColor" />
          Run
        </button>
        <IconButton
          label="Toggle Side Bar"
          command="view.toggleSidebar"
          active={sidebarVisible}
          onClick={() => runCommand('view.toggleSidebar')}
        >
          <PanelLeft size={15} />
        </IconButton>
        <IconButton
          label="Toggle Bottom Panel"
          command="view.togglePanel"
          active={panelVisible}
          onClick={() => runCommand('view.togglePanel')}
        >
          <PanelBottom size={15} />
        </IconButton>
      </div>
    </header>
  );
}

function MenuBar() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <nav
      className="menubar"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null);
      }}
      onKeyDown={(event) => event.key === 'Escape' && setOpen(null)}
    >
      {menus.map((menu) => (
        <div key={menu.label} className="menubar-menu">
          <button
            type="button"
            className={open === menu.label ? 'menubar-button is-open' : 'menubar-button'}
            aria-haspopup="menu"
            aria-expanded={open === menu.label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setOpen(open === menu.label ? null : menu.label)}
            onMouseEnter={() => open && setOpen(menu.label)}
          >
            {menu.label}
          </button>
          {open === menu.label && <Dropdown menu={menu} onClose={() => setOpen(null)} />}
        </div>
      ))}
    </nav>
  );
}

function Dropdown({ menu, onClose }: { menu: Menu; onClose: () => void }) {
  const wordWrap = useSettings((state) => state.wordWrap);
  const minimap = useSettings((state) => state.minimap);
  const checked: Partial<Record<CommandId, boolean>> = {
    'view.wordWrap': wordWrap,
    'view.minimap': minimap,
  };

  return (
    <>
      <div className="menubar-backdrop" onMouseDown={onClose} />
      <div className="menu menubar-dropdown" role="menu">
        <MenuList
          onClose={onClose}
          entries={menu.items.map((id) =>
            id === '-'
              ? '-'
              : {
                  label: commandInfo[id].title,
                  keys: shortcutFor(id),
                  checked: checked[id],
                  run: () => runCommand(id),
                },
          )}
        />
      </div>
    </>
  );
}

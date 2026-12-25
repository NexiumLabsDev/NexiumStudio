import { Files, GitBranch, Play, Search, Settings } from 'lucide-react';
import type { CommandId } from '../../../shared/commands';
import { runCommand } from '../../commands/handlers';
import { useGit } from '../../state/git';
import { toggleView, useLayout, type SidebarView } from '../../state/layout';
import { IconButton } from '../common/IconButton';

const views: { id: SidebarView; label: string; command: CommandId; icon: typeof Files }[] = [
  { id: 'explorer', label: 'Explorer', command: 'view.explorer', icon: Files },
  { id: 'search', label: 'Search', command: 'edit.findInFiles', icon: Search },
  { id: 'git', label: 'Source Control', command: 'view.git', icon: GitBranch },
  { id: 'run', label: 'Run', command: 'view.run', icon: Play },
];

export function ActivityBar() {
  const sidebar = useLayout((state) => state.sidebar);
  const visible = useLayout((state) => state.sidebarVisible);
  const changes = useGit((state) =>
    state.status?.state === 'repo' ? state.status.staged.length + state.status.unstaged.length : 0,
  );

  return (
    <nav className="activity-bar" aria-label="Views">
      {views.map(({ id, label, command, icon: Icon }) => (
        <IconButton
          key={id}
          label={label}
          command={command}
          active={visible && sidebar === id}
          onClick={() => toggleView(id)}
        >
          <Icon size={19} strokeWidth={1.7} />
          {id === 'git' && changes > 0 && (
            <span className="activity-count">{changes > 99 ? '99+' : changes}</span>
          )}
        </IconButton>
      ))}
      <div className="spacer" />
      <IconButton
        label="Settings"
        command="help.settings"
        onClick={() => runCommand('help.settings')}
      >
        <Settings size={19} strokeWidth={1.7} />
      </IconButton>
    </nav>
  );
}

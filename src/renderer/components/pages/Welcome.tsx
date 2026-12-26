import { FilePlus, FileText, FolderOpen, GitFork, LayoutTemplate, Terminal } from 'lucide-react';
import type { CommandId } from '../../../shared/commands';
import { openFolder } from '../../actions/files';
import { runCommand } from '../../commands/handlers';
import { invoke } from '../../lib/bridge';
import { basename, dirname } from '../../lib/paths';
import { useShortcutLabel } from '../../state/shortcuts';
import { useWorkspace } from '../../state/workspace';

const actions: { command: CommandId; label: string; icon: typeof FilePlus }[] = [
  { command: 'file.newProject', label: 'New project', icon: LayoutTemplate },
  { command: 'file.openFolder', label: 'Open a folder', icon: FolderOpen },
  { command: 'file.open', label: 'Open a file', icon: FileText },
  { command: 'file.new', label: 'New file', icon: FilePlus },
  { command: 'file.clone', label: 'Clone a repository', icon: GitFork },
  { command: 'terminal.new', label: 'New terminal', icon: Terminal },
];

const hints: CommandId[] = ['go.file', 'view.commandPalette', 'run.project', 'terminal.toggle'];
const hintLabels: Partial<Record<CommandId, string>> = {
  'go.file': 'Go to file',
  'view.commandPalette': 'All commands',
  'run.project': 'Run project',
  'terminal.toggle': 'Terminal',
};

export function Welcome() {
  const recent = useWorkspace((state) => state.recent);
  const shortcut = useShortcutLabel();

  const clearRecent = () => {
    void invoke('recent:clear');
    useWorkspace.setState({ recent: [] });
  };

  return (
    <div className="page welcome">
      <div className="welcome-inner">
        <header className="welcome-header">
          <img src="./icon.png" alt="" draggable={false} />
          <div>
            <h1>
              Nexium <em>Studio</em>
            </h1>
            <p>Write code, run it, ship it.</p>
          </div>
        </header>

        <div className="welcome-columns">
          <section>
            <h2>Start</h2>
            {actions.map(({ command, label, icon: Icon }) => (
              <button
                key={command}
                type="button"
                className="welcome-action"
                onClick={() => runCommand(command)}
              >
                <Icon size={16} />
                <span>{label}</span>
                <kbd>{shortcut(command)}</kbd>
              </button>
            ))}
          </section>

          <section>
            <h2>Recent</h2>
            {recent.length === 0 && <p className="muted-note">Folders you open appear here.</p>}
            {recent.slice(0, 6).map((folder) => (
              <button
                key={folder}
                type="button"
                className="welcome-recent"
                title={folder}
                onClick={() => void openFolder(folder)}
              >
                <strong>{basename(folder)}</strong>
                <span>{dirname(folder)}</span>
              </button>
            ))}
            {recent.length > 0 && (
              <button type="button" className="text-link" onClick={clearRecent}>
                Clear recent
              </button>
            )}
          </section>
        </div>

        <footer className="welcome-hints">
          {hints.map((command) => (
            <span key={command}>
              <kbd>{shortcut(command)}</kbd>
              {hintLabels[command]}
            </span>
          ))}
        </footer>
      </div>
    </div>
  );
}

import { Play, RefreshCw, Square } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { RunTarget } from '../../../shared/types';
import { openFile } from '../../actions/files';
import { findTargets, start } from '../../actions/run';
import { invoke } from '../../lib/bridge';
import { join } from '../../lib/paths';
import { useEditors } from '../../state/editors';
import { showPanel } from '../../state/layout';
import { reportError } from '../../state/overlay';
import { closeTerminal, useTerminals } from '../../state/terminals';
import { useWorkspace } from '../../state/workspace';
import { IconButton } from '../common/IconButton';

const exampleTasks = `{
  "tasks": [
    { "name": "hello", "command": "echo Hello from Nexium Studio" }
  ]
}
`;

export function RunView() {
  const root = useWorkspace((state) => state.root);
  const rootEntries = useWorkspace((state) =>
    state.root ? state.children[state.root] : undefined,
  );
  const activeId = useEditors((state) => {
    const group = state.groups.find((item) => item.id === state.activeGroup);
    return group?.activeId;
  });
  const sessions = useTerminals((state) => state.sessions);
  const [targets, setTargets] = useState<RunTarget[]>([]);

  const refresh = useCallback(() => {
    findTargets().then(setTargets, reportError);
  }, []);

  useEffect(refresh, [refresh, root, rootEntries, activeId]);

  const groups = Map.groupBy(targets, (target) => target.group);
  const running = sessions.filter((session) => session.target && session.exitCode === null);

  const createTasksFile = async () => {
    if (!root) return;
    const path = join(root, join('.nexium', 'tasks.json'));
    try {
      if (!(await invoke('fs:stat', path))) {
        await invoke('fs:createFile', path);
        await invoke('fs:write', path, exampleTasks, 'utf8', null);
      }
      openFile(path);
      refresh();
    } catch (error) {
      reportError(error);
    }
  };

  return (
    <div className="view">
      <header className="view-header">
        <h2>Run</h2>
        <div className="view-actions">
          <IconButton label="Refresh" onClick={refresh}>
            <RefreshCw size={14} />
          </IconButton>
        </div>
      </header>

      <div className="view-body">
        {running.length > 0 && (
          <section>
            <header className="list-header">
              <h3>Running</h3>
            </header>
            {running.map((session) => (
              <div
                key={session.id}
                className="tree-row run-row"
                onClick={() => {
                  useTerminals.setState({ activeId: session.id });
                  showPanel('terminal');
                }}
              >
                <span className="pulse" />
                <span className="tree-name">{session.title}</span>
                <span className="row-actions is-visible">
                  <IconButton
                    label="Stop"
                    onClick={(event) => {
                      event.stopPropagation();
                      closeTerminal(session.id);
                    }}
                  >
                    <Square size={12} fill="currentColor" />
                  </IconButton>
                </span>
              </div>
            ))}
          </section>
        )}

        {[...groups].map(([group, items]) => (
          <section key={group}>
            <header className="list-header">
              <h3>{group}</h3>
            </header>
            {items.map((target) => (
              <button
                key={target.id}
                type="button"
                className="tree-row run-row"
                title={target.command}
                onClick={() => void start(target)}
              >
                <Play size={12} className="run-icon" />
                <span className="tree-name">{target.label}</span>
                <span className="result-folder">{target.command}</span>
              </button>
            ))}
          </section>
        ))}

        {targets.length === 0 && (
          <p className="muted-note">
            Nothing to run yet. Projects with package.json, Cargo.toml, go.mod, Python entry points,
            .NET, Maven, Gradle, Make, CMake or Compose files are picked up automatically.
          </p>
        )}
        {root && (
          <div className="view-empty">
            <button type="button" className="button" onClick={() => void createTasksFile()}>
              Edit custom tasks
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

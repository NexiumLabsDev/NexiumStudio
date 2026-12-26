import {
  ChevronDown,
  CircleX,
  Plus,
  Square,
  SquareTerminal,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useEffect, useRef, type MouseEvent } from 'react';
import { openFile } from '../../actions/files';
import { runCommand } from '../../commands/handlers';
import { invoke } from '../../lib/bridge';
import { basename, relativeTo } from '../../lib/paths';
import { useLayout, type PanelTab } from '../../state/layout';
import { showContextMenu } from '../../state/overlay';
import { useProblems } from '../../state/status';
import {
  closeTerminal,
  getTerminalView,
  openTerminal,
  runTask,
  stopTask,
  useTerminals,
} from '../../state/terminals';
import { useWorkspace } from '../../state/workspace';
import { IconButton } from '../common/IconButton';

export function Panel() {
  const tab = useLayout((state) => state.panelTab);
  const height = useLayout((state) => state.panelHeight);
  const visible = useLayout((state) => state.panelVisible);
  const problemCount = useProblems((state) => state.problems.length);

  const tabButton = (id: PanelTab, label: string, count?: number) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      className={tab === id ? 'panel-tab is-active' : 'panel-tab'}
      onClick={() => useLayout.setState({ panelTab: id })}
    >
      {label}
      {!!count && <span className="count">{count}</span>}
    </button>
  );

  return (
    <section className="panel card" style={{ height }} hidden={!visible}>
      <header className="panel-header">
        <div role="tablist">
          {tabButton('terminal', 'Terminal')}
          {tabButton('problems', 'Problems', problemCount)}
        </div>
        <div className="view-actions">
          {tab === 'terminal' && <TerminalActions />}
          <IconButton
            label="Close Panel"
            onClick={() => useLayout.setState({ panelVisible: false })}
          >
            <X size={15} />
          </IconButton>
        </div>
      </header>
      {/* Terminals stay mounted so their output survives switching tabs. */}
      <Terminals hidden={tab !== 'terminal'} />
      {tab === 'problems' && <Problems />}
    </section>
  );
}

function TerminalActions() {
  const active = useTerminals((state) =>
    state.sessions.find((session) => session.id === state.activeId),
  );

  const chooseShell = async (event: MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    const position = {
      clientX: box.left,
      clientY: box.bottom + 4,
      preventDefault() {},
      stopPropagation() {},
    };
    const shells = await invoke('terminal:shells');
    showContextMenu(
      position,
      shells.map((shell) => ({
        label: shell.name,
        run: () => void openTerminal({ shellId: shell.id }),
      })),
    );
  };

  return (
    <>
      {active?.target && (
        <button
          type="button"
          className="button button-compact"
          onClick={() => (active.exitCode === null ? stopTask() : void runTask(active.target!))}
        >
          {active.exitCode === null ? (
            <>
              <Square size={10} fill="currentColor" /> Stop
            </>
          ) : (
            'Run again'
          )}
        </button>
      )}
      <IconButton label="New Terminal" command="terminal.new" onClick={() => void openTerminal()}>
        <Plus size={15} />
      </IconButton>
      <IconButton label="New Terminal With…" onClick={(event) => void chooseShell(event)}>
        <ChevronDown size={14} />
      </IconButton>
      <IconButton
        label="Kill Terminal"
        disabled={!active}
        onClick={() => runCommand('terminal.kill')}
      >
        <Trash2 size={14} />
      </IconButton>
    </>
  );
}

function Terminals({ hidden }: { hidden: boolean }) {
  const sessions = useTerminals((state) => state.sessions);
  const activeId = useTerminals((state) => state.activeId);
  const visible = useLayout((state) => state.panelVisible);
  const host = useRef<HTMLDivElement>(null);
  const command = sessions.find((session) => session.id === activeId)?.target?.command;

  useEffect(() => {
    const container = host.current!;
    const view = activeId === null ? undefined : getTerminalView(activeId);
    if (!view || hidden || !visible) return;

    if (view.element.parentElement !== container) {
      container.appendChild(view.element);
      if (!view.terminal.element) view.terminal.open(view.element);
    }
    for (const child of container.children) {
      (child as HTMLElement).hidden = child !== view.element;
    }

    const fit = () => container.clientHeight > 0 && view.fit.fit();
    fit();
    view.terminal.focus();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    return () => observer.disconnect();
  }, [activeId, hidden, visible, sessions.length]);

  return (
    <div className="terminals" hidden={hidden}>
      <div className="terminal-column" hidden={sessions.length === 0}>
        {/* Outside the terminal's own screen, which Windows clears as a command starts. */}
        {command && (
          <div className="terminal-command" title={command}>
            <span aria-hidden="true">❯</span> {command}
          </div>
        )}
        <div className="terminal-host" ref={host} />
      </div>
      {sessions.length === 0 && (
        <div className="placeholder">
          <button type="button" className="button" onClick={() => void openTerminal()}>
            New Terminal
          </button>
        </div>
      )}
      {sessions.length > 1 && (
        <ul className="terminal-list">
          {sessions.map((session) => (
            <li key={session.id}>
              <button
                type="button"
                className={session.id === activeId ? 'tree-row is-selected' : 'tree-row'}
                title={session.target?.command ?? session.title}
                onClick={() => useTerminals.setState({ activeId: session.id })}
              >
                <SquareTerminal
                  size={13}
                  className={
                    session.exitCode === null ? '' : session.exitCode === 0 ? 'is-ok' : 'is-failed'
                  }
                />
                <span className="tree-name">{session.title}</span>
              </button>
              <IconButton label="Kill" onClick={() => closeTerminal(session.id)}>
                <Trash2 size={12} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Problems() {
  const problems = useProblems((state) => state.problems);
  const root = useWorkspace((state) => state.root);

  if (problems.length === 0) {
    return <div className="placeholder">No problems in the open files.</div>;
  }
  return (
    <div className="problems">
      {problems.map((problem, index) => (
        <button
          type="button"
          key={index}
          className="tree-row problem"
          onClick={() => openFile(problem.path, { line: problem.line, column: problem.column })}
        >
          {problem.severity === 'error' ? (
            <CircleX size={13} className="is-failed" />
          ) : (
            <TriangleAlert size={13} className="is-warning" />
          )}
          <span className="tree-name">{problem.message}</span>
          <span className="result-folder" title={relativeTo(root, problem.path)}>
            {basename(problem.path)} [{problem.line}, {problem.column}]
          </span>
        </button>
      ))}
    </div>
  );
}

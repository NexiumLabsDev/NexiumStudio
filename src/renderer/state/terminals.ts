import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal } from '@xterm/xterm';
import { create } from 'zustand';
import { themeById } from '../../shared/themes';
import type { RunTarget } from '../../shared/types';
import { invoke, isMac, on } from '../lib/bridge';
import { reportError } from './overlay';
import { showPanel, useLayout } from './layout';
import { useSettings } from './settings';
import { useWorkspace } from './workspace';

export interface TerminalSession {
  id: number;
  title: string;
  exitCode: number | null;
  /** Set for terminals that run a task. */
  target: RunTarget | null;
}

interface TerminalState {
  sessions: TerminalSession[];
  activeId: number | null;
  lastTarget: RunTarget | null;
}

export const useTerminals = create<TerminalState>(() => ({
  sessions: [],
  activeId: null,
  lastTarget: null,
}));

export interface TerminalView {
  terminal: Terminal;
  fit: FitAddon;
  element: HTMLDivElement;
}

const views = new Map<number, TerminalView>();
/** Output that arrives before the view for a new terminal exists. */
const backlog = new Map<number, string>();

export const getTerminalView = (id: number) => views.get(id);

const darkAnsi = {
  black: '#1c2a22',
  red: '#ff8c8c',
  green: '#79ff9f',
  yellow: '#e3dc95',
  blue: '#8fbfff',
  magenta: '#c9b8ff',
  cyan: '#62e6d0',
  white: '#dce8e0',
  brightBlack: '#6b7a72',
  brightRed: '#ffaaaa',
  brightGreen: '#b4ffc9',
  brightYellow: '#f2ecb0',
  brightBlue: '#b0d2ff',
  brightMagenta: '#dcd0ff',
  brightCyan: '#9cf2e4',
  brightWhite: '#f4fbf6',
};

const lightAnsi = {
  black: '#1d2b23',
  red: '#bd2f2b',
  green: '#0f7a3d',
  yellow: '#806300',
  blue: '#1d5cb8',
  magenta: '#7a3fc2',
  cyan: '#0c716a',
  white: '#6b7d71',
  brightBlack: '#4d6154',
  brightRed: '#d5403b',
  brightGreen: '#14924a',
  brightYellow: '#9a7800',
  brightBlue: '#2b72da',
  brightMagenta: '#9255da',
  brightCyan: '#108b82',
  brightWhite: '#8a9a90',
};

function terminalTheme(id: string) {
  const { mode, colors, syntax } = themeById(id);
  return {
    ...(mode === 'light' ? lightAnsi : darkAnsi),
    background: colors.editor,
    foreground: syntax.text,
    cursor: colors.accent,
    cursorAccent: colors.ink,
    selectionBackground: `${colors.selection}aa`,
  };
}

function createView(id: number): TerminalView {
  const settings = useSettings.getState();
  const terminal = new Terminal({
    theme: terminalTheme(settings.theme),
    fontFamily: settings.fontFamily,
    fontSize: settings.terminalFontSize,
    lineHeight: 1.2,
    cursorBlink: true,
    scrollback: 10_000,
    allowProposedApi: true,
  });
  const fit = new FitAddon();
  terminal.loadAddon(fit);
  terminal.loadAddon(
    new WebLinksAddon((_, url) => void invoke('app:openExternal', url).catch(reportError)),
  );
  terminal.onData((data) => void invoke('terminal:write', id, data));
  terminal.onResize(({ cols, rows }) => void invoke('terminal:resize', id, cols, rows));
  terminal.attachCustomKeyEventHandler((event) => handleClipboardKeys(terminal, event));

  const element = document.createElement('div');
  element.className = 'terminal-instance';
  const view = { terminal, fit, element };
  views.set(id, view);
  return view;
}

/** Ctrl+C copies when text is selected, otherwise it reaches the shell. */
function handleClipboardKeys(terminal: Terminal, event: KeyboardEvent): boolean {
  if (event.type !== 'keydown' || isMac || !event.ctrlKey) return true;
  const key = event.key.toLowerCase();
  if (key === 'c' && (terminal.hasSelection() || event.shiftKey)) {
    if (terminal.hasSelection()) void invoke('app:clipboard', terminal.getSelection());
    terminal.clearSelection();
    event.preventDefault();
    return false;
  }
  // Returning false lets the browser raise a paste event, which xterm handles.
  return key !== 'v';
}

export async function openTerminal(
  options: { cwd?: string; shellId?: string; target?: RunTarget } = {},
): Promise<void> {
  showPanel('terminal');
  const { target } = options;
  try {
    const info = await invoke('terminal:create', {
      cwd: target?.cwd ?? options.cwd ?? useWorkspace.getState().root,
      cols: 100,
      rows: 24,
      shellId: options.shellId,
      command: target?.command,
    });
    const view = createView(info.id);
    view.terminal.write(backlog.get(info.id) ?? '');
    backlog.delete(info.id);

    const session: TerminalSession = {
      id: info.id,
      title: target?.label ?? info.title,
      exitCode: null,
      target: target ?? null,
    };
    useTerminals.setState((state) => ({
      sessions: [...state.sessions, session],
      activeId: info.id,
    }));
  } catch (error) {
    reportError(error);
  }
}

export function closeTerminal(id: number): void {
  void invoke('terminal:kill', id);
  views.get(id)?.terminal.dispose();
  views.get(id)?.element.remove();
  views.delete(id);
  useTerminals.setState((state) => {
    const index = state.sessions.findIndex((session) => session.id === id);
    const sessions = state.sessions.filter((session) => session.id !== id);
    const activeId =
      state.activeId === id
        ? (sessions[Math.min(index, sessions.length - 1)]?.id ?? null)
        : state.activeId;
    return { sessions, activeId };
  });
  if (useTerminals.getState().sessions.length === 0) useLayout.setState({ panelVisible: false });
}

export function closeAllTerminals(): void {
  for (const { id } of useTerminals.getState().sessions) closeTerminal(id);
}

/** Runs a task in its own terminal, replacing an earlier run of the same task. */
export async function runTask(target: RunTarget): Promise<void> {
  useTerminals.setState({ lastTarget: target });
  const previous = useTerminals
    .getState()
    .sessions.filter((session) => session.target?.id === target.id);
  await openTerminal({ target });
  for (const session of previous) closeTerminal(session.id);
}

export function stopTask(): void {
  const { sessions, activeId } = useTerminals.getState();
  const running = sessions.filter((session) => session.target && session.exitCode === null);
  const session = running.find((item) => item.id === activeId) ?? running.at(-1);
  if (!session) return;
  void invoke('terminal:kill', session.id);
  markExited(session.id, -1, 'Task stopped');
}

function markExited(id: number, exitCode: number, message: string): void {
  const color = exitCode === 0 ? 32 : 31;
  views.get(id)?.terminal.write(`\r\n\x1b[${color}m${message}\x1b[0m\r\n`);
  useTerminals.setState((state) => ({
    sessions: state.sessions.map((session) =>
      session.id === id ? { ...session, exitCode } : session,
    ),
  }));
}

export function listenToTerminals(): () => void {
  const stopData = on('terminal:data', ({ id, data }) => {
    const view = views.get(id);
    if (view) view.terminal.write(data);
    else backlog.set(id, (backlog.get(id) ?? '') + data);
  });
  const stopExit = on('terminal:exit', ({ id, exitCode }) => {
    // The exit can overtake the reply that creates the view.
    setTimeout(() => {
      const session = useTerminals.getState().sessions.find((item) => item.id === id);
      if (!session) return;
      // A shell that the user exits closes its tab; task output stays readable.
      if (session.target) markExited(id, exitCode, `Process exited with code ${exitCode}`);
      else closeTerminal(id);
    }, 50);
  });
  return () => {
    stopData();
    stopExit();
  };
}

useSettings.subscribe((settings, previous) => {
  for (const { terminal } of views.values()) {
    if (settings.theme !== previous.theme) terminal.options.theme = terminalTheme(settings.theme);
    terminal.options.fontSize = settings.terminalFontSize;
    terminal.options.fontFamily = settings.fontFamily;
  }
});

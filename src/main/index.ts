import { app, BrowserWindow, session } from 'electron';
import type { OpenTarget } from '../shared/types';
import { installMenu } from './appMenu';
import { Presence } from './discord/presence';
import { registerIpc, send } from './ipc';
import { describe, targetFromArguments } from './launch';
import { registerAppScheme, serveApp } from './protocol';
import { Store } from './store';
import { TerminalManager } from './terminal/terminals';
import { createWindow, setQuitting } from './window';

// Lets the end to end tests run against a throwaway profile.
const profile = process.env.NEXIUM_USER_DATA;
if (profile) app.setPath('userData', profile);

app.setAppUserModelId('lol.nexiumlabs.studio');
registerAppScheme();

let store: Store | null = null;
let presence: Presence | null = null;
let pendingOpen: OpenTarget | null = targetFromArguments(
  process.argv,
  process.cwd(),
  app.isPackaged,
);
const terminals = new TerminalManager();

function open(target: OpenTarget | null): void {
  if (!store) {
    pendingOpen = target;
    return;
  }
  const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  if (window && target?.kind === 'file') {
    send(window.webContents, 'app:open', target);
    window.focus();
  } else {
    createWindow(store, target);
  }
}

function lastFolder(settings: Store): OpenTarget | null {
  const folder = settings.getSettings().restoreSession ? settings.getLastFolder() : null;
  const target = folder ? describe(folder) : null;
  return target?.kind === 'directory' ? target : null;
}

// macOS delivers "Open With" requests as events rather than arguments.
app.on('open-file', (event, path) => {
  event.preventDefault();
  open(describe(path));
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_, argv, workingDirectory) => {
    open(targetFromArguments(argv, workingDirectory, app.isPackaged));
  });

  void app.whenReady().then(() => {
    serveApp();
    store = new Store(app.getPath('userData'));
    const settings = store;
    presence = new Presence(() => settings.getSettings());
    registerIpc(store, terminals, presence);
    app.on('browser-window-focus', (_, window) => presence?.focus(window.webContents.id));
    app.on('web-contents-created', (_, contents) => {
      const { id } = contents;
      contents.once('destroyed', () => presence?.forget(id));
    });
    installMenu(() => open(null));

    // The editor needs no device or notification permissions.
    session.defaultSession.setPermissionRequestHandler((_, permission, callback) => {
      callback(permission === 'clipboard-read' || permission === 'clipboard-sanitized-write');
    });

    createWindow(store, pendingOpen ?? lastFolder(store));
    pendingOpen = null;

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) open(null);
    });
  });

  app.on('before-quit', () => setQuitting(true));
  app.on('will-quit', () => {
    terminals.killAll();
    presence?.dispose();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

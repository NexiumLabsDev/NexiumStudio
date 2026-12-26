import { app, BrowserWindow, net, session } from 'electron';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { OpenTarget } from '../shared/types';
import { installMenu } from './appMenu';
import { Presence } from './discord/presence';
import { registerIpc, send } from './ipc';
import { describe, targetFromArguments } from './launch';
import { registerAppScheme, serveApp } from './protocol';
import { Store } from './store';
import { TerminalManager } from './terminal/terminals';
import { LATEST_RELEASE } from './update/release';
import { Updater } from './update/updater';
import { applyWindowTheme, createWindow, setQuitting } from './window';

// Lets the end to end tests run against a throwaway profile.
const profile = process.env.NEXIUM_USER_DATA;
if (profile) app.setPath('userData', profile);

app.setAppUserModelId('lol.nexiumlabs.studio');
registerAppScheme();

let store: Store | null = null;
let presence: Presence | null = null;
let updater: Updater | null = null;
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

// Development builds only look for updates when pointed at a feed.
const testFeed = app.isPackaged ? undefined : process.env.NEXIUM_UPDATE_URL;

function createUpdater(): Updater {
  // The portable and zip downloads have no uninstaller, and must not be installed over.
  const installable =
    process.platform === 'win32' &&
    app.isPackaged &&
    existsSync(join(dirname(app.getPath('exe')), `Uninstall ${app.getName()}.exe`));
  return new Updater({
    version: app.getVersion(),
    arch: process.arch,
    feed: testFeed || LATEST_RELEASE,
    installable,
    directory: app.getPath('temp'),
    fetch: (url, init) => net.fetch(url, init),
    changed: (state) => {
      for (const window of BrowserWindow.getAllWindows()) {
        send(window.webContents, 'update:changed', state);
      }
    },
    quit: () => app.quit(),
  });
}

/** Checks shortly after starting, then a few times a day. */
function watchForUpdates(updates: Updater, settings: Store): void {
  if (!app.isPackaged && !testFeed) return;
  const check = () => {
    if (!settings.getSettings().checkForUpdates) return;
    // Being offline is normal, so a failed background check stays quiet.
    updates.check().catch((error) => console.warn('Update check failed:', error));
  };
  setTimeout(check, 3000);
  setInterval(check, 4 * 60 * 60 * 1000);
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
    updater = createUpdater();
    const openWindow = () => open(null);
    registerIpc(store, terminals, presence, updater, ({ keybindings, theme }) => {
      installMenu(openWindow, keybindings);
      applyWindowTheme(theme);
    });
    watchForUpdates(updater, settings);
    app.on('browser-window-focus', (_, window) => presence?.focus(window.webContents.id));
    app.on('web-contents-created', (_, contents) => {
      const { id } = contents;
      contents.once('destroyed', () => presence?.forget(id));
    });
    installMenu(openWindow, settings.getSettings().keybindings);
    applyWindowTheme(settings.getSettings().theme);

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
    const installer = updater?.takePending();
    if (installer) {
      // Installs silently over this copy, then starts the new version.
      spawn(installer, ['--updated', '/S', '--force-run'], {
        detached: true,
        stdio: 'ignore',
      }).unref();
    }
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

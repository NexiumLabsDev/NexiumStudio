import { app, BrowserWindow, clipboard, dialog, ipcMain, shell, type WebContents } from 'electron';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Events, RequestChannel, Requests } from '../shared/ipc';
import type { OpenTarget, Settings } from '../shared/types';
import type { Presence } from './discord/presence';
import * as files from './files/files';
import { walk } from './files/walk';
import { DirectoryWatcher } from './files/watcher';
import * as git from './git/git';
import { findRunTargets } from './run/projectRunner';
import { replaceInFiles } from './search/search';
import { runSearch } from './search/runSearch';
import type { Store } from './store';
import { Templates } from './templates/templates';
import { detectShells } from './terminal/shells';
import type { TerminalManager } from './terminal/terminals';
import type { Updater } from './update/updater';
import { confirmClose, createWindow, takeLaunchTarget } from './window';

export function send<K extends keyof Events>(
  contents: WebContents,
  channel: K,
  payload: Events[K],
): void {
  if (!contents.isDestroyed()) contents.send(channel, payload);
}

type Handler<K extends RequestChannel> = (
  contents: WebContents,
  ...args: Parameters<Requests[K]>
) => ReturnType<Requests[K]> | Promise<ReturnType<Requests[K]>>;

export function registerIpc(
  store: Store,
  terminals: TerminalManager,
  presence: Presence,
  updater: Updater,
  settingsChanged: (settings: Settings) => void,
): void {
  const watchers = new Map<number, DirectoryWatcher>();
  const templates = new Templates(join(app.getPath('userData'), 'templates'));

  function handle<K extends RequestChannel>(channel: K, handler: Handler<K>): void {
    ipcMain.handle(channel, (event, ...args) => {
      // Only the application's own top level page may call into the main process.
      if (event.senderFrame !== event.sender.mainFrame) throw new Error('Blocked request.');
      return handler(event.sender, ...(args as Parameters<Requests[K]>));
    });
  }

  const windowOf = (contents: WebContents) => BrowserWindow.fromWebContents(contents)!;

  const watcherFor = (contents: WebContents): DirectoryWatcher => {
    const id = contents.id;
    let watcher = watchers.get(id);
    if (!watcher) {
      watcher = new DirectoryWatcher((directory) => send(contents, 'fs:changed', { directory }));
      watchers.set(id, watcher);
      contents.once('destroyed', () => {
        watchers.get(id)?.dispose();
        watchers.delete(id);
        terminals.killOwnedBy(id);
      });
    }
    return watcher;
  };

  handle('app:boot', async (contents) => {
    // A reload must not leave the previous page's processes behind.
    terminals.killOwnedBy(contents.id);
    const openPath: OpenTarget | null = takeLaunchTarget(contents.id);
    return {
      version: app.getVersion(),
      platform: process.platform as 'win32' | 'darwin' | 'linux',
      openPath,
      settings: store.getSettings(),
      recent: store.getRecent(),
    };
  });

  handle('app:openExternal', async (_, url) => {
    if (!/^(https?|mailto):/i.test(url)) throw new Error('Only web links can be opened.');
    await shell.openExternal(url);
  });
  handle('app:reveal', (_, path) => shell.showItemInFolder(resolve(path)));
  handle('app:openInDefaultApp', async (_, path) => {
    const error = await shell.openPath(resolve(path));
    if (error) throw new Error(error);
  });
  handle('app:clipboard', (_, text) => clipboard.writeText(text));

  handle('window:new', () => void createWindow(store, null));
  handle('window:close', (contents) => windowOf(contents).close());
  handle('window:quit', () => app.quit());
  handle('window:confirmClose', (contents, proceed) => {
    if (!proceed) updater.cancel();
    confirmClose(windowOf(contents), proceed);
  });
  handle('window:fullscreen', (contents) => {
    const window = windowOf(contents);
    window.setFullScreen(!window.isFullScreen());
  });
  handle('window:devtools', (contents) => contents.toggleDevTools());

  handle('dialog:openFolder', async (contents) => {
    const result = await dialog.showOpenDialog(windowOf(contents), {
      properties: ['openDirectory', 'createDirectory'],
    });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
  handle('dialog:openFile', async (contents) => {
    const result = await dialog.showOpenDialog(windowOf(contents), {
      properties: ['openFile', 'multiSelections'],
    });
    return result.canceled ? [] : result.filePaths;
  });
  handle('dialog:saveFile', async (contents, defaultPath) => {
    const result = await dialog.showSaveDialog(windowOf(contents), { defaultPath });
    return result.canceled ? null : (result.filePath ?? null);
  });

  handle('workspace:opened', (_, root) => {
    app.addRecentDocument(root);
    return store.addRecent(root);
  });
  handle('workspace:closed', () => store.clearLastFolder());
  handle('workspace:listDirectory', (_, directory) => files.listDirectory(directory));
  handle('workspace:listFiles', async (_, root) => {
    const list: string[] = [];
    for await (const file of walk(root)) list.push(file.relativePath);
    return list;
  });
  handle('workspace:watch', (contents, directories) => watcherFor(contents).set(directories));
  handle('workspace:loadSession', (_, root) => store.getSession(root));
  handle('workspace:saveSession', (_, root, session) => store.setSession(root, session));

  handle('fs:stat', (_, path) => files.statTarget(path));
  handle('fs:read', (_, path) => files.readText(path));
  handle('fs:readImage', (_, path) => files.readImage(path));
  handle('fs:write', (_, path, content, encoding, mtime) =>
    files.writeText(path, content, encoding, mtime),
  );
  handle('fs:createFile', (_, path) => files.createFile(path));
  handle('fs:createDirectory', (_, path) => files.createDirectory(path));
  handle('fs:rename', (_, from, to) => files.renamePath(from, to));
  handle('fs:copy', (_, from, to) => files.copyPath(from, to));
  handle('fs:trash', (_, path) => shell.trashItem(resolve(path)));

  handle('search:run', (contents, root, query) => runSearch(contents.id, root, query));
  handle('search:replace', (_, _root, query, replacement, paths) =>
    replaceInFiles(query, replacement, paths),
  );

  handle('git:status', (_, root) => git.status(root));
  handle('git:diff', (_, root, path, staged) => git.diff(root, path, staged));
  handle('git:stage', (_, root, paths) => git.stage(root, paths));
  handle('git:unstage', (_, root, paths) => git.unstage(root, paths));
  handle('git:discard', async (_, root, paths) => {
    const fresh = await git.untracked(root, paths);
    const tracked = paths.filter((path) => !fresh.has(path));
    for (const path of fresh) await shell.trashItem(resolve(path));
    if (tracked.length > 0) await git.restore(root, tracked);
  });
  handle('git:commit', (_, root, message) => git.commit(root, message));
  handle('git:branches', (_, root) => git.branches(root));
  handle('git:checkout', (_, root, branch) => git.checkout(root, branch));
  handle('git:createBranch', (_, root, branch) => git.createBranch(root, branch));
  handle('git:init', (_, root) => git.init(root));
  handle('git:pull', (_, root) => git.pull(root));
  handle('git:push', (_, root) => git.push(root));

  handle('terminal:shells', () => detectShells());
  handle('terminal:create', (contents, options) => {
    watcherFor(contents); // Ensures the terminals are cleaned up with the window.
    return terminals.create(contents.id, options, store.getSettings().defaultShell, {
      data: (id, data) => send(contents, 'terminal:data', { id, data }),
      exit: (id, exitCode) => send(contents, 'terminal:exit', { id, exitCode }),
    });
  });
  handle('terminal:write', (_, id, data) => terminals.write(id, data));
  handle('terminal:resize', (_, id, cols, rows) => terminals.resize(id, cols, rows));
  handle('terminal:kill', (_, id) => terminals.kill(id));

  handle('run:targets', (_, root, activeFile) => findRunTargets(root, activeFile));

  handle('settings:update', (_, changes) => {
    const settings = store.updateSettings(changes);
    for (const window of BrowserWindow.getAllWindows()) {
      send(window.webContents, 'settings:changed', settings);
    }
    presence.refresh();
    settingsChanged(settings);
    return settings;
  });
  handle('presence:update', (contents, context) => presence.report(contents.id, context));
  handle('update:state', () => updater.state());
  handle('update:check', () => updater.check());
  handle('update:install', () => updater.install());
  handle('templates:list', () => templates.list());
  handle('templates:location', () => app.getPath('documents'));
  handle('templates:directory', async () => {
    await mkdir(templates.directory, { recursive: true });
    return templates.directory;
  });
  handle('templates:create', (_, project) => templates.create(project));
  handle('templates:save', (_, folder, name, description) =>
    templates.save(folder, name, description),
  );
  handle('templates:remove', (_, id) => shell.trashItem(templates.folderOf(id)));
  handle('recent:clear', () => {
    store.clearRecent();
    app.clearRecentDocuments();
  });
}

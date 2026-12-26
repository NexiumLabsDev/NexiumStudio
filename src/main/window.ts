import { app, BrowserWindow, nativeTheme, screen, shell } from 'electron';
import { join } from 'node:path';
import { themeById } from '../shared/themes';
import type { OpenTarget } from '../shared/types';
import { APP_ORIGIN } from './protocol';
import type { Store, WindowState } from './store';

export const TITLE_BAR_HEIGHT = 38;

const launchTargets = new Map<number, OpenTarget>();
const closing = new WeakSet<BrowserWindow>();
/** Set while the app is quitting, so closing resumes the quit. */
let quitting = false;

export function setQuitting(value: boolean): void {
  quitting = value;
}

export function takeLaunchTarget(contentsId: number): OpenTarget | null {
  const target = launchTargets.get(contentsId) ?? null;
  launchTargets.delete(contentsId);
  return target;
}

const overlayFor = (themeId: string) => {
  const { colors } = themeById(themeId);
  return { color: colors.ink, symbolColor: colors.muted, height: TITLE_BAR_HEIGHT - 1 };
};

/** Matches the parts of each window that the page cannot draw itself. */
export function applyWindowTheme(themeId: string): void {
  const theme = themeById(themeId);
  nativeTheme.themeSource = theme.mode;
  for (const window of BrowserWindow.getAllWindows()) {
    window.setBackgroundColor(theme.colors.ink);
    if (process.platform !== 'darwin') window.setTitleBarOverlay(overlayFor(themeId));
  }
}

export function createWindow(store: Store, target: OpenTarget | null): BrowserWindow {
  const themeId = store.getSettings().theme;
  const state = visibleState(store.getWindowState());
  const offset = BrowserWindow.getAllWindows().length > 0 ? 32 : 0;
  const isMac = process.platform === 'darwin';

  const window = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x === undefined ? undefined : state.x + offset,
    y: state.y === undefined ? undefined : state.y + offset,
    minWidth: 640,
    minHeight: 420,
    show: false,
    backgroundColor: themeById(themeId).colors.ink,
    title: 'Nexium Studio',
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac
      ? { trafficLightPosition: { x: 14, y: 12 } }
      : { titleBarOverlay: overlayFor(themeId) }),
    ...(process.platform === 'linux' ? { icon: join(__dirname, '../renderer/icon.png') } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  if (target) launchTargets.set(window.webContents.id, target);
  if (state.maximized) window.maximize();
  window.once('ready-to-show', () => window.show());

  // Links open in the system browser; the window itself never navigates away.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== window.webContents.getURL()) event.preventDefault();
  });

  window.on('close', (event) => {
    const { webContents } = window;
    if (closing.has(window) || webContents.isCrashed() || webContents.isLoadingMainFrame()) {
      store.setWindowState({ ...window.getNormalBounds(), maximized: window.isMaximized() });
      return;
    }
    // Let the page ask about unsaved work first.
    event.preventDefault();
    window.webContents.send('window:close-request', null);
  });

  const devUrl = app.isPackaged ? undefined : process.env.NEXIUM_DEV_URL;
  void window.loadURL(devUrl ?? `${APP_ORIGIN}/index.html`);
  return window;
}

export function confirmClose(window: BrowserWindow, proceed: boolean): void {
  if (!proceed) {
    quitting = false;
    return;
  }
  closing.add(window);
  window.close();
  if (quitting) app.quit();
}

/** Ignores a saved position that is no longer on any connected display. */
function visibleState(state: WindowState): WindowState {
  const { x, y } = state;
  if (x === undefined || y === undefined) return state;
  const onScreen = screen.getAllDisplays().some(({ workArea }) => {
    return (
      x < workArea.x + workArea.width - 100 &&
      x + state.width > workArea.x + 100 &&
      y >= workArea.y - 10 &&
      y < workArea.y + workArea.height - 100
    );
  });
  return onScreen ? state : { ...state, x: undefined, y: undefined };
}

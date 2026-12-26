import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron';
import { commandInfo, keysFor, menus, type CommandId, type Keybindings } from '../shared/commands';
import { send } from './ipc';

const roles: Partial<Record<CommandId, MenuItemConstructorOptions['role']>> = {
  'edit.undo': 'undo',
  'edit.redo': 'redo',
  'edit.cut': 'cut',
  'edit.copy': 'copy',
  'edit.paste': 'paste',
  'edit.selectAll': 'selectAll',
  'app.quit': 'quit',
  'view.fullScreen': 'togglefullscreen',
};

/**
 * macOS gets a native menu bar. Windows and Linux draw their menus inside the
 * window, so the native menu is removed there.
 */
export function installMenu(openWindow: () => void, custom: Keybindings): void {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }

  const run = (command: CommandId) => () => {
    const window = BrowserWindow.getFocusedWindow();
    if (window) send(window.webContents, 'menu:command', { command });
    else openWindow();
  };

  const item = (command: CommandId): MenuItemConstructorOptions => {
    // A role brings its own shortcut, so a changed one needs a plain item.
    const role = Object.hasOwn(custom, command) ? undefined : roles[command];
    if (role) return { role };
    return {
      label: commandInfo[command].title,
      accelerator: toAccelerator(keysFor(command, 'darwin', custom)),
      click: run(command),
    };
  };

  const template: MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        item('help.settings'),
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    ...menus.map((menu) => ({
      label: menu.label,
      submenu: menu.items
        .filter((entry) => entry !== 'app.quit' && entry !== 'help.settings')
        .map((entry) => (entry === '-' ? { type: 'separator' as const } : item(entry))),
    })),
    { role: 'windowMenu' },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function toAccelerator(keys: string | undefined): string | undefined {
  if (!keys) return undefined;
  const names: Record<string, string> = {
    mod: 'Command',
    ctrl: 'Control',
    alt: 'Option',
    shift: 'Shift',
    tab: 'Tab',
  };
  const special: Record<string, string> = {
    arrowup: 'Up',
    arrowdown: 'Down',
    arrowleft: 'Left',
    arrowright: 'Right',
    space: 'Space',
    enter: 'Enter',
    pageup: 'PageUp',
    pagedown: 'PageDown',
    home: 'Home',
    end: 'End',
    insert: 'Insert',
    delete: 'Delete',
    backspace: 'Backspace',
  };
  const parts = keys.split('+');
  const key = parts.at(-1)!;
  // Electron throws on a key name it does not know.
  if (key.length > 1 && key !== 'tab' && !special[key] && !/^f\d+$/.test(key)) return undefined;
  return parts.map((part) => names[part] ?? special[part] ?? part.toUpperCase()).join('+');
}

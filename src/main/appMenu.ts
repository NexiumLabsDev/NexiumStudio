import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron';
import { commandInfo, keysFor, menus, type CommandId } from '../shared/commands';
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
export function installMenu(openWindow: () => void): void {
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
    const role = roles[command];
    if (role) return { role };
    return {
      label: commandInfo[command].title,
      accelerator: toAccelerator(keysFor(command, 'darwin')),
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
  return keys
    .split('+')
    .map((key) => names[key] ?? key.toUpperCase())
    .join('+');
}

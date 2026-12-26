/**
 * Every user-facing command, with its default shortcut. The menus, the command
 * palette, the shortcuts page and the key handler all read from this list.
 *
 * `mod` is Ctrl on Windows and Linux, Cmd on macOS.
 */
export interface CommandInfo {
  title: string;
  category: string;
  keys?: string;
  /** Alternative shortcut used on macOS. */
  macKeys?: string;
  /** Keep the shortcut active while the terminal has focus. */
  inTerminal?: boolean;
  /** Shortcut is handled by the editor itself; listed for reference. */
  native?: boolean;
}

const define = <T extends Record<string, CommandInfo>>(commands: T) => commands;

export const commandInfo = define({
  'file.new': { title: 'New File', category: 'File', keys: 'mod+n' },
  'file.newProject': { title: 'New Project…', category: 'File' },
  'file.saveTemplate': { title: 'Save Folder as Template…', category: 'File' },
  'file.open': { title: 'Open File…', category: 'File', keys: 'mod+o' },
  'file.openFolder': { title: 'Open Folder…', category: 'File', keys: 'mod+alt+o' },
  'file.clone': { title: 'Clone Repository…', category: 'File' },
  'file.save': { title: 'Save', category: 'File', keys: 'mod+s' },
  'file.saveAs': { title: 'Save As…', category: 'File', keys: 'mod+shift+s' },
  'file.saveAll': { title: 'Save All', category: 'File', keys: 'mod+alt+s' },
  'file.revert': { title: 'Revert File', category: 'File' },
  'file.closeTab': { title: 'Close Tab', category: 'File', keys: 'mod+w' },
  'file.closeAll': { title: 'Close All Tabs', category: 'File' },
  'file.closeFolder': { title: 'Close Folder', category: 'File' },
  'window.new': { title: 'New Window', category: 'File', keys: 'mod+shift+n', inTerminal: true },
  'window.close': { title: 'Close Window', category: 'File', keys: 'mod+shift+w' },
  'app.quit': { title: 'Exit', category: 'File' },

  'edit.undo': { title: 'Undo', category: 'Edit', keys: 'mod+z', native: true },
  'edit.redo': {
    title: 'Redo',
    category: 'Edit',
    keys: 'mod+y',
    macKeys: 'mod+shift+z',
    native: true,
  },
  'edit.cut': { title: 'Cut', category: 'Edit', keys: 'mod+x', native: true },
  'edit.copy': { title: 'Copy', category: 'Edit', keys: 'mod+c', native: true },
  'edit.paste': { title: 'Paste', category: 'Edit', keys: 'mod+v', native: true },
  'edit.selectAll': { title: 'Select All', category: 'Edit', keys: 'mod+a', native: true },
  'edit.find': { title: 'Find', category: 'Edit', keys: 'mod+f', native: true },
  'edit.replace': {
    title: 'Replace',
    category: 'Edit',
    keys: 'mod+h',
    macKeys: 'mod+alt+f',
    native: true,
  },
  'edit.toggleComment': {
    title: 'Toggle Line Comment',
    category: 'Edit',
    keys: 'mod+/',
    native: true,
  },
  'edit.format': { title: 'Format Document', category: 'Edit', keys: 'shift+alt+f' },
  'edit.findInFiles': {
    title: 'Search in Files',
    category: 'Edit',
    keys: 'mod+shift+f',
    inTerminal: true,
  },

  'view.commandPalette': {
    title: 'Command Palette…',
    category: 'View',
    keys: 'mod+shift+p',
    inTerminal: true,
  },
  'view.explorer': { title: 'Explorer', category: 'View', keys: 'mod+shift+e', inTerminal: true },
  'view.search': { title: 'Search', category: 'View' },
  'view.git': { title: 'Source Control', category: 'View', keys: 'mod+shift+g', inTerminal: true },
  'view.run': { title: 'Run', category: 'View', keys: 'mod+shift+d', inTerminal: true },
  'view.problems': { title: 'Problems', category: 'View', keys: 'mod+shift+m', inTerminal: true },
  'view.toggleSidebar': { title: 'Toggle Side Bar', category: 'View', keys: 'mod+b' },
  'view.togglePanel': {
    title: 'Toggle Bottom Panel',
    category: 'View',
    keys: 'mod+j',
    inTerminal: true,
  },
  'view.splitEditor': { title: 'Split Editor Right', category: 'View', keys: 'mod+\\' },
  'view.markdownPreview': { title: 'Markdown Preview', category: 'View', keys: 'mod+shift+v' },
  'view.wordWrap': { title: 'Toggle Word Wrap', category: 'View', keys: 'alt+z' },
  'view.minimap': { title: 'Toggle Minimap', category: 'View' },
  'view.zoomIn': { title: 'Zoom In', category: 'View', keys: 'mod+=', inTerminal: true },
  'view.zoomOut': { title: 'Zoom Out', category: 'View', keys: 'mod+-', inTerminal: true },
  'view.zoomReset': { title: 'Reset Zoom', category: 'View', keys: 'mod+0', inTerminal: true },
  'view.fullScreen': {
    title: 'Toggle Full Screen',
    category: 'View',
    keys: 'f11',
    macKeys: 'ctrl+mod+f',
    inTerminal: true,
  },
  'view.theme': { title: 'Color Theme…', category: 'View' },
  'view.devTools': { title: 'Developer Tools', category: 'View', keys: 'mod+alt+i' },

  'go.file': { title: 'Go to File…', category: 'Go', keys: 'mod+p', inTerminal: true },
  'go.line': { title: 'Go to Line…', category: 'Go', keys: 'mod+g' },
  'go.symbol': { title: 'Go to Symbol…', category: 'Go', keys: 'mod+shift+o' },
  'go.definition': { title: 'Go to Definition', category: 'Go', keys: 'f12', native: true },
  'go.nextTab': { title: 'Next Tab', category: 'Go', keys: 'ctrl+tab', inTerminal: true },
  'go.previousTab': {
    title: 'Previous Tab',
    category: 'Go',
    keys: 'ctrl+shift+tab',
    inTerminal: true,
  },

  'run.project': { title: 'Run Project', category: 'Run', keys: 'f5', inTerminal: true },
  'run.file': { title: 'Run Current File', category: 'Run', keys: 'mod+f5', inTerminal: true },
  'run.stop': { title: 'Stop Running Task', category: 'Run', keys: 'shift+f5', inTerminal: true },

  'terminal.new': {
    title: 'New Terminal',
    category: 'Terminal',
    keys: 'ctrl+shift+`',
    inTerminal: true,
  },
  'terminal.toggle': {
    title: 'Toggle Terminal',
    category: 'Terminal',
    keys: 'ctrl+`',
    inTerminal: true,
  },
  'terminal.clear': { title: 'Clear Terminal', category: 'Terminal' },
  'terminal.kill': { title: 'Kill Terminal', category: 'Terminal' },
  'terminal.selectShell': { title: 'Select Default Shell…', category: 'Terminal' },

  'git.refresh': { title: 'Git: Refresh', category: 'Git' },
  'git.checkout': { title: 'Git: Switch Branch…', category: 'Git' },
  'git.pull': { title: 'Git: Pull', category: 'Git' },
  'git.push': { title: 'Git: Push', category: 'Git' },

  'help.settings': { title: 'Settings', category: 'Preferences', keys: 'mod+,', inTerminal: true },
  'help.shortcuts': { title: 'Keyboard Shortcuts', category: 'Help' },
  'help.welcome': { title: 'Welcome', category: 'Help' },
  'help.website': { title: 'Nexium Labs Website', category: 'Help' },
  'help.checkUpdates': { title: 'Check for Updates', category: 'Help' },
});

export type CommandId = keyof typeof commandInfo;

/** The user's own shortcuts by command. An empty string means "no shortcut". */
export type Keybindings = Record<string, string>;

export function keysFor(id: CommandId, platform: string, custom?: Keybindings): string | undefined {
  const info: CommandInfo = commandInfo[id];
  if (!info.native && custom && Object.hasOwn(custom, id)) return custom[id] || undefined;
  return platform === 'darwin' ? (info.macKeys ?? info.keys) : info.keys;
}

export type MenuItem = CommandId | '-';

export interface Menu {
  label: string;
  items: MenuItem[];
}

export const menus: Menu[] = [
  {
    label: 'File',
    items: [
      'file.new',
      'file.newProject',
      'window.new',
      '-',
      'file.open',
      'file.openFolder',
      'file.clone',
      '-',
      'file.save',
      'file.saveAs',
      'file.saveAll',
      'file.revert',
      'file.saveTemplate',
      '-',
      'help.settings',
      '-',
      'file.closeTab',
      'file.closeFolder',
      'window.close',
      'app.quit',
    ],
  },
  {
    label: 'Edit',
    items: [
      'edit.undo',
      'edit.redo',
      '-',
      'edit.cut',
      'edit.copy',
      'edit.paste',
      'edit.selectAll',
      '-',
      'edit.find',
      'edit.replace',
      'edit.findInFiles',
      '-',
      'edit.toggleComment',
      'edit.format',
    ],
  },
  {
    label: 'View',
    items: [
      'view.commandPalette',
      '-',
      'view.explorer',
      'view.search',
      'view.git',
      'view.run',
      'view.problems',
      '-',
      'view.toggleSidebar',
      'view.togglePanel',
      'view.splitEditor',
      'view.markdownPreview',
      '-',
      'view.wordWrap',
      'view.minimap',
      'view.theme',
      '-',
      'view.zoomIn',
      'view.zoomOut',
      'view.zoomReset',
      'view.fullScreen',
    ],
  },
  {
    label: 'Go',
    items: [
      'go.file',
      'go.symbol',
      'go.line',
      'go.definition',
      '-',
      'go.nextTab',
      'go.previousTab',
    ],
  },
  {
    label: 'Run',
    items: ['run.project', 'run.file', 'run.stop'],
  },
  {
    label: 'Terminal',
    items: [
      'terminal.new',
      'terminal.toggle',
      'terminal.clear',
      'terminal.kill',
      '-',
      'terminal.selectShell',
    ],
  },
  {
    label: 'Help',
    items: [
      'help.welcome',
      'help.shortcuts',
      'view.devTools',
      '-',
      'help.checkUpdates',
      'help.website',
    ],
  },
];

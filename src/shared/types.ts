export type Platform = 'win32' | 'darwin' | 'linux';

export interface BootInfo {
  version: string;
  platform: Platform;
  /** Folder or file passed on the command line, if any. */
  openPath: OpenTarget | null;
  settings: Settings;
  recent: string[];
}

export interface OpenTarget {
  path: string;
  kind: 'file' | 'directory';
}

export interface DirEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  isSymlink: boolean;
}

export type Encoding = 'utf8' | 'utf8bom' | 'utf16le' | 'utf16be' | 'latin1';

export type FileContent =
  | { kind: 'text'; content: string; encoding: Encoding; mtime: number }
  | { kind: 'binary'; size: number }
  | { kind: 'too-large'; size: number };

export type WriteResult =
  { ok: true; mtime: number; encoding: Encoding } | { ok: false; reason: 'changed-on-disk' };

export interface SearchQuery {
  text: string;
  isRegex: boolean;
  matchCase: boolean;
  wholeWord: boolean;
  include: string;
  exclude: string;
}

export interface SearchMatch {
  /** 1-based, ready for the editor. */
  line: number;
  column: number;
  length: number;
  preview: string;
  /** Offset of the match inside `preview`. */
  previewColumn: number;
}

export interface SearchFileResult {
  path: string;
  relativePath: string;
  matches: SearchMatch[];
}

export interface SearchResponse {
  files: SearchFileResult[];
  matchCount: number;
  truncated: boolean;
}

export type ChangeStatus = 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked' | 'conflict';

export interface GitChange {
  path: string;
  relativePath: string;
  originalPath?: string;
  status: ChangeStatus;
}

export type GitStatus =
  | { state: 'no-git' }
  | { state: 'no-repo' }
  | {
      state: 'repo';
      root: string;
      branch: string;
      detached: boolean;
      hasCommits: boolean;
      upstream: string | null;
      ahead: number;
      behind: number;
      staged: GitChange[];
      unstaged: GitChange[];
    };

export interface GitDiff {
  original: string;
  modified: string;
}

export interface ShellProfile {
  id: string;
  name: string;
  path: string;
  args: string[];
}

export interface TerminalOptions {
  cwd: string | null;
  cols: number;
  rows: number;
  shellId?: string;
  /** Runs this command instead of an interactive shell. */
  command?: string;
}

export interface TerminalInfo {
  id: number;
  title: string;
}

export interface RunTarget {
  id: string;
  group: string;
  label: string;
  command: string;
  cwd: string;
}

export interface Settings {
  fontSize: number;
  fontFamily: string;
  fontLigatures: boolean;
  tabSize: number;
  insertSpaces: boolean;
  wordWrap: boolean;
  minimap: boolean;
  lineNumbers: boolean;
  renderWhitespace: boolean;
  stickyScroll: boolean;
  bracketColors: boolean;
  autoSave: 'off' | 'afterDelay' | 'onFocusChange';
  formatOnSave: boolean;
  trimTrailingWhitespace: boolean;
  insertFinalNewline: boolean;
  terminalFontSize: number;
  defaultShell: string;
  restoreSession: boolean;
  confirmDelete: boolean;
  discordPresence: boolean;
  discordShowNames: boolean;
  checkForUpdates: boolean;
  /** Id of a theme in `shared/themes`. */
  theme: string;
  /** Changed shortcuts by command id. */
  keybindings: Record<string, string>;
}

export const defaultSettings: Settings = {
  fontSize: 14,
  fontFamily: "'Geist Mono Variable', Consolas, 'SF Mono', Menlo, monospace",
  fontLigatures: true,
  tabSize: 4,
  insertSpaces: true,
  wordWrap: false,
  minimap: true,
  lineNumbers: true,
  renderWhitespace: false,
  stickyScroll: true,
  bracketColors: true,
  autoSave: 'off',
  formatOnSave: false,
  trimTrailingWhitespace: false,
  insertFinalNewline: false,
  terminalFontSize: 13,
  defaultShell: '',
  restoreSession: true,
  confirmDelete: true,
  discordPresence: true,
  discordShowNames: true,
  checkForUpdates: true,
  theme: 'nexium',
  keybindings: {},
};

/** A release newer than the running app. */
export interface UpdateState {
  version: string;
  /** The release page on GitHub. */
  page: string;
  /** False where the app cannot replace itself and has to be downloaded by hand. */
  canInstall: boolean;
  /** Percent downloaded, or null when no download is running. */
  progress: number | null;
}

export interface TemplateInfo {
  id: string;
  name: string;
  description: string;
  /** A program the project needs that is not installed. */
  missing: string | null;
  /** The folder of a user's own template; null for built in ones. */
  path: string | null;
}

export interface NewProject {
  templateId: string;
  name: string;
  /** The folder the project folder is created in. */
  location: string;
}

export interface ProjectCreated {
  path: string;
  /** Command that installs its dependencies, if it has any. */
  install: string | null;
}

/** What a window is showing, for the Discord status. */
export interface PresenceContext {
  folder: string | null;
  file: string | null;
  action: 'editing' | 'viewing' | 'previewing' | 'reviewing';
}

export interface Session {
  groups: { files: string[]; active: string | null }[];
  expanded: string[];
}

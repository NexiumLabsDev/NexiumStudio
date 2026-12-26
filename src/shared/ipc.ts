/**
 * The complete contract between the renderer and the main process.
 * Adding a feature that needs Node starts here.
 */
import type {
  BootInfo,
  DirEntry,
  Encoding,
  FileContent,
  GitDiff,
  GitStatus,
  NewProject,
  ProjectCreated,
  OpenTarget,
  PresenceContext,
  RunTarget,
  SearchQuery,
  SearchResponse,
  Session,
  Settings,
  ShellProfile,
  TemplateInfo,
  TerminalInfo,
  TerminalOptions,
  UpdateState,
  WriteResult,
} from './types';

export interface Requests {
  'app:boot': () => BootInfo;
  'app:openExternal': (url: string) => void;
  'app:reveal': (path: string) => void;
  'app:openInDefaultApp': (path: string) => void;
  'app:clipboard': (text: string) => void;

  'window:new': () => void;
  'window:close': () => void;
  'window:quit': () => void;
  /** Answers a `window:close-request` event. */
  'window:confirmClose': (proceed: boolean) => void;
  'window:fullscreen': () => void;
  'window:devtools': () => void;

  'dialog:openFolder': () => string | null;
  'dialog:openFile': () => string[];
  'dialog:saveFile': (defaultPath: string) => string | null;

  'workspace:opened': (root: string) => string[];
  'workspace:closed': () => void;
  'workspace:listDirectory': (directory: string) => DirEntry[];
  'workspace:listFiles': (root: string) => string[];
  'workspace:watch': (directories: string[]) => void;
  'workspace:loadSession': (root: string) => Session | null;
  'workspace:saveSession': (root: string, session: Session) => void;

  'fs:stat': (path: string) => OpenTarget | null;
  'fs:read': (path: string) => FileContent;
  'fs:readImage': (path: string) => string;
  'fs:write': (
    path: string,
    content: string,
    encoding: Encoding,
    expectedMtime: number | null,
  ) => WriteResult;
  'fs:createFile': (path: string) => void;
  'fs:createDirectory': (path: string) => void;
  'fs:rename': (from: string, to: string) => void;
  'fs:copy': (from: string, to: string) => void;
  'fs:trash': (path: string) => void;

  'search:run': (root: string, query: SearchQuery) => SearchResponse;
  'search:replace': (
    root: string,
    query: SearchQuery,
    replacement: string,
    paths: string[],
  ) => number;

  'git:status': (root: string) => GitStatus;
  'git:diff': (root: string, path: string, staged: boolean) => GitDiff;
  'git:stage': (root: string, paths: string[]) => void;
  'git:unstage': (root: string, paths: string[]) => void;
  'git:discard': (root: string, paths: string[]) => void;
  'git:commit': (root: string, message: string) => void;
  'git:branches': (root: string) => string[];
  'git:checkout': (root: string, branch: string) => void;
  'git:createBranch': (root: string, branch: string) => void;
  'git:init': (root: string) => void;
  'git:pull': (root: string) => string;
  'git:push': (root: string) => string;

  'terminal:shells': () => ShellProfile[];
  'terminal:create': (options: TerminalOptions) => TerminalInfo;
  'terminal:write': (id: number, data: string) => void;
  'terminal:resize': (id: number, cols: number, rows: number) => void;
  'terminal:kill': (id: number) => void;

  'run:targets': (root: string | null, activeFile: string | null) => RunTarget[];

  'settings:update': (changes: Partial<Settings>) => Settings;
  'recent:clear': () => void;
  'update:state': () => UpdateState | null;
  'update:check': () => UpdateState | null;
  'update:install': () => void;
  'templates:list': () => TemplateInfo[];
  /** Where new projects go unless the user picks somewhere else. */
  'templates:location': () => string;
  /** The folder holding the user's templates, created if needed. */
  'templates:directory': () => string;
  'templates:create': (project: NewProject) => ProjectCreated;
  'templates:save': (folder: string, name: string, description: string) => void;
  'templates:remove': (id: string) => void;
  'presence:update': (context: PresenceContext) => void;
}

export interface Events {
  'terminal:data': { id: number; data: string };
  'terminal:exit': { id: number; exitCode: number };
  /** A watched directory changed. */
  'fs:changed': { directory: string };
  'menu:command': { command: string };
  'window:close-request': null;
  'app:open': OpenTarget;
  'settings:changed': Settings;
  'update:changed': UpdateState | null;
}

export type RequestChannel = keyof Requests;
export type EventChannel = keyof Events;

export interface NexiumBridge {
  platform: NodeJS.Platform;
  invoke<K extends RequestChannel>(
    channel: K,
    ...args: Parameters<Requests[K]>
  ): Promise<ReturnType<Requests[K]>>;
  on<K extends EventChannel>(channel: K, listener: (payload: Events[K]) => void): () => void;
  getPathForFile(file: File): string;
  zoom(delta: number): void;
}

export const eventChannels: readonly EventChannel[] = [
  'terminal:data',
  'terminal:exit',
  'fs:changed',
  'menu:command',
  'window:close-request',
  'app:open',
  'settings:changed',
  'update:changed',
];

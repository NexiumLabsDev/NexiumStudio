import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { cleanKeybindings } from '../shared/shortcuts';
import { defaultSettings, type Session, type Settings } from '../shared/types';

export interface WindowState {
  width: number;
  height: number;
  x?: number;
  y?: number;
  maximized?: boolean;
}

interface State {
  window: WindowState;
  recent: string[];
  /** Reopened at the next start, unless the folder was closed. */
  lastFolder: string | null;
  sessions: Record<string, Session>;
}

const MAX_RECENT = 12;
const MAX_SESSIONS = 30;

/** Small JSON files in the user data directory. */
export class Store {
  private readonly settingsFile: string;
  private readonly stateFile: string;
  private settings: Settings;
  private state: State;

  constructor(directory: string) {
    this.settingsFile = join(directory, 'settings.json');
    this.stateFile = join(directory, 'state.json');
    this.settings = sanitize(readJson(this.settingsFile));
    this.state = {
      window: { width: 1360, height: 860 },
      recent: [],
      lastFolder: null,
      sessions: {},
      ...(readJson(this.stateFile) as Partial<State>),
    };
  }

  getSettings(): Settings {
    return this.settings;
  }

  updateSettings(changes: Partial<Settings>): Settings {
    this.settings = sanitize({ ...this.settings, ...changes });
    writeJson(this.settingsFile, this.settings);
    return this.settings;
  }

  getWindowState(): WindowState {
    return this.state.window;
  }

  setWindowState(window: WindowState): void {
    this.state.window = window;
    this.save();
  }

  getRecent(): string[] {
    return this.state.recent;
  }

  getLastFolder(): string | null {
    return this.state.lastFolder;
  }

  clearLastFolder(): void {
    this.state.lastFolder = null;
    this.save();
  }

  addRecent(folder: string): string[] {
    this.state.lastFolder = folder;
    this.state.recent = [folder, ...this.state.recent.filter((item) => item !== folder)].slice(
      0,
      MAX_RECENT,
    );
    this.save();
    return this.state.recent;
  }

  clearRecent(): void {
    this.state.recent = [];
    this.save();
  }

  getSession(root: string): Session | null {
    return this.state.sessions[root] ?? null;
  }

  setSession(root: string, session: Session): void {
    delete this.state.sessions[root];
    this.state.sessions[root] = session;
    const roots = Object.keys(this.state.sessions);
    for (const stale of roots.slice(0, Math.max(0, roots.length - MAX_SESSIONS))) {
      delete this.state.sessions[stale];
    }
    this.save();
  }

  private save(): void {
    writeJson(this.stateFile, this.state);
  }
}

/** Drops unknown keys and values whose type does not match the default. */
function sanitize(input: unknown): Settings {
  const result: Record<string, unknown> = { ...defaultSettings };
  if (input && typeof input === 'object') {
    for (const [key, value] of Object.entries(input)) {
      if (key in defaultSettings && typeof value === typeof result[key]) result[key] = value;
    }
  }
  const settings = result as unknown as Settings;
  settings.keybindings = cleanKeybindings(settings.keybindings);
  settings.fontSize = clamp(settings.fontSize, 8, 40);
  settings.terminalFontSize = clamp(settings.terminalFontSize, 8, 40);
  settings.tabSize = clamp(Math.round(settings.tabSize), 1, 8);
  return settings;
}

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}

function writeJson(file: string, value: unknown): void {
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 2));
    renameSync(`${file}.tmp`, file);
  } catch (error) {
    console.error(`Could not save ${file}:`, error);
  }
}

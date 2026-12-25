/**
 * One Monaco model per open file, plus the metadata the UI needs to show it.
 * Models are shared, so the same file in two editor groups stays in sync.
 */
import { create } from 'zustand';
import type { Encoding, FileContent } from '../../shared/types';
import { invoke } from '../lib/bridge';
import { isUntitled } from '../lib/paths';
import { pinTabs } from '../state/editors';
import { useSettings } from '../state/settings';
import { languageFor, monaco } from './monaco';

export interface DocumentInfo {
  path: string;
  status: 'loading' | 'ready' | 'binary' | 'too-large' | 'error';
  dirty: boolean;
  /** The file no longer exists on disk. */
  deleted: boolean;
  encoding: Encoding;
  mtime: number | null;
  message?: string;
  language: string;
}

export const useDocuments = create<{ byPath: Record<string, DocumentInfo> }>(() => ({
  byPath: {},
}));

interface Model {
  model: monaco.editor.ITextModel;
  savedVersion: number;
}

const models = new Map<string, Model>();
const loading = new Map<string, Promise<void>>();

export const getModel = (path: string) => models.get(path)?.model ?? null;
export const getDocument = (path: string) => useDocuments.getState().byPath[path];
export const dirtyPaths = () =>
  Object.values(useDocuments.getState().byPath)
    .filter((doc) => doc.dirty)
    .map((doc) => doc.path);

function patch(path: string, changes: Partial<DocumentInfo>): void {
  useDocuments.setState((state) => {
    const current = state.byPath[path];
    if (!current) return state;
    return { byPath: { ...state.byPath, [path]: { ...current, ...changes } } };
  });
}

function add(info: DocumentInfo): void {
  useDocuments.setState((state) => ({ byPath: { ...state.byPath, [info.path]: info } }));
}

const blank = (path: string): DocumentInfo => ({
  path,
  status: 'loading',
  dirty: false,
  deleted: false,
  encoding: 'utf8',
  mtime: null,
  language: 'plaintext',
});

function createModel(path: string, content: string, language?: string): void {
  const uri = isUntitled(path) ? monaco.Uri.parse(path) : monaco.Uri.file(path);
  monaco.editor.getModel(uri)?.dispose();
  const model = monaco.editor.createModel(content, language ?? languageFor(path), uri);
  const settings = useSettings.getState();
  model.updateOptions({ tabSize: settings.tabSize, insertSpaces: settings.insertSpaces });
  model.detectIndentation(settings.insertSpaces, settings.tabSize);

  const entry: Model = { model, savedVersion: model.getAlternativeVersionId() };
  models.set(path, entry);
  model.onDidChangeContent(() => {
    const dirty = model.getAlternativeVersionId() !== entry.savedVersion;
    if (getDocument(path)?.dirty !== dirty) patch(path, { dirty });
    if (dirty) pinTabs(path);
  });
  model.onDidChangeLanguage(() => patch(path, { language: model.getLanguageId() }));
  patch(path, { language: model.getLanguageId() });
}

export function createUntitled(path: string): void {
  add(blank(path));
  createModel(path, '', 'plaintext');
  patch(path, { status: 'ready' });
}

export function openDocument(path: string): Promise<void> {
  if (getDocument(path)) return loading.get(path) ?? Promise.resolve();
  add(blank(path));
  const task = load(path).finally(() => loading.delete(path));
  loading.set(path, task);
  return task;
}

async function load(path: string): Promise<void> {
  let file: FileContent;
  try {
    file = await invoke('fs:read', path);
  } catch (error) {
    patch(path, { status: 'error', message: (error as Error).message });
    return;
  }
  // The tab may have been closed while the file was being read.
  if (!getDocument(path)) return;

  if (file.kind !== 'text') {
    patch(path, { status: file.kind });
    return;
  }
  createModel(path, file.content);
  patch(path, { status: 'ready', encoding: file.encoding, mtime: file.mtime });
}

/** Replaces the buffer with what is on disk, keeping undo history. */
function apply(path: string, content: string): void {
  const entry = models.get(path);
  if (!entry) return;
  const { model } = entry;
  if (model.getValue() !== content) {
    model.pushStackElement();
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text: content }], () => null);
    model.pushStackElement();
  }
  entry.savedVersion = model.getAlternativeVersionId();
  patch(path, { dirty: false, deleted: false });
}

export async function revertDocument(path: string): Promise<void> {
  if (isUntitled(path) || !models.has(path)) return;
  const file = await invoke('fs:read', path);
  if (file.kind !== 'text') return;
  apply(path, file.content);
  patch(path, { encoding: file.encoding, mtime: file.mtime });
}

/** Called when the folder containing an open file changes. */
export async function syncWithDisk(path: string): Promise<void> {
  const doc = getDocument(path);
  if (!doc || doc.status !== 'ready' || isUntitled(path)) return;

  const exists = await invoke('fs:stat', path);
  if (!exists) {
    patch(path, { deleted: true });
    return;
  }
  const file = await invoke('fs:read', path).catch(() => null);
  if (file?.kind !== 'text') return;
  const current = getDocument(path);
  if (!current) return;

  if (file.mtime === current.mtime) {
    patch(path, { deleted: false });
  } else if (!current.dirty) {
    apply(path, file.content);
    patch(path, { mtime: file.mtime, encoding: file.encoding });
  }
  // Unsaved edits are kept; saving will report the conflict.
}

export async function writeDocument(
  path: string,
  target: string = path,
  force = false,
): Promise<'saved' | 'conflict'> {
  const entry = models.get(path);
  const doc = getDocument(path);
  if (!entry || !doc) return 'saved';

  const settings = useSettings.getState();
  tidy(entry.model, settings.trimTrailingWhitespace, settings.insertFinalNewline);
  const version = entry.model.getAlternativeVersionId();
  const expected = force || target !== path || doc.deleted ? null : doc.mtime;
  const result = await invoke('fs:write', target, entry.model.getValue(), doc.encoding, expected);
  if (!result.ok) return 'conflict';

  if (target === path) {
    entry.savedVersion = version;
    patch(path, {
      mtime: result.mtime,
      encoding: result.encoding,
      deleted: false,
      dirty: entry.model.getAlternativeVersionId() !== version,
    });
  }
  return 'saved';
}

function tidy(model: monaco.editor.ITextModel, trim: boolean, finalNewline: boolean): void {
  const edits: monaco.editor.IIdentifiedSingleEditOperation[] = [];
  if (trim && model.getLanguageId() !== 'markdown') {
    for (let line = 1; line <= model.getLineCount(); line++) {
      const text = model.getLineContent(line);
      const end = text.trimEnd().length;
      if (end < text.length) {
        edits.push({ range: new monaco.Range(line, end + 1, line, text.length + 1), text: '' });
      }
    }
  }
  const last = model.getLineCount();
  if (finalNewline && model.getLineContent(last).trim() !== '') {
    const column = model.getLineMaxColumn(last);
    edits.push({ range: new monaco.Range(last, column, last, column), text: model.getEOL() });
  }
  if (edits.length > 0) model.pushEditOperations([], edits, () => null);
}

export function setEncoding(path: string, encoding: Encoding): void {
  patch(path, { encoding, dirty: true });
  const entry = models.get(path);
  if (entry) entry.savedVersion = -1;
}

export function disposeDocument(path: string): void {
  models.get(path)?.model.dispose();
  models.delete(path);
  useDocuments.setState((state) => {
    const byPath = { ...state.byPath };
    delete byPath[path];
    return { byPath };
  });
}

/** Moves an open document to a new path, carrying unsaved edits with it. */
export function moveDocument(from: string, to: string): void {
  const doc = getDocument(from);
  const entry = models.get(from);
  if (!doc) return;
  const content = entry?.model.getValue();
  const dirty = doc.dirty;
  disposeDocument(from);
  add({ ...doc, path: to, deleted: false });
  if (content === undefined) return;

  createModel(to, content);
  if (dirty) {
    models.get(to)!.savedVersion = -1;
    patch(to, { dirty: true });
  }
}

export function applyIndentation(): void {
  const { tabSize, insertSpaces } = useSettings.getState();
  for (const { model } of models.values()) model.updateOptions({ tabSize, insertSpaces });
}

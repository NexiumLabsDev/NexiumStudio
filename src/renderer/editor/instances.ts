/** The live editor widgets, so menus and commands can act on the focused one. */
import { activeGroup } from '../state/editors';
import type { monaco } from './monaco';

const editors = new Map<number, monaco.editor.IStandaloneCodeEditor>();

export function registerEditor(
  groupId: number,
  editor: monaco.editor.IStandaloneCodeEditor,
): () => void {
  editors.set(groupId, editor);
  return () => {
    if (editors.get(groupId) === editor) editors.delete(groupId);
  };
}

export function activeEditor(): monaco.editor.IStandaloneCodeEditor | null {
  return editors.get(activeGroup().id) ?? null;
}

export async function runEditorAction(action: string): Promise<void> {
  const editor = activeEditor();
  if (!editor) return;
  editor.focus();
  const found = editor.getAction(action);
  if (found) await found.run();
  else editor.trigger('command', action, null);
}

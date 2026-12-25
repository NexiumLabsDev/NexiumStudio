import { useEffect, useRef } from 'react';
import { save } from '../../actions/files';
import { getDocument, getModel } from '../../editor/documents';
import { registerEditor } from '../../editor/instances';
import { monaco } from '../../editor/monaco';
import { THEME_NAME } from '../../editor/theme';
import { useEditors } from '../../state/editors';
import { useSettings } from '../../state/settings';
import { useCursor } from '../../state/status';
import type { Settings } from '../../../shared/types';

const viewStates = new Map<string, monaco.editor.ICodeEditorViewState | null>();
const AUTO_SAVE_DELAY = 1000;

function autoSave(path: string, mode: Settings['autoSave']): void {
  const doc = getDocument(path);
  // Untitled files have no mtime and are never saved without being asked.
  if (useSettings.getState().autoSave === mode && doc?.dirty && doc.mtime !== null) {
    void save(path);
  }
}

export function editorOptions(settings: Settings): monaco.editor.IEditorOptions {
  return {
    fontSize: settings.fontSize,
    fontFamily: settings.fontFamily,
    fontLigatures: settings.fontLigatures,
    lineHeight: 1.6,
    wordWrap: settings.wordWrap ? 'on' : 'off',
    minimap: { enabled: settings.minimap },
    lineNumbers: settings.lineNumbers ? 'on' : 'off',
    renderWhitespace: settings.renderWhitespace ? 'all' : 'selection',
    stickyScroll: { enabled: settings.stickyScroll },
    bracketPairColorization: { enabled: settings.bracketColors },
    // Theme colors do not reach a shadow root, which left the right-click menu transparent.
    useShadowDOM: false,
  };
}

function report(editor: monaco.editor.IStandaloneCodeEditor): void {
  const model = editor.getModel();
  const position = editor.getPosition();
  const selection = editor.getSelection();
  if (!model || !position) return;
  useCursor.setState({
    line: position.lineNumber,
    column: position.column,
    selected: selection ? model.getValueLengthInRange(selection) : 0,
    eol: model.getEOL() === '\n' ? 'LF' : 'CRLF',
  });
}

export function CodeEditor({ groupId, path }: { groupId: number; path: string }) {
  const container = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const pathRef = useRef(path);
  const settings = useSettings();
  const active = useEditors((state) => state.activeGroup === groupId);
  const reveal = useEditors((state) => (state.reveal?.path === path ? state.reveal : null));

  useEffect(() => {
    const editor = monaco.editor.create(container.current!, {
      ...editorOptions(useSettings.getState()),
      model: null,
      theme: THEME_NAME,
      automaticLayout: true,
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      smoothScrolling: true,
      scrollBeyondLastLine: true,
      padding: { top: 10 },
      fixedOverflowWidgets: true,
      guides: { indentation: true, bracketPairs: 'active' },
      unicodeHighlight: { ambiguousCharacters: true },
    });
    editorRef.current = editor;
    const unregister = registerEditor(groupId, editor);

    let timer: ReturnType<typeof setTimeout> | undefined;

    const subscriptions = [
      editor.onDidChangeCursorSelection(() => report(editor)),
      editor.onDidChangeModel(() => report(editor)),
      editor.onDidChangeModelContent(() => {
        report(editor);
        clearTimeout(timer);
        const edited = pathRef.current;
        timer = setTimeout(() => autoSave(edited, 'afterDelay'), AUTO_SAVE_DELAY);
      }),
      editor.onDidBlurEditorWidget(() => autoSave(pathRef.current, 'onFocusChange')),
    ];

    return () => {
      clearTimeout(timer);
      viewStates.set(`${groupId}:${pathRef.current}`, editor.saveViewState());
      subscriptions.forEach((subscription) => subscription.dispose());
      unregister();
      editor.dispose();
    };
  }, [groupId]);

  useEffect(() => {
    const editor = editorRef.current!;
    const model = getModel(path);
    if (editor.getModel() === model) return;
    if (editor.getModel()) {
      viewStates.set(`${groupId}:${pathRef.current}`, editor.saveViewState());
      autoSave(pathRef.current, 'onFocusChange');
    }
    pathRef.current = path;
    editor.setModel(model);
    const state = viewStates.get(`${groupId}:${path}`);
    if (state) editor.restoreViewState(state);
    if (active) editor.focus();
  }, [groupId, path, active]);

  useEffect(() => {
    editorRef.current!.updateOptions(editorOptions(settings));
  }, [settings]);

  useEffect(() => {
    const editor = editorRef.current!;
    if (!reveal || !editor.getModel()) return;
    const range = new monaco.Range(
      reveal.line,
      reveal.column,
      reveal.line,
      reveal.column + reveal.length,
    );
    editor.setSelection(range);
    editor.revealRangeInCenter(range);
    editor.focus();
    useEditors.setState({ reveal: null });
  }, [reveal]);

  return <div className="code-editor" ref={container} />;
}

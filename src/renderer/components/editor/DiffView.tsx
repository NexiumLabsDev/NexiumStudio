import { useEffect, useRef, useState } from 'react';
import { languageFor, monaco } from '../../editor/monaco';
import { THEME_NAME } from '../../editor/theme';
import { invoke } from '../../lib/bridge';
import { useGit } from '../../state/git';
import { useSettings } from '../../state/settings';
import { useWorkspace } from '../../state/workspace';
import { editorOptions } from './CodeEditor';

function languageOf(path: string): string | undefined {
  const known = languageFor(path);
  if (known) return known;
  const extension = path.slice(path.lastIndexOf('.'));
  return monaco.languages
    .getLanguages()
    .find((language) => language.extensions?.includes(extension))?.id;
}

export function DiffView({ path, staged }: { path: string; staged: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');
  const root = useWorkspace((state) => state.root);
  const status = useGit((state) => state.status);
  const models = useRef<monaco.editor.IDiffEditorModel | null>(null);

  useEffect(() => {
    const editor = monaco.editor.createDiffEditor(container.current!, {
      ...editorOptions(useSettings.getState()),
      theme: THEME_NAME,
      automaticLayout: true,
      readOnly: true,
      originalEditable: false,
      renderSideBySide: true,
      scrollBeyondLastLine: false,
    });
    const language = languageOf(path);
    const pair = {
      original: monaco.editor.createModel('', language),
      modified: monaco.editor.createModel('', language),
    };
    models.current = pair;
    editor.setModel(pair);
    return () => {
      editor.dispose();
      pair.original.dispose();
      pair.modified.dispose();
      models.current = null;
    };
  }, [path]);

  useEffect(() => {
    if (!root) return;
    let cancelled = false;
    invoke('git:diff', root, path, staged).then(
      ({ original, modified }) => {
        const pair = models.current;
        if (cancelled || !pair) return;
        if (pair.original.getValue() !== original) pair.original.setValue(original);
        if (pair.modified.getValue() !== modified) pair.modified.setValue(modified);
      },
      (failure: Error) => !cancelled && setError(failure.message),
    );
    return () => {
      cancelled = true;
    };
  }, [root, path, staged, status]);

  if (error) return <div className="placeholder">{error}</div>;
  return <div className="code-editor" ref={container} />;
}

import { CircleArrowUp, CircleX, GitBranch, TriangleAlert } from 'lucide-react';
import type { Encoding } from '../../../shared/types';
import { switchBranch } from '../../actions/git';
import { runCommand } from '../../commands/handlers';
import { setEncoding, useDocuments } from '../../editor/documents';
import { monaco } from '../../editor/monaco';
import { activeEditor } from '../../editor/instances';
import { useEditors } from '../../state/editors';
import { useGit } from '../../state/git';
import { showPanel } from '../../state/layout';
import { pick } from '../../state/overlay';
import { updateSettings, useSettings } from '../../state/settings';
import { useCursor, useProblemCounts } from '../../state/status';
import { showUpdateNotice, useUpdate } from '../../state/update';

const encodingNames: Record<Encoding, string> = {
  utf8: 'UTF-8',
  utf8bom: 'UTF-8 with BOM',
  utf16le: 'UTF-16 LE',
  utf16be: 'UTF-16 BE',
  latin1: 'Western (Latin-1)',
};

export function StatusBar() {
  const git = useGit((state) => state.status);
  const busy = useGit((state) => state.busy);
  const { errors, warnings } = useProblemCounts();
  const path = useEditors((state) => {
    const group = state.groups.find((item) => item.id === state.activeGroup);
    const tab = group?.tabs.find((item) => item.id === group.activeId);
    return tab?.kind === 'file' ? tab.path! : null;
  });
  const doc = useDocuments((state) => (path ? state.byPath[path] : undefined));
  const update = useUpdate((state) => state.update);

  return (
    <footer className="status-bar">
      {git?.state === 'repo' && (
        <button type="button" className="status-branch" onClick={() => void switchBranch()}>
          <GitBranch size={12} />
          {git.branch}
          {busy && <span className="spinner" />}
          {git.ahead > 0 && <span>↑{git.ahead}</span>}
          {git.behind > 0 && <span>↓{git.behind}</span>}
        </button>
      )}
      <button type="button" title="Problems" onClick={() => showPanel('problems')}>
        <CircleX size={12} /> {errors}
        <TriangleAlert size={12} /> {warnings}
      </button>
      <div className="spacer" />
      {update && (
        <button type="button" className="status-update" onClick={showUpdateNotice}>
          <CircleArrowUp size={12} />
          Update available
        </button>
      )}
      {doc?.status === 'ready' && <DocumentStatus path={doc.path} />}
    </footer>
  );
}

function DocumentStatus({ path }: { path: string }) {
  const doc = useDocuments((state) => state.byPath[path]!);
  const cursor = useCursor();
  const tabSize = useSettings((state) => state.tabSize);
  const insertSpaces = useSettings((state) => state.insertSpaces);
  const model = activeEditor()?.getModel();
  const options = model?.getOptions();

  const chooseIndent = async () => {
    const choice = await pick('Indentation', [
      ...[2, 4, 8].map((size) => ({ id: `s${size}`, label: `Spaces: ${size}` })),
      ...[2, 4, 8].map((size) => ({ id: `t${size}`, label: `Tabs: ${size}` })),
    ]);
    if (!choice) return;
    const next = { tabSize: Number(choice.slice(1)), insertSpaces: choice.startsWith('s') };
    updateSettings(next);
    model?.updateOptions(next);
  };

  const chooseEncoding = async () => {
    const choice = await pick(
      'Save with encoding',
      Object.entries(encodingNames).map(([id, label]) => ({ id, label })),
    );
    if (choice) setEncoding(path, choice as Encoding);
  };

  const chooseLanguage = async () => {
    const languages = monaco.languages
      .getLanguages()
      .map((language) => ({ id: language.id, label: language.aliases?.[0] ?? language.id }))
      .sort((a, b) => a.label.localeCompare(b.label));
    const choice = await pick('Select language mode', languages);
    const target = activeEditor()?.getModel();
    if (choice && target) monaco.editor.setModelLanguage(target, choice);
  };

  const toggleEol = () => {
    if (!model) return;
    const next =
      model.getEOL() === '\n'
        ? monaco.editor.EndOfLineSequence.CRLF
        : monaco.editor.EndOfLineSequence.LF;
    model.pushEOL(next);
  };

  const language = monaco.languages.getLanguages().find((item) => item.id === doc.language);

  return (
    <>
      <button type="button" onClick={() => runCommand('go.line')}>
        Ln {cursor.line}, Col {cursor.column}
        {cursor.selected > 0 && ` (${cursor.selected} selected)`}
      </button>
      <button type="button" onClick={() => void chooseIndent()}>
        {(options?.insertSpaces ?? insertSpaces) ? 'Spaces' : 'Tabs'}: {options?.tabSize ?? tabSize}
      </button>
      <button type="button" onClick={() => void chooseEncoding()}>
        {encodingNames[doc.encoding]}
      </button>
      <button type="button" onClick={toggleEol}>
        {cursor.eol}
      </button>
      <button type="button" onClick={() => void chooseLanguage()}>
        {language?.aliases?.[0] ?? doc.language}
      </button>
    </>
  );
}

import { useDocuments } from '../../editor/documents';
import { focusGroup, useEditors, type Group, type Tab } from '../../state/editors';
import { NewProject } from '../pages/NewProject';
import { Shortcuts } from '../pages/Shortcuts';
import { SettingsPage } from '../pages/SettingsPage';
import { Welcome } from '../pages/Welcome';
import { Breadcrumbs } from './Breadcrumbs';
import { CodeEditor } from './CodeEditor';
import { DiffView } from './DiffView';
import { ImageView } from './ImageView';
import { MarkdownPreview } from './MarkdownPreview';
import { TabBar } from './TabBar';

export function EditorGroup({ group, width }: { group: Group; width?: number }) {
  const active = useEditors((state) => state.activeGroup === group.id);
  const tab = group.tabs.find((item) => item.id === group.activeId) ?? null;

  return (
    <section
      id={`group-${group.id}`}
      className={active ? 'editor-group card is-active' : 'editor-group card'}
      style={width ? { flex: `0 0 ${width}px` } : undefined}
      onPointerDownCapture={() => focusGroup(group.id)}
    >
      {group.tabs.length > 0 && <TabBar group={group} />}
      {tab?.path && tab.kind !== 'preview' && <Breadcrumbs tab={tab} />}
      <div className="editor-content">
        <Content groupId={group.id} tab={tab} />
      </div>
    </section>
  );
}

function Content({ groupId, tab }: { groupId: number; tab: Tab | null }) {
  switch (tab?.kind) {
    case 'file':
      return <FileContent groupId={groupId} path={tab.path!} />;
    case 'image':
      return <ImageView key={tab.path} path={tab.path!} />;
    case 'diff':
      return <DiffView key={tab.id} path={tab.path!} staged={tab.staged ?? false} />;
    case 'preview':
      return <MarkdownPreview key={tab.id} path={tab.path!} />;
    case 'settings':
      return <SettingsPage />;
    case 'shortcuts':
      return <Shortcuts />;
    case 'templates':
      return <NewProject />;
    default:
      return <Welcome />;
  }
}

function FileContent({ groupId, path }: { groupId: number; path: string }) {
  const doc = useDocuments((state) => state.byPath[path]);
  const messages = {
    loading: '',
    binary: 'This is a binary file and cannot be shown as text.',
    'too-large': 'This file is larger than 20 MB, which is more than the editor can open.',
    error: doc?.message ?? 'This file could not be opened.',
  };

  if (!doc) return null;
  if (doc.status !== 'ready') return <div className="placeholder">{messages[doc.status]}</div>;
  return <CodeEditor groupId={groupId} path={path} />;
}

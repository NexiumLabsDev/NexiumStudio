import {
  BookOpen,
  Columns2,
  Eye,
  FileDiff,
  Keyboard,
  LayoutTemplate,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { closeTab, closeTabs, openFile } from '../../actions/files';
import { runCommand } from '../../commands/handlers';
import { useDocuments } from '../../editor/documents';
import { invoke } from '../../lib/bridge';
import { basename, isMarkdown, isUntitled, relativeTo } from '../../lib/paths';
import { activateTab, moveTab, pinTabs, type Group, type Tab } from '../../state/editors';
import { changedFiles, useGit } from '../../state/git';
import { showContextMenu } from '../../state/overlay';
import { useWorkspace } from '../../state/workspace';
import { FileIcon } from '../common/FileIcon';
import { IconButton } from '../common/IconButton';

export function tabTitle(tab: Tab): string {
  switch (tab.kind) {
    case 'welcome':
      return 'Welcome';
    case 'settings':
      return 'Settings';
    case 'shortcuts':
      return 'Keyboard Shortcuts';
    case 'templates':
      return 'New Project';
    case 'diff':
      return `${basename(tab.path!)} (${tab.staged ? 'staged' : 'changes'})`;
    case 'preview':
      return `Preview ${basename(tab.path!)}`;
    default:
      return basename(tab.path!);
  }
}

function TabIcon({ tab }: { tab: Tab }) {
  const icons = {
    welcome: Sparkles,
    settings: Settings,
    shortcuts: Keyboard,
    templates: LayoutTemplate,
    diff: FileDiff,
    preview: Eye,
  };
  if (tab.kind === 'file' || tab.kind === 'image') return <FileIcon path={tab.path!} />;
  const Icon = icons[tab.kind] ?? BookOpen;
  return <Icon className="file-icon" size={14} />;
}

export function TabBar({ group }: { group: Group }) {
  const docs = useDocuments((state) => state.byPath);
  const status = useGit((state) => state.status);
  const root = useWorkspace((state) => state.root);
  const changes = changedFiles(status);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const active = group.tabs.find((tab) => tab.id === group.activeId);

  useEffect(() => {
    strip.current
      ?.querySelector('.tab.is-active')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [group.activeId]);

  const menu = (tab: Tab, index: number) => {
    const path = tab.path && !isUntitled(tab.path) ? tab.path : null;
    return [
      { label: 'Close', run: () => void closeTab(group.id, tab) },
      {
        label: 'Close Others',
        run: () =>
          void closeTabs(
            group.id,
            group.tabs.filter((item) => item !== tab),
          ),
      },
      {
        label: 'Close to the Right',
        run: () => void closeTabs(group.id, group.tabs.slice(index + 1)),
      },
      { label: 'Close All', run: () => void closeTabs(group.id, group.tabs) },
      ...(path
        ? ([
            '-',
            { label: 'Copy Path', run: () => void invoke('app:clipboard', path) },
            {
              label: 'Copy Relative Path',
              run: () => void invoke('app:clipboard', relativeTo(root, path)),
            },
          ] as const)
        : []),
    ];
  };

  const dragOver = (event: DragEvent, index: number) => {
    if (!event.dataTransfer.types.includes('text/nexium-tab')) return;
    event.preventDefault();
    event.stopPropagation();
    const box = event.currentTarget.getBoundingClientRect();
    setDropIndex(event.clientX > box.left + box.width / 2 ? index + 1 : index);
  };

  const drop = (event: DragEvent) => {
    const data = event.dataTransfer.getData('text/nexium-tab');
    setDropIndex(null);
    if (!data) return;
    event.preventDefault();
    event.stopPropagation();
    moveTab(JSON.parse(data), { groupId: group.id, index: dropIndex ?? group.tabs.length });
  };

  return (
    <div className="tab-bar">
      <div
        ref={strip}
        className="tabs"
        role="tablist"
        onWheel={(event) => (event.currentTarget.scrollLeft += event.deltaY)}
        onDragOver={(event) => dragOver(event, group.tabs.length - 1)}
        onDragLeave={() => setDropIndex(null)}
        onDrop={drop}
      >
        {group.tabs.map((tab, index) => {
          const doc = tab.kind === 'file' ? docs[tab.path!] : undefined;
          const change = tab.path ? changes.get(tab.path) : undefined;
          const classes = [
            'tab',
            tab.id === group.activeId && 'is-active',
            tab.transient && 'is-transient',
            doc?.dirty && 'is-dirty',
            doc?.deleted && 'is-deleted',
            change && `git-${change}`,
            dropIndex === index && 'drop-before',
            dropIndex === index + 1 && index === group.tabs.length - 1 && 'drop-after',
          ];
          return (
            <div
              key={tab.id}
              className={classes.filter(Boolean).join(' ')}
              role="tab"
              aria-selected={tab.id === group.activeId}
              title={tab.path ?? tabTitle(tab)}
              draggable
              onDragStart={(event) =>
                event.dataTransfer.setData(
                  'text/nexium-tab',
                  JSON.stringify({ groupId: group.id, tabId: tab.id }),
                )
              }
              onDragOver={(event) => dragOver(event, index)}
              onClick={() => activateTab(group.id, tab.id)}
              onDoubleClick={() => tab.path && pinTabs(tab.path)}
              onAuxClick={(event) => event.button === 1 && void closeTab(group.id, tab)}
              onContextMenu={(event) => showContextMenu(event, menu(tab, index))}
            >
              <TabIcon tab={tab} />
              <span className="tab-title">{tabTitle(tab)}</span>
              <button
                type="button"
                className="tab-close"
                aria-label={`Close ${tabTitle(tab)}`}
                onClick={(event) => {
                  event.stopPropagation();
                  void closeTab(group.id, tab);
                }}
              >
                <X size={13} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="tab-actions">
        {active?.kind === 'file' && isMarkdown(active.path!) && (
          <IconButton
            label="Markdown Preview"
            command="view.markdownPreview"
            onClick={() => runCommand('view.markdownPreview')}
          >
            <Eye size={15} />
          </IconButton>
        )}
        {active?.kind === 'diff' && (
          <IconButton label="Open File" onClick={() => openFile(active.path!)}>
            <BookOpen size={15} />
          </IconButton>
        )}
        <IconButton
          label="Split Editor Right"
          command="view.splitEditor"
          onClick={() => runCommand('view.splitEditor')}
        >
          <Columns2 size={15} />
        </IconButton>
      </div>
    </div>
  );
}

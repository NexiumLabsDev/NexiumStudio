import { ChevronRight, CopyMinus, FilePlus, FolderPlus, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { DirEntry } from '../../../shared/types';
import { applyRename, chooseFolder, deletePath, openFile } from '../../actions/files';
import { invoke, isMac, isWindows } from '../../lib/bridge';
import { basename, dirname, isWithin, join, relativeTo } from '../../lib/paths';
import { activeTab, splitEditor, useEditors } from '../../state/editors';
import { changedFiles, scheduleGitRefresh, useGit } from '../../state/git';
import {
  confirm,
  reportError,
  showContextMenu,
  type ContextMenuRequest,
} from '../../state/overlay';
import { openTerminal } from '../../state/terminals';
import {
  collapseAll,
  loadDirectory,
  refreshTree,
  revealInTree,
  setExpanded,
  toggleExpanded,
  useWorkspace,
} from '../../state/workspace';
import { FileIcon, FolderIcon } from '../common/FileIcon';
import { IconButton } from '../common/IconButton';

type Editing =
  | { type: 'rename'; path: string }
  | { type: 'create'; parent: string; kind: DirEntry['kind'] }
  | null;

type Row =
  | { type: 'entry'; entry: DirEntry; depth: number }
  | { type: 'input'; kind: DirEntry['kind']; depth: number; value: string };

function buildRows(
  root: string,
  children: Record<string, DirEntry[]>,
  expanded: Set<string>,
  editing: Editing,
): Row[] {
  const rows: Row[] = [];
  const visit = (directory: string, depth: number) => {
    if (editing?.type === 'create' && editing.parent === directory) {
      rows.push({ type: 'input', kind: editing.kind, depth, value: '' });
    }
    for (const entry of children[directory] ?? []) {
      if (editing?.type === 'rename' && editing.path === entry.path) {
        rows.push({ type: 'input', kind: entry.kind, depth, value: entry.name });
      } else {
        rows.push({ type: 'entry', entry, depth });
      }
      if (entry.kind === 'directory' && expanded.has(entry.path)) visit(entry.path, depth + 1);
    }
  };
  visit(root, 0);
  return rows;
}

export function Explorer() {
  const root = useWorkspace((state) => state.root);
  if (!root) {
    return (
      <div className="view">
        <header className="view-header">
          <h2>Explorer</h2>
        </header>
        <div className="view-empty">
          <p>Open a folder to browse and run your project.</p>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void chooseFolder()}
          >
            Open Folder
          </button>
        </div>
      </div>
    );
  }
  return <Tree root={root} />;
}

function Tree({ root }: { root: string }) {
  const { children, expanded, selected } = useWorkspace();
  const status = useGit((state) => state.status);
  const [editing, setEditing] = useState<Editing>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const tree = useRef<HTMLDivElement>(null);

  const activePath = useEditors((state) => {
    const group = state.groups.find((item) => item.id === state.activeGroup);
    return group?.tabs.find((tab) => tab.id === group.activeId)?.path ?? null;
  });
  useEffect(() => {
    if (activePath) void revealInTree(activePath);
  }, [activePath]);

  const rows = buildRows(root, children, expanded, editing);
  const changes = changedFiles(status);
  const entries = rows.flatMap((row) => (row.type === 'entry' ? [row.entry] : []));
  const current = entries.find((entry) => entry.path === selected);

  const select = (path: string | null) => useWorkspace.setState({ selected: path });

  const startCreate = async (kind: DirEntry['kind'], from = current) => {
    let parent = root;
    if (from) parent = from.kind === 'directory' ? from.path : dirname(from.path);
    if (parent !== root) await setExpanded(parent, true);
    setEditing({ type: 'create', parent, kind });
  };

  const commit = async (name: string) => {
    const action = editing;
    setEditing(null);
    if (!action || !name) return;
    try {
      if (/(^|[\\/])\.\.([\\/]|$)/.test(name)) throw new Error('Names cannot contain "..".');
      if (action.type === 'rename') {
        const target = join(dirname(action.path), name);
        if (target === action.path) return;
        await invoke('fs:rename', action.path, target);
        applyRename(action.path, target);
        await loadDirectory(dirname(action.path));
        select(target);
      } else {
        const target = join(action.parent, name);
        await invoke(action.kind === 'file' ? 'fs:createFile' : 'fs:createDirectory', target);
        await loadDirectory(action.parent);
        await revealInTree(target);
        if (action.kind === 'file') openFile(target);
      }
      scheduleGitRefresh();
    } catch (error) {
      reportError(error);
    }
    tree.current?.focus();
  };

  const move = async (from: string, folder: string) => {
    const to = join(folder, basename(from));
    if (from === to || isWithin(folder, from)) return;
    const target = folder === root ? basename(root) : relativeTo(root, folder);
    if (!(await confirm(`Move ${basename(from)}?`, `It will be moved into ${target}.`, 'Move'))) {
      return;
    }
    try {
      await invoke('fs:rename', from, to);
      applyRename(from, to);
      await Promise.all([loadDirectory(dirname(from)), loadDirectory(folder)]);
      scheduleGitRefresh();
    } catch (error) {
      reportError(error);
    }
  };

  const duplicate = async (entry: DirEntry) => {
    const dot = entry.kind === 'file' ? entry.name.lastIndexOf('.') : -1;
    const stem = dot > 0 ? entry.name.slice(0, dot) : entry.name;
    const suffix = dot > 0 ? entry.name.slice(dot) : '';
    const siblings = new Set((children[dirname(entry.path)] ?? []).map((item) => item.name));
    let name = `${stem} copy${suffix}`;
    for (let i = 2; siblings.has(name); i++) name = `${stem} copy ${i}${suffix}`;
    try {
      await invoke('fs:copy', entry.path, join(dirname(entry.path), name));
      await loadDirectory(dirname(entry.path));
    } catch (error) {
      reportError(error);
    }
  };

  const menuFor = (entry: DirEntry | null): ContextMenuRequest['entries'] => {
    const folder = !entry ? root : entry.kind === 'directory' ? entry.path : dirname(entry.path);
    const create: ContextMenuRequest['entries'] = [
      { label: 'New File', run: () => void startCreate('file', entry ?? undefined) },
      { label: 'New Folder', run: () => void startCreate('directory', entry ?? undefined) },
      '-',
    ];
    const location: ContextMenuRequest['entries'] = [
      {
        label: isMac ? 'Reveal in Finder' : isWindows ? 'Show in File Explorer' : 'Show in Files',
        run: () => void invoke('app:reveal', entry?.path ?? root),
      },
      { label: 'Open in Terminal', run: () => void openTerminal({ cwd: folder }) },
      {
        label: 'Copy Path',
        run: () => void invoke('app:clipboard', entry?.path ?? root),
      },
    ];
    if (!entry) return [...create, ...location];

    const openers: ContextMenuRequest['entries'] =
      entry.kind === 'file'
        ? [
            { label: 'Open', run: () => openFile(entry.path) },
            {
              label: 'Open to the Side',
              run: () => {
                if (activeTab()) splitEditor();
                openFile(entry.path);
              },
            },
            {
              label: 'Open in Default App',
              run: () => void invoke('app:openInDefaultApp', entry.path).catch(reportError),
            },
            '-',
          ]
        : [];

    return [
      ...openers,
      ...create,
      ...location,
      {
        label: 'Copy Relative Path',
        run: () => void invoke('app:clipboard', relativeTo(root, entry.path)),
      },
      '-',
      {
        label: 'Rename',
        keys: 'f2',
        run: () => setEditing({ type: 'rename', path: entry.path }),
      },
      { label: 'Duplicate', run: () => void duplicate(entry) },
      {
        label: 'Delete',
        danger: true,
        run: () => void deletePath(entry.path, entry.kind === 'directory'),
      },
    ];
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (editing) return;
    const index = entries.findIndex((entry) => entry.path === selected);
    const entry = entries[index];
    const moveTo = (next: number) => {
      const target = entries[Math.max(0, Math.min(entries.length - 1, next))];
      if (target) select(target.path);
      document.getElementById(`tree-${target?.path}`)?.scrollIntoView({ block: 'nearest' });
    };

    if (event.key === 'ArrowDown') moveTo(index + 1);
    else if (event.key === 'ArrowUp') moveTo(index - 1);
    else if (!entry) return;
    else if (event.key === 'ArrowRight' && entry.kind === 'directory') {
      void setExpanded(entry.path, true);
    } else if (event.key === 'ArrowLeft') {
      if (entry.kind === 'directory' && expanded.has(entry.path)) {
        void setExpanded(entry.path, false);
      } else if (dirname(entry.path) !== root) {
        select(dirname(entry.path));
      }
    } else if (event.key === 'Enter') {
      if (entry.kind === 'directory') toggleExpanded(entry.path);
      else openFile(entry.path);
    } else if (event.key === 'F2') {
      setEditing({ type: 'rename', path: entry.path });
    } else if (event.key === 'Delete' || (isMac && event.metaKey && event.key === 'Backspace')) {
      void deletePath(entry.path, entry.kind === 'directory');
    } else {
      return;
    }
    event.preventDefault();
  };

  const dropProps = (folder: string) => ({
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes('text/nexium-path')) return;
      event.preventDefault();
      event.stopPropagation();
      setDropTarget(folder);
    },
    onDrop: (event: DragEvent) => {
      const from = event.dataTransfer.getData('text/nexium-path');
      setDropTarget(null);
      if (!from) return;
      event.preventDefault();
      event.stopPropagation();
      void move(from, folder);
    },
  });

  return (
    <div className="view">
      <header className="view-header">
        <h2 title={root}>{basename(root)}</h2>
        <div className="view-actions">
          <IconButton label="New File" onClick={() => void startCreate('file')}>
            <FilePlus size={15} />
          </IconButton>
          <IconButton label="New Folder" onClick={() => void startCreate('directory')}>
            <FolderPlus size={15} />
          </IconButton>
          <IconButton label="Refresh" onClick={() => void refreshTree()}>
            <RefreshCw size={14} />
          </IconButton>
          <IconButton label="Collapse All" onClick={collapseAll}>
            <CopyMinus size={15} />
          </IconButton>
        </div>
      </header>

      <div
        ref={tree}
        className={dropTarget === root ? 'tree view-body is-drop' : 'tree view-body'}
        role="tree"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onContextMenu={(event) => showContextMenu(event, menuFor(null))}
        onDragLeave={() => setDropTarget(null)}
        {...dropProps(root)}
      >
        {rows.map((row) => {
          const indent = { paddingLeft: 8 + row.depth * 12 };
          if (row.type === 'input') {
            return (
              <div key="input" className="tree-row" style={indent}>
                <span className="tree-chevron" />
                {row.kind === 'directory' ? <FolderIcon open={false} /> : <FileIcon path="" />}
                <NameInput value={row.value} onDone={commit} />
              </div>
            );
          }
          const { entry } = row;
          const isDirectory = entry.kind === 'directory';
          const open = isDirectory && expanded.has(entry.path);
          const change = changes.get(entry.path);
          const containsChange =
            isDirectory && [...changes.keys()].some((path) => isWithin(path, entry.path));
          const classes = [
            'tree-row',
            entry.path === selected && 'is-selected',
            entry.path === dropTarget && 'is-drop',
            change && `git-${change}`,
            containsChange && 'git-contains',
          ];

          return (
            <div
              key={entry.path}
              id={`tree-${entry.path}`}
              className={classes.filter(Boolean).join(' ')}
              style={indent}
              role="treeitem"
              aria-expanded={isDirectory ? open : undefined}
              aria-selected={entry.path === selected}
              title={entry.path}
              draggable
              onDragStart={(event) => event.dataTransfer.setData('text/nexium-path', entry.path)}
              {...dropProps(isDirectory ? entry.path : dirname(entry.path))}
              onClick={() => {
                select(entry.path);
                if (isDirectory) toggleExpanded(entry.path);
                else openFile(entry.path, { transient: true });
              }}
              onDoubleClick={() => !isDirectory && openFile(entry.path)}
              onContextMenu={(event) => {
                select(entry.path);
                showContextMenu(event, menuFor(entry));
              }}
            >
              <span className={open ? 'tree-chevron is-open' : 'tree-chevron'}>
                {isDirectory && <ChevronRight size={13} />}
              </span>
              {isDirectory ? <FolderIcon open={open} /> : <FileIcon path={entry.path} />}
              <span className="tree-name">{entry.name}</span>
              {change && <span className="git-letter">{change[0]!.toUpperCase()}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NameInput({ value, onDone }: { value: string; onDone: (name: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  const finish = (name: string) => {
    if (finished.current) return;
    finished.current = true;
    onDone(name.trim());
  };

  useEffect(() => {
    const input = ref.current!;
    // Menus restore focus after closing, so take it on the next frame.
    const frame = requestAnimationFrame(() => {
      input.focus();
      const dot = value.lastIndexOf('.');
      input.setSelectionRange(0, dot > 0 ? dot : value.length);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <input
      ref={ref}
      className="tree-input"
      defaultValue={value}
      spellCheck={false}
      aria-label="Name"
      onClick={(event) => event.stopPropagation()}
      onBlur={(event) => finish(event.target.value)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') finish(event.currentTarget.value);
        if (event.key === 'Escape') finish('');
      }}
    />
  );
}

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { commandInfo, type CommandId } from '../../../shared/commands';
import { openFile } from '../../actions/files';
import { runCommand } from '../../commands/handlers';
import { activeEditor } from '../../editor/instances';
import { invoke } from '../../lib/bridge';
import { fuzzyFilter } from '../../lib/fuzzy';
import { basename, join, relativeTo } from '../../lib/paths';
import { allTabs } from '../../state/editors';
import { closePalette, useOverlay, type PaletteRequest } from '../../state/overlay';
import { shortcutLabel } from '../../state/shortcuts';
import { useWorkspace } from '../../state/workspace';
import { FileIcon } from '../common/FileIcon';

interface Row {
  id: string;
  label: ReactNode;
  detail?: string;
  hint?: string;
  icon?: ReactNode;
  run: () => void;
}

export function Palette() {
  const request = useOverlay((state) => state.palette);
  return request ? <PaletteBox key={request.mode} request={request} /> : null;
}

function PaletteBox({ request }: { request: PaletteRequest }) {
  const [query, setQuery] = useState(request.mode === 'commands' ? '>' : '');
  const [index, setIndex] = useState(0);
  const [files, setFiles] = useState<string[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const root = useWorkspace((state) => state.root);

  useEffect(() => {
    if (request.mode === 'pick' || !root) return;
    void invoke('workspace:listFiles', root).then(setFiles);
  }, [request.mode, root]);

  const rows = useMemo(() => buildRows(request, query, files, root), [request, query, files, root]);
  const selected = Math.min(index, Math.max(rows.length - 1, 0));

  useEffect(() => {
    list.current?.children[selected]?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const choose = (row: Row | undefined) => {
    if (!row) return;
    // Running first lets a picker resolve with its value before it closes.
    row.run();
    if (useOverlay.getState().palette === request) closePalette();
  };

  const placeholder =
    request.mode === 'pick'
      ? request.placeholder
      : 'Search files by name. Type > for commands or : for a line';

  return (
    <div className="scrim scrim-clear" onPointerDown={closePalette}>
      <div className="palette" onPointerDown={(event) => event.stopPropagation()}>
        <input
          className="palette-input"
          autoFocus
          spellCheck={false}
          value={query}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[event.key];
            if (step) {
              event.preventDefault();
              setIndex(Math.max(0, Math.min(rows.length - 1, selected + step)));
            } else if (event.key === 'Enter') {
              // Or the key also reaches the editor that choosing is about to focus.
              event.preventDefault();
              choose(rows[selected]);
            } else if (event.key === 'Escape') {
              closePalette();
              activeEditor()?.focus();
            }
          }}
        />
        <div className="palette-list" ref={list} role="listbox">
          {rows.map((row, position) => (
            <div
              key={row.id}
              role="option"
              aria-selected={position === selected}
              className={position === selected ? 'palette-row is-selected' : 'palette-row'}
              onMouseMove={() => setIndex(position)}
              onClick={() => choose(row)}
            >
              {row.icon}
              <span className="palette-label">{row.label}</span>
              {row.detail && <span className="palette-detail">{row.detail}</span>}
              {row.hint && <span className="palette-hint">{row.hint}</span>}
            </div>
          ))}
          {rows.length === 0 && <div className="palette-empty">No matches</div>}
        </div>
      </div>
    </div>
  );
}

function highlight(text: string, positions: number[]): ReactNode {
  if (positions.length === 0) return text;
  const marked = new Set(positions);
  return [...text].map((char, i) => (marked.has(i) ? <mark key={i}>{char}</mark> : char));
}

function buildRows(
  request: PaletteRequest,
  query: string,
  files: string[],
  root: string | null,
): Row[] {
  if (request.mode === 'pick') {
    return fuzzyFilter(request.items, query, (item) => item.label).map(({ item, positions }) => ({
      id: item.id,
      label: highlight(item.label, positions),
      detail: item.detail,
      hint: item.hint,
      icon: item.icon,
      run: () => {
        request.resolve(item.id);
        useOverlay.setState({ palette: null });
      },
    }));
  }

  if (query.startsWith('>')) return commandRows(query.slice(1).trim());

  if (query.startsWith(':')) {
    const line = Number(query.slice(1));
    const editor = activeEditor();
    if (!editor || !Number.isInteger(line) || line < 1) return [];
    return [
      {
        id: 'line',
        label: `Go to line ${line}`,
        run: () => {
          editor.setPosition({ lineNumber: line, column: 1 });
          editor.revealLineInCenter(line);
          editor.focus();
        },
      },
    ];
  }

  return fileRows(query, files, root);
}

function commandRows(query: string): Row[] {
  const ids = (Object.keys(commandInfo) as CommandId[]).filter(
    (id) => id !== 'view.commandPalette',
  );
  const label = (id: CommandId) => `${commandInfo[id].category}: ${commandInfo[id].title}`;
  return fuzzyFilter(ids, query, label).map(({ item, positions }) => ({
    id: item,
    label: highlight(label(item).replace(/^Git: Git: /, 'Git: '), positions),
    hint: shortcutLabel(item),
    // Deferred so the palette has closed before the command takes focus.
    run: () => void setTimeout(() => runCommand(item)),
  }));
}

function fileRows(query: string, files: string[], root: string | null): Row[] {
  const open = allTabs()
    .filter((tab) => tab.kind === 'file')
    .map((tab) => relativeTo(root, tab.path!));
  const candidates = [...new Set([...open, ...files])];
  const [name, line] = query.split(':');

  return fuzzyFilter(candidates, name!, (path) => path, 60).map(({ item, positions }) => {
    const start = item.lastIndexOf('/') + 1;
    const inRoot = root && files.includes(item);
    return {
      id: item,
      icon: <FileIcon path={item} />,
      label: highlight(
        basename(item),
        positions.filter((i) => i >= start).map((i) => i - start),
      ),
      detail: item.slice(0, start).replace(/\/$/, ''),
      hint: open.includes(item) ? 'open' : undefined,
      run: () =>
        openFile(inRoot ? join(root, item) : resolveOpen(item, root), {
          line: line ? Number(line) || undefined : undefined,
        }),
    };
  });
}

function resolveOpen(relative: string, root: string | null): string {
  const tab = allTabs().find((item) => item.path && relativeTo(root, item.path) === relative);
  return tab?.path ?? relative;
}

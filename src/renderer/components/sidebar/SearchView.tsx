import {
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  Regex,
  ReplaceAll,
  WholeWord,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SearchQuery, SearchResponse } from '../../../shared/types';
import { openFile } from '../../actions/files';
import { dirtyPaths, syncWithDisk } from '../../editor/documents';
import { invoke } from '../../lib/bridge';
import { basename } from '../../lib/paths';
import { plural } from '../../lib/text';
import { scheduleGitRefresh } from '../../state/git';
import { useLayout } from '../../state/layout';
import { confirm, notify, reportError } from '../../state/overlay';
import { useWorkspace } from '../../state/workspace';
import { FileIcon } from '../common/FileIcon';
import { IconButton } from '../common/IconButton';

const initialQuery: SearchQuery = {
  text: '',
  isRegex: false,
  matchCase: false,
  wholeWord: false,
  include: '',
  exclude: '',
};

export function SearchView({ hidden }: { hidden: boolean }) {
  const root = useWorkspace((state) => state.root);
  const focusRequest = useLayout((state) => state.searchFocus);
  const [query, setQuery] = useState(initialQuery);
  const [replacement, setReplacement] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [error, setError] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);

  useEffect(() => {
    if (!hidden) input.current?.select();
  }, [focusRequest, hidden]);

  const search = useCallback(async () => {
    const current = ++request.current;
    setError('');
    if (!root || !query.text) {
      setResults(null);
      return;
    }
    try {
      const response = await invoke('search:run', root, query);
      if (current === request.current) setResults(response);
    } catch (failure) {
      if (current !== request.current) return;
      setResults(null);
      setError((failure as Error).message);
    }
  }, [root, query]);

  useEffect(() => {
    const timer = setTimeout(() => void search(), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const replaceAll = async () => {
    if (!root || !results?.files.length) return;
    const paths = results.files.map((file) => file.path);
    const unsaved = dirtyPaths().filter((path) => paths.includes(path));
    if (unsaved.length > 0) {
      notify(`Save ${unsaved.map(basename).join(', ')} before replacing.`);
      return;
    }
    const confirmed = await confirm(
      'Replace all matches?',
      `${plural(results.matchCount, 'match', 'matches')} in ${plural(paths.length, 'file')} will be changed on disk.`,
      'Replace',
      'danger',
    );
    if (!confirmed) return;
    try {
      const count = await invoke('search:replace', root, query, replacement, paths);
      notify(`Replaced ${plural(count, 'match', 'matches')}.`, 'success');
      await Promise.all(paths.map(syncWithDisk));
      scheduleGitRefresh();
      await search();
    } catch (failure) {
      reportError(failure);
    }
  };

  const toggle = (option: 'isRegex' | 'matchCase' | 'wholeWord') =>
    setQuery((value) => ({ ...value, [option]: !value[option] }));

  const toggleFile = (path: string) =>
    setCollapsed((value) => {
      const next = new Set(value);
      if (!next.delete(path)) next.add(path);
      return next;
    });

  return (
    <div className="view" hidden={hidden}>
      <header className="view-header">
        <h2>Search</h2>
        <div className="view-actions">
          <IconButton
            label="Files to include and exclude"
            active={showFilters}
            onClick={() => setShowFilters(!showFilters)}
          >
            <Ellipsis size={15} />
          </IconButton>
        </div>
      </header>

      <div className="search-form">
        <IconButton label="Toggle Replace" onClick={() => setShowReplace(!showReplace)}>
          {showReplace ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </IconButton>
        <div className="search-fields">
          <div className="field-group">
            <input
              ref={input}
              className="field"
              value={query.text}
              placeholder="Search"
              aria-label="Search"
              spellCheck={false}
              onChange={(event) => setQuery({ ...query, text: event.target.value })}
              onKeyDown={(event) => event.key === 'Enter' && void search()}
            />
            <IconButton
              label="Match Case"
              active={query.matchCase}
              onClick={() => toggle('matchCase')}
            >
              <CaseSensitive size={15} />
            </IconButton>
            <IconButton
              label="Whole Word"
              active={query.wholeWord}
              onClick={() => toggle('wholeWord')}
            >
              <WholeWord size={15} />
            </IconButton>
            <IconButton
              label="Regular Expression"
              active={query.isRegex}
              onClick={() => toggle('isRegex')}
            >
              <Regex size={14} />
            </IconButton>
          </div>
          {showReplace && (
            <div className="field-group">
              <input
                className="field"
                value={replacement}
                placeholder="Replace"
                aria-label="Replace"
                spellCheck={false}
                onChange={(event) => setReplacement(event.target.value)}
              />
              <IconButton
                label="Replace All"
                disabled={!results?.matchCount}
                onClick={() => void replaceAll()}
              >
                <ReplaceAll size={15} />
              </IconButton>
            </div>
          )}
          {showFilters && (
            <>
              <input
                className="field"
                value={query.include}
                placeholder="Include, e.g. src, *.ts"
                aria-label="Files to include"
                spellCheck={false}
                onChange={(event) => setQuery({ ...query, include: event.target.value })}
              />
              <input
                className="field"
                value={query.exclude}
                placeholder="Exclude, e.g. dist, *.min.js"
                aria-label="Files to exclude"
                spellCheck={false}
                onChange={(event) => setQuery({ ...query, exclude: event.target.value })}
              />
            </>
          )}
        </div>
      </div>

      <div className="view-body search-results">
        {!root && <p className="muted-note">Open a folder to search in it.</p>}
        {error && <p className="error-note">{error}</p>}
        {results && (
          <p className="muted-note">
            {results.matchCount === 0
              ? 'No results.'
              : `${plural(results.matchCount, 'result')} in ${plural(results.files.length, 'file')}`}
            {results.truncated && ' (showing the first matches only)'}
          </p>
        )}
        {results?.files.map((file) => (
          <section key={file.path}>
            <button
              type="button"
              className="tree-row result-file"
              onClick={() => toggleFile(file.path)}
            >
              <span className={collapsed.has(file.path) ? 'tree-chevron' : 'tree-chevron is-open'}>
                <ChevronRight size={13} />
              </span>
              <FileIcon path={file.path} />
              <span className="tree-name">{basename(file.path)}</span>
              <span className="result-folder">
                {file.relativePath.slice(0, -basename(file.path).length - 1)}
              </span>
              <span className="count">{file.matches.length}</span>
            </button>
            {!collapsed.has(file.path) &&
              file.matches.map((match) => (
                <button
                  type="button"
                  key={`${match.line}:${match.column}`}
                  className="tree-row result-match"
                  onClick={() =>
                    openFile(file.path, {
                      transient: true,
                      line: match.line,
                      column: match.column,
                      length: match.length,
                    })
                  }
                >
                  <span className="result-preview">
                    {match.preview.slice(0, match.previewColumn).trimStart()}
                    <mark>
                      {match.preview.slice(match.previewColumn, match.previewColumn + match.length)}
                    </mark>
                    {match.preview.slice(match.previewColumn + match.length)}
                  </span>
                  <span className="result-line">{match.line}</span>
                </button>
              ))}
          </section>
        ))}
      </div>
    </div>
  );
}

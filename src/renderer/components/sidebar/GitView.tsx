import {
  ArrowDownToLine,
  ArrowUpFromLine,
  FileInput,
  GitBranch,
  Minus,
  Plus,
  RefreshCw,
  Undo2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { GitChange } from '../../../shared/types';
import { openDiff, openFile } from '../../actions/files';
import { gitAction, pull, push, switchBranch } from '../../actions/git';
import { invoke } from '../../lib/bridge';
import { basename } from '../../lib/paths';
import { plural } from '../../lib/text';
import { refreshGit, useGit } from '../../state/git';
import { confirm } from '../../state/overlay';
import { useWorkspace } from '../../state/workspace';
import { FileIcon } from '../common/FileIcon';
import { IconButton } from '../common/IconButton';

export function GitView() {
  const root = useWorkspace((state) => state.root);
  const status = useGit((state) => state.status);
  const busy = useGit((state) => state.busy);

  let body: ReactNode;
  if (!root) {
    body = <p className="muted-note">Open a folder to use source control.</p>;
  } else if (!status) {
    body = <p className="muted-note">Reading repository…</p>;
  } else if (status.state === 'no-git') {
    body = (
      <div className="view-empty">
        <p>Git was not found. Install it, then refresh this view.</p>
        <button
          type="button"
          className="button button-primary"
          onClick={() => void invoke('app:openExternal', 'https://git-scm.com/downloads')}
        >
          Get Git
        </button>
      </div>
    );
  } else if (status.state === 'no-repo') {
    body = (
      <div className="view-empty">
        <p>This folder is not a Git repository yet.</p>
        <button
          type="button"
          className="button button-primary"
          disabled={busy}
          onClick={() => void gitAction((folder) => invoke('git:init', folder))}
        >
          Initialize Repository
        </button>
      </div>
    );
  } else {
    body = <Changes />;
  }

  return (
    <div className="view">
      <header className="view-header">
        <h2>Source Control</h2>
        <div className="view-actions">
          {status?.state === 'repo' && (
            <>
              <IconButton label="Pull" disabled={busy} onClick={() => void pull()}>
                <ArrowDownToLine size={15} />
              </IconButton>
              <IconButton label="Push" disabled={busy} onClick={() => void push()}>
                <ArrowUpFromLine size={15} />
              </IconButton>
            </>
          )}
          <IconButton label="Refresh" onClick={() => void refreshGit()}>
            <RefreshCw size={14} />
          </IconButton>
        </div>
      </header>
      {body}
    </div>
  );
}

function Changes() {
  const status = useGit((state) => state.status);
  const busy = useGit((state) => state.busy);
  const [message, setMessage] = useState('');
  if (status?.state !== 'repo') return null;
  const { staged, unstaged } = status;

  const commit = async () => {
    if (!message.trim()) return;
    const stageFirst = staged.length === 0;
    if (stageFirst) {
      if (unstaged.length === 0) return;
      const confirmed = await confirm(
        'Nothing is staged',
        `Stage all ${plural(unstaged.length, 'change')} and commit them?`,
        'Stage and Commit',
      );
      if (!confirmed) return;
    }
    const done = await gitAction(async (root) => {
      if (stageFirst)
        await invoke(
          'git:stage',
          root,
          unstaged.map((change) => change.path),
        );
      await invoke('git:commit', root, message.trim());
    });
    if (done) setMessage('');
  };

  const stage = (changes: GitChange[]) =>
    void gitAction((root) =>
      invoke(
        'git:stage',
        root,
        changes.map((change) => change.path),
      ),
    );

  const unstage = (changes: GitChange[]) =>
    void gitAction((root) =>
      invoke(
        'git:unstage',
        root,
        changes.flatMap((change) =>
          change.originalPath
            ? [change.path, `${status.root}/${change.originalPath}`]
            : [change.path],
        ),
      ),
    );

  const discard = async (changes: GitChange[]) => {
    const what = changes.length === 1 ? basename(changes[0]!.path) : `${changes.length} files`;
    const confirmed = await confirm(
      `Discard changes to ${what}?`,
      'Edits are lost permanently. New files are moved to the trash.',
      'Discard',
      'danger',
    );
    if (confirmed) {
      await gitAction((root) =>
        invoke(
          'git:discard',
          root,
          changes.map((change) => change.path),
        ),
      );
    }
  };

  return (
    <>
      <div className="commit-box">
        <button type="button" className="branch-button" onClick={() => void switchBranch()}>
          <GitBranch size={13} />
          {status.branch}
        </button>
        <textarea
          className="field"
          rows={3}
          value={message}
          placeholder="Commit message"
          aria-label="Commit message"
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void commit();
          }}
        />
        <button
          type="button"
          className="button button-primary"
          disabled={busy || !message.trim() || staged.length + unstaged.length === 0}
          onClick={() => void commit()}
        >
          Commit
        </button>
      </div>

      <div className="view-body">
        {staged.length + unstaged.length === 0 && (
          <p className="muted-note">No changes. Your working tree is clean.</p>
        )}
        {staged.length > 0 && (
          <ChangeList
            title="Staged"
            changes={staged}
            staged
            actions={
              <IconButton label="Unstage All" onClick={() => unstage(staged)}>
                <Minus size={14} />
              </IconButton>
            }
            rowActions={(change) => (
              <IconButton label="Unstage" onClick={() => unstage([change])}>
                <Minus size={14} />
              </IconButton>
            )}
          />
        )}
        {unstaged.length > 0 && (
          <ChangeList
            title="Changes"
            changes={unstaged}
            actions={
              <>
                <IconButton label="Discard All" onClick={() => void discard(unstaged)}>
                  <Undo2 size={14} />
                </IconButton>
                <IconButton label="Stage All" onClick={() => stage(unstaged)}>
                  <Plus size={14} />
                </IconButton>
              </>
            }
            rowActions={(change) => (
              <>
                {change.status !== 'conflict' && (
                  <IconButton label="Discard" onClick={() => void discard([change])}>
                    <Undo2 size={14} />
                  </IconButton>
                )}
                <IconButton label="Stage" onClick={() => stage([change])}>
                  <Plus size={14} />
                </IconButton>
              </>
            )}
          />
        )}
      </div>
    </>
  );
}

function ChangeList(props: {
  title: string;
  changes: GitChange[];
  staged?: boolean;
  actions: ReactNode;
  rowActions: (change: GitChange) => ReactNode;
}) {
  return (
    <section>
      <header className="list-header">
        <h3>{props.title}</h3>
        <span className="row-actions">{props.actions}</span>
        <span className="count">{props.changes.length}</span>
      </header>
      {props.changes.map((change) => {
        const open = () => {
          if (change.status === 'conflict') openFile(change.path);
          else openDiff(change.path, props.staged ?? false);
        };
        return (
          <div
            key={change.relativePath}
            className={`tree-row change-row git-${change.status}`}
            title={`${change.relativePath} (${change.status})`}
            role="button"
            tabIndex={0}
            onClick={open}
            onKeyDown={(event) => event.key === 'Enter' && open()}
          >
            <FileIcon path={change.path} />
            <span className="tree-name">{basename(change.path)}</span>
            <span className="result-folder">
              {change.relativePath.slice(0, -basename(change.path).length - 1)}
            </span>
            <span className="row-actions" onClick={(event) => event.stopPropagation()}>
              {change.status !== 'deleted' && (
                <IconButton label="Open File" onClick={() => openFile(change.path)}>
                  <FileInput size={14} />
                </IconButton>
              )}
              {props.rowActions(change)}
            </span>
            <span className="git-letter">{change.status[0]!.toUpperCase()}</span>
          </div>
        );
      })}
    </section>
  );
}

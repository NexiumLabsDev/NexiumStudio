import type { ChangeStatus } from '../../shared/types';

export interface ParsedChange {
  relativePath: string;
  originalPath?: string;
  status: ChangeStatus;
}

export interface ParsedStatus {
  branch: string;
  detached: boolean;
  hasCommits: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
  staged: ParsedChange[];
  unstaged: ParsedChange[];
}

const codes: Record<string, ChangeStatus> = {
  M: 'modified',
  T: 'modified',
  A: 'added',
  D: 'deleted',
  R: 'renamed',
  C: 'added',
};

/** Parses `git status --porcelain=v2 --branch -z`. */
export function parseStatus(output: string): ParsedStatus {
  const status: ParsedStatus = {
    branch: '',
    detached: false,
    hasCommits: true,
    upstream: null,
    ahead: 0,
    behind: 0,
    staged: [],
    unstaged: [],
  };

  const records = output.split('\0');
  for (let i = 0; i < records.length; i++) {
    const record = records[i]!;
    if (record.startsWith('# ')) {
      readHeader(status, record.slice(2));
      continue;
    }

    const fields = record.split(' ');
    switch (fields[0]) {
      case '1':
      case '2': {
        const renamed = fields[0] === '2';
        const relativePath = fields.slice(renamed ? 9 : 8).join(' ');
        const originalPath = renamed ? records[++i] : undefined;
        const [index, worktree] = fields[1]!;
        if (index !== '.') {
          status.staged.push({ relativePath, originalPath, status: codes[index!] ?? 'modified' });
        }
        if (worktree !== '.') {
          status.unstaged.push({ relativePath, status: codes[worktree!] ?? 'modified' });
        }
        break;
      }
      case 'u':
        status.unstaged.push({ relativePath: fields.slice(10).join(' '), status: 'conflict' });
        break;
      case '?':
        status.unstaged.push({ relativePath: record.slice(2), status: 'untracked' });
        break;
    }
  }
  return status;
}

function readHeader(status: ParsedStatus, header: string): void {
  const [key, ...rest] = header.split(' ');
  const value = rest.join(' ');
  if (key === 'branch.oid') {
    status.hasCommits = value !== '(initial)';
  } else if (key === 'branch.head') {
    status.detached = value === '(detached)';
    status.branch = status.detached ? 'detached HEAD' : value;
  } else if (key === 'branch.upstream') {
    status.upstream = value;
  } else if (key === 'branch.ab') {
    const match = /\+(\d+) -(\d+)/.exec(value);
    status.ahead = Number(match?.[1] ?? 0);
    status.behind = Number(match?.[2] ?? 0);
  }
}

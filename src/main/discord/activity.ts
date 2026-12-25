/** Words the status, for example "In my-app" over "Editing index.ts". */
import type { PresenceContext } from '../../shared/types';
import type { Activity } from './client';

const VERBS: Record<PresenceContext['action'], string> = {
  editing: 'Editing',
  viewing: 'Viewing',
  previewing: 'Previewing',
  reviewing: 'Reviewing changes in',
};

/** Discord rejects longer lines. */
const MAX_LENGTH = 128;
const fit = (text: string) =>
  text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH - 1)}…` : text;

export function describeActivity(
  { folder, file, action }: PresenceContext,
  showNames: boolean,
  startedAt: number,
): Activity {
  const project = folder && (showNames ? folder : 'a project');
  const subject = file && (showNames ? file : 'a file');

  let details = project ? `In ${project}` : undefined;
  let state = subject ? `${VERBS[action]} ${subject}` : undefined;
  if (!state) state = project ? 'Browsing files' : undefined;
  if (!details && !state) details = 'Idle';

  return {
    details: details && fit(details),
    state: state && fit(state),
    timestamps: { start: startedAt },
  };
}

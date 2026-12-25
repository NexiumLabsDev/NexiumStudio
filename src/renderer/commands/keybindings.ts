import { commandInfo, keysFor, type CommandId, type CommandInfo } from '../../shared/commands';
import { platform } from '../lib/bridge';
import { canonical, chordFromEvent } from '../lib/keys';
import { useOverlay } from '../state/overlay';
import { runCommand } from './handlers';

const bindings = new Map<string, CommandId>();
for (const id of Object.keys(commandInfo) as CommandId[]) {
  const info: CommandInfo = commandInfo[id];
  const keys = keysFor(id, platform);
  if (keys && !info.native) bindings.set(canonical(keys), id);
}

/**
 * Handles app shortcuts before the editor or terminal sees them. Anything not
 * bound here is left to whichever widget has focus.
 */
export function installKeybindings(): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (useOverlay.getState().dialog) return;
    const id = bindings.get(chordFromEvent(event));
    if (!id) return;

    const info: CommandInfo = commandInfo[id];
    const inTerminal = (event.target as HTMLElement).closest?.('.terminal-instance');
    if (inTerminal && !info.inTerminal) return;

    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat || id.startsWith('view.zoom') || id.startsWith('go.')) runCommand(id);
  };

  window.addEventListener('keydown', onKeyDown, true);
  return () => window.removeEventListener('keydown', onKeyDown, true);
}

import { commandInfo, type CommandInfo } from '../../shared/commands';
import { bindingMap } from '../../shared/shortcuts';
import { platform } from '../lib/bridge';
import { chordFromEvent } from '../lib/keys';
import { useOverlay } from '../state/overlay';
import { useSettings } from '../state/settings';
import { runCommand } from './handlers';

let capture: ((event: KeyboardEvent) => void) | null = null;

/** Sends every key press to `listener` instead, while a new shortcut is being recorded. */
export function captureKeys(listener: (event: KeyboardEvent) => void): () => void {
  capture = listener;
  return () => {
    if (capture === listener) capture = null;
  };
}

/**
 * Handles app shortcuts before the editor or terminal sees them. Anything not
 * bound here is left to whichever widget has focus.
 */
export function installKeybindings(): () => void {
  let custom = useSettings.getState().keybindings;
  let bindings = bindingMap(platform, custom);

  const onKeyDown = (event: KeyboardEvent) => {
    if (capture) {
      event.preventDefault();
      event.stopPropagation();
      capture(event);
      return;
    }
    if (useOverlay.getState().dialog) return;
    const latest = useSettings.getState().keybindings;
    if (latest !== custom) {
      custom = latest;
      bindings = bindingMap(platform, custom);
    }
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

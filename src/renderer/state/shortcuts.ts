/** The shortcut of a command as it is set now, ready to show. */
import { keysFor, type CommandId } from '../../shared/commands';
import { platform } from '../lib/bridge';
import { formatKeys } from '../lib/keys';
import { useSettings } from './settings';

export function shortcutFor(id: CommandId): string | undefined {
  return keysFor(id, platform, useSettings.getState().keybindings);
}

export const shortcutLabel = (id: CommandId): string => formatKeys(shortcutFor(id));

/** Like `shortcutLabel`, and re-renders the component when shortcuts change. */
export function useShortcutLabel(): (id: CommandId) => string {
  useSettings((state) => state.keybindings);
  return shortcutLabel;
}

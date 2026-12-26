/** Rules for the shortcuts a user can change. */
import {
  commandInfo,
  keysFor,
  type CommandId,
  type CommandInfo,
  type Keybindings,
} from './commands';

const ids = Object.keys(commandInfo) as CommandId[];

export const isNative = (id: CommandId): boolean =>
  Boolean((commandInfo[id] as CommandInfo).native);

/** Sorts modifiers so that two spellings of a chord compare equal. */
export function canonical(chord: string, platform: string): string {
  const parts = chord.split('+');
  const key = parts.pop()!;
  const modifiers = parts
    .map((part) => (part === 'ctrl' && platform !== 'darwin' ? 'mod' : part))
    .sort();
  return [...modifiers, key].join('+');
}

/** The command a chord runs, if it is one the app handles itself. */
export function bindingMap(platform: string, custom: Keybindings): Map<string, CommandId> {
  const map = new Map<string, CommandId>();
  for (const id of ids) {
    const keys = keysFor(id, platform, custom);
    if (keys && !isNative(id)) map.set(canonical(keys, platform), id);
  }
  return map;
}

/** Why a chord cannot be assigned, or null when it can. */
export function chordProblem(chord: string, platform: string): string | null {
  const parts = canonical(chord, platform).split('+');
  const key = parts.at(-1)!;
  const hasModifier = parts.some((part) => part === 'mod' || part === 'ctrl' || part === 'alt');
  if (!hasModifier && !/^f\d{1,2}$/.test(key)) {
    return 'Include Ctrl, Alt or Cmd, or use a function key, so that typing still works.';
  }
  const chosen = parts.join('+');
  const builtIn = ids.find((id) => {
    const keys = isNative(id) ? keysFor(id, platform) : undefined;
    return keys !== undefined && canonical(keys, platform) === chosen;
  });
  if (builtIn) return `That shortcut is reserved for ${commandInfo[builtIn].title}.`;
  if (chosen === 'alt+f4' || (platform === 'darwin' && chosen === 'mod+q')) {
    return 'That shortcut belongs to the system.';
  }
  return null;
}

/** Gives a command a chord, taking it away from whatever had it. */
export function rebind(
  custom: Keybindings,
  id: CommandId,
  chord: string,
  platform: string,
): Keybindings {
  const next: Keybindings = { ...custom };
  if (chord) {
    const taken = bindingMap(platform, custom).get(canonical(chord, platform));
    if (taken && taken !== id) next[taken] = '';
  }
  const original = keysFor(id, platform);
  const isDefault = original
    ? chord !== '' && canonical(original, platform) === canonical(chord, platform)
    : chord === '';
  if (isDefault) delete next[id];
  else next[id] = chord;
  return next;
}

export function resetBinding(custom: Keybindings, id: CommandId, platform: string): Keybindings {
  const original = keysFor(id, platform);
  if (original) return rebind(custom, id, original, platform);
  const next = { ...custom };
  delete next[id];
  return next;
}

/** Drops unknown commands and values that are not text. */
export function cleanKeybindings(input: unknown): Keybindings {
  const result: Keybindings = {};
  if (!input || typeof input !== 'object') return result;
  for (const [id, chord] of Object.entries(input)) {
    if (Object.hasOwn(commandInfo, id) && typeof chord === 'string' && chord.length < 40) {
      result[id] = chord;
    }
  }
  return result;
}

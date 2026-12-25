import { isMac } from './bridge';

const codes: Record<string, string> = {
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  NumpadAdd: '=',
  NumpadSubtract: '-',
};

function keyName(event: KeyboardEvent): string {
  if (codes[event.code]) return codes[event.code]!;
  if (event.code.startsWith('Digit')) return event.code.slice(5);
  // Follow the user's layout for letters, fall back to the physical key otherwise.
  if (/^[a-z]$/i.test(event.key)) return event.key.toLowerCase();
  if (event.code.startsWith('Key')) return event.code.slice(3).toLowerCase();
  return event.key.toLowerCase();
}

/** Normalises a key press to the notation used in the command list. */
export function chordFromEvent(event: KeyboardEvent): string {
  const parts: string[] = [];
  if (isMac ? event.metaKey : event.ctrlKey) parts.push('mod');
  if (isMac && event.ctrlKey) parts.push('ctrl');
  if (event.shiftKey) parts.push('shift');
  if (event.altKey) parts.push('alt');
  parts.push(keyName(event));
  return canonical(parts.join('+'));
}

/** Sorts modifiers so that two spellings of a chord compare equal. */
export function canonical(chord: string): string {
  const parts = chord.split('+');
  const key = parts.pop()!;
  const modifiers = parts.map((part) => (part === 'ctrl' && !isMac ? 'mod' : part)).sort();
  return [...modifiers, key].join('+');
}

export function formatKeys(chord: string | undefined): string {
  if (!chord) return '';
  const symbols: Record<string, string> = isMac
    ? { mod: '⌘', ctrl: '⌃', shift: '⇧', alt: '⌥', tab: '⇥' }
    : { mod: 'Ctrl', ctrl: 'Ctrl', shift: 'Shift', alt: 'Alt', tab: 'Tab' };
  const parts = chord.split('+').map((part) => symbols[part] ?? part.toUpperCase());
  return parts.join(isMac ? '' : '+');
}

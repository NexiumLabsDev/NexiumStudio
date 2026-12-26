import { describe, expect, it } from 'vitest';
import { keysFor } from '../../src/shared/commands';
import {
  bindingMap,
  chordProblem,
  cleanKeybindings,
  rebind,
  resetBinding,
} from '../../src/shared/shortcuts';
import { themeById, themes } from '../../src/shared/themes';

describe('shortcuts', () => {
  it('moves a chord from the command that had it', () => {
    const custom = rebind({}, 'git.pull', 'mod+p', 'win32');
    expect(bindingMap('win32', custom).get('mod+p')).toBe('git.pull');
    expect(keysFor('go.file', 'win32', custom)).toBeUndefined();
  });

  it('takes the default back, and stores nothing for it', () => {
    const moved = rebind({}, 'git.pull', 'mod+p', 'win32');
    const restored = resetBinding(moved, 'go.file', 'win32');
    expect(keysFor('go.file', 'win32', restored)).toBe('mod+p');
    expect(keysFor('git.pull', 'win32', restored)).toBeUndefined();
    expect(restored).not.toHaveProperty('go.file');
    expect(rebind({}, 'file.save', 'mod+s', 'win32')).toEqual({});
  });

  it('can remove a shortcut', () => {
    const custom = rebind({}, 'file.save', '', 'win32');
    expect(custom).toEqual({ 'file.save': '' });
    expect(bindingMap('win32', custom).has('mod+s')).toBe(false);
  });

  it('refuses chords that would get in the way', () => {
    expect(chordProblem('a', 'win32')).toMatch(/function key/);
    expect(chordProblem('shift+a', 'win32')).toMatch(/function key/);
    expect(chordProblem('mod+c', 'win32')).toMatch(/reserved/);
    expect(chordProblem('alt+f4', 'win32')).toMatch(/system/);
    expect(chordProblem('f6', 'win32')).toBeNull();
    expect(chordProblem('mod+shift+k', 'darwin')).toBeNull();
  });

  it('drops anything unknown from a settings file', () => {
    expect(cleanKeybindings({ 'file.save': 'f6', nope: 'f7', 'go.file': 3 })).toEqual({
      'file.save': 'f6',
    });
    expect(cleanKeybindings(['f6'])).toEqual({});
  });
});

describe('themes', () => {
  it('have unique ids and full six digit colors', () => {
    expect(new Set(themes.map((theme) => theme.id)).size).toBe(themes.length);
    for (const theme of themes) {
      // The editor theme appends an alpha channel to these.
      for (const color of [...Object.values(theme.colors), ...Object.values(theme.syntax)]) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
    expect(themeById('missing').id).toBe('nexium');
  });
});

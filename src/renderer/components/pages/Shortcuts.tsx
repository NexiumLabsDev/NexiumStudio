import { useEffect, useState } from 'react';
import { commandInfo, keysFor, type CommandId } from '../../../shared/commands';
import {
  bindingMap,
  chordProblem,
  isNative,
  rebind,
  resetBinding,
} from '../../../shared/shortcuts';
import { captureKeys } from '../../commands/keybindings';
import { platform } from '../../lib/bridge';
import { chordFromEvent, formatKeys } from '../../lib/keys';
import { confirm, notify } from '../../state/overlay';
import { updateSettings, useSettings } from '../../state/settings';

const ids = Object.keys(commandInfo) as CommandId[];
const name = (id: CommandId) => commandInfo[id].title.replace('…', '');

async function assign(id: CommandId, chord: string): Promise<void> {
  const problem = chordProblem(chord, platform);
  if (problem) return notify(problem);

  const taken = bindingMap(platform, useSettings.getState().keybindings).get(chord);
  if (taken && taken !== id) {
    const replace = await confirm(
      `${formatKeys(chord)} is already in use`,
      `It runs "${name(taken)}". Use it for "${name(id)}" instead?`,
      'Reassign',
    );
    if (!replace) return;
  }
  const { keybindings } = useSettings.getState();
  updateSettings({ keybindings: rebind(keybindings, id, chord, platform) });
}

export function Shortcuts() {
  const [filter, setFilter] = useState('');
  const [recording, setRecording] = useState<CommandId | null>(null);
  const custom = useSettings((state) => state.keybindings);

  useEffect(() => {
    if (!recording) return;
    return captureKeys((event) => {
      // Wait for the key that goes with the modifiers.
      if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(event.key)) return;
      const bare = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
      setRecording(null);
      if (bare && event.key === 'Escape') return;
      if (bare && (event.key === 'Backspace' || event.key === 'Delete')) {
        const { keybindings } = useSettings.getState();
        updateSettings({ keybindings: rebind(keybindings, recording, '', platform) });
        return;
      }
      void assign(recording, chordFromEvent(event));
    });
  }, [recording]);

  const rows = ids
    .map((id) => ({
      id,
      category: commandInfo[id].category,
      title: name(id),
      keys: formatKeys(keysFor(id, platform, custom)),
    }))
    // Built-in editor keys are only worth listing when they have one.
    .filter((row) => !isNative(row.id) || row.keys)
    .filter((row) =>
      `${row.category} ${row.title} ${row.keys}`.toLowerCase().includes(filter.toLowerCase()),
    );

  return (
    <div className="page">
      <div className="page-inner">
        <h1>
          Keyboard <em>shortcuts</em>
        </h1>
        <p className="muted-note">
          Click a shortcut, then press the new keys. Esc cancels and Backspace removes it.
        </p>
        <div className="shortcut-toolbar">
          <input
            className="field"
            placeholder="Filter"
            aria-label="Filter shortcuts"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <button
            type="button"
            className="button"
            disabled={Object.keys(custom).length === 0}
            onClick={() => updateSettings({ keybindings: {} })}
          >
            Reset all
          </button>
        </div>
        <table className="shortcut-table">
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.category}</td>
                <td>{row.title}</td>
                <td>
                  {isNative(row.id) ? (
                    <kbd title="Built into the editor">{row.keys}</kbd>
                  ) : (
                    <button
                      type="button"
                      className={
                        recording === row.id ? 'shortcut-key is-recording' : 'shortcut-key'
                      }
                      aria-label={`Change shortcut for ${row.title}`}
                      onClick={() => setRecording(row.id)}
                      onBlur={() =>
                        setRecording((current) => (current === row.id ? null : current))
                      }
                    >
                      {recording === row.id ? (
                        'Press keys…'
                      ) : row.keys ? (
                        <kbd>{row.keys}</kbd>
                      ) : (
                        'Add'
                      )}
                    </button>
                  )}
                </td>
                <td>
                  {!isNative(row.id) && Object.hasOwn(custom, row.id) && (
                    <button
                      type="button"
                      className="text-link"
                      onClick={() =>
                        updateSettings({ keybindings: resetBinding(custom, row.id, platform) })
                      }
                    >
                      Reset
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

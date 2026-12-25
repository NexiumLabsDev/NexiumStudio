import { useState } from 'react';
import { commandInfo, keysFor, type CommandId } from '../../../shared/commands';
import { platform } from '../../lib/bridge';
import { formatKeys } from '../../lib/keys';

export function Shortcuts() {
  const [filter, setFilter] = useState('');
  const rows = (Object.keys(commandInfo) as CommandId[])
    .map((id) => ({ id, ...commandInfo[id], keys: formatKeys(keysFor(id, platform)) }))
    .filter((row) => row.keys)
    .filter((row) =>
      `${row.category} ${row.title} ${row.keys}`.toLowerCase().includes(filter.toLowerCase()),
    );

  return (
    <div className="page">
      <div className="page-inner">
        <h1>
          Keyboard <em>shortcuts</em>
        </h1>
        <input
          className="field"
          placeholder="Filter"
          aria-label="Filter shortcuts"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
        <table className="shortcut-table">
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.category}</td>
                <td>{row.title.replace('…', '')}</td>
                <td>
                  <kbd>{row.keys}</kbd>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

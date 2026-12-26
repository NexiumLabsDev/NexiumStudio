import { useEffect, useState, type ReactNode } from 'react';
import { themes } from '../../../shared/themes';
import type { Settings, ShellProfile } from '../../../shared/types';
import { invoke } from '../../lib/bridge';
import { updateSettings, useSettings } from '../../state/settings';

type KeysOfType<T> = { [K in keyof Settings]: Settings[K] extends T ? K : never }[keyof Settings];

function Row(props: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="setting">
      <span>
        <strong>{props.label}</strong>
        {props.hint && <small>{props.hint}</small>}
      </span>
      {props.children}
    </label>
  );
}

function Toggle({
  name,
  label,
  hint,
}: {
  name: KeysOfType<boolean>;
  label: string;
  hint?: string;
}) {
  const value = useSettings((state) => state[name]);
  return (
    <Row label={label} hint={hint}>
      <input
        type="checkbox"
        className="switch"
        checked={value}
        onChange={(event) => updateSettings({ [name]: event.target.checked })}
      />
    </Row>
  );
}

function NumberField(props: { name: KeysOfType<number>; label: string; min: number; max: number }) {
  const value = useSettings((state) => state[props.name]);

  const commit = (input: HTMLInputElement) => {
    const number = Number(input.value);
    if (number >= props.min && number <= props.max) updateSettings({ [props.name]: number });
    else input.value = String(value);
  };

  return (
    <Row label={props.label}>
      {/* Remounts when the stored value changes, so the field never shows a stale draft. */}
      <input
        key={value}
        type="number"
        className="field field-small"
        min={props.min}
        max={props.max}
        defaultValue={value}
        onBlur={(event) => commit(event.currentTarget)}
        onKeyDown={(event) => event.key === 'Enter' && commit(event.currentTarget)}
      />
    </Row>
  );
}

export function SettingsPage() {
  const settings = useSettings();
  const [shells, setShells] = useState<ShellProfile[]>([]);
  useEffect(() => {
    void invoke('terminal:shells').then(setShells);
  }, []);

  return (
    <div className="page">
      <div className="page-inner">
        <h1>
          <em>Settings</em>
        </h1>

        <h2>Theme</h2>
        <div className="theme-grid">
          {themes.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className="theme-card"
              aria-pressed={settings.theme === theme.id}
              onClick={() => updateSettings({ theme: theme.id })}
            >
              <span
                className="theme-preview"
                style={{ background: theme.colors.editor }}
                aria-hidden="true"
              >
                <i style={{ background: theme.syntax.keyword, width: '45%' }} />
                <i style={{ background: theme.syntax.string, width: '75%' }} />
                <i style={{ background: theme.syntax.function, width: '60%' }} />
              </span>
              {theme.name}
            </button>
          ))}
        </div>

        <h2>Editor</h2>
        <NumberField name="fontSize" label="Font size" min={8} max={40} />
        <Row label="Font family">
          <input
            key={settings.fontFamily}
            className="field"
            defaultValue={settings.fontFamily}
            spellCheck={false}
            onBlur={(event) =>
              event.target.value.trim() && updateSettings({ fontFamily: event.target.value.trim() })
            }
          />
        </Row>
        <Toggle name="fontLigatures" label="Font ligatures" />
        <NumberField name="tabSize" label="Tab size" min={1} max={8} />
        <Toggle
          name="insertSpaces"
          label="Insert spaces"
          hint="Used when a file has no indentation yet."
        />
        <Toggle name="wordWrap" label="Word wrap" />
        <Toggle name="minimap" label="Minimap" />
        <Toggle name="lineNumbers" label="Line numbers" />
        <Toggle name="renderWhitespace" label="Show all whitespace" />
        <Toggle
          name="stickyScroll"
          label="Sticky scroll"
          hint="Keep the current function header in view."
        />
        <Toggle name="bracketColors" label="Bracket pair colors" />

        <h2>Files</h2>
        <Row label="Auto save">
          <select
            className="field"
            value={settings.autoSave}
            onChange={(event) =>
              updateSettings({ autoSave: event.target.value as Settings['autoSave'] })
            }
          >
            <option value="off">Off</option>
            <option value="afterDelay">After a short delay</option>
            <option value="onFocusChange">When the editor loses focus</option>
          </select>
        </Row>
        <Toggle
          name="formatOnSave"
          label="Format on save"
          hint="For languages with a built-in formatter."
        />
        <Toggle name="trimTrailingWhitespace" label="Trim trailing whitespace on save" />
        <Toggle name="insertFinalNewline" label="End files with a newline" />
        <Toggle name="confirmDelete" label="Confirm before deleting" />
        <Toggle name="restoreSession" label="Reopen files with their folder" />

        <h2>Terminal</h2>
        <NumberField name="terminalFontSize" label="Font size" min={8} max={40} />
        <Row label="Default shell">
          <select
            className="field"
            value={settings.defaultShell}
            onChange={(event) => updateSettings({ defaultShell: event.target.value })}
          >
            <option value="">System default</option>
            {shells.map((shell) => (
              <option key={shell.id} value={shell.id}>
                {shell.name}
              </option>
            ))}
          </select>
        </Row>

        <h2>Updates</h2>
        <Toggle
          name="checkForUpdates"
          label="Check for updates automatically"
          hint="Asks GitHub whether a newer version has been released."
        />

        <h2>Discord</h2>
        <Toggle
          name="discordPresence"
          label="Show activity on Discord"
          hint="Sets your Discord status while the editor is open."
        />
        <Toggle
          name="discordShowNames"
          label="Include project and file names"
          hint="Anyone who can see your status can read them."
        />
      </div>
    </div>
  );
}

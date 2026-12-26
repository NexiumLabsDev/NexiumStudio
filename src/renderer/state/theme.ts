/** Puts the chosen theme on the page and the editor. */
import { themeById } from '../../shared/themes';
import { monaco } from '../editor/monaco';
import { editorTheme, THEME_NAME } from '../editor/theme';
import { useSettings } from './settings';

const STORAGE_KEY = 'nexium.theme';

function apply(id: string): void {
  const theme = themeById(id);
  const { colors: c } = theme;
  const root = document.documentElement;
  const variables = {
    '--ink': c.ink,
    '--ink-soft': c.editor,
    '--panel': c.panel,
    '--panel-raised': c.raised,
    '--paper': c.text,
    '--muted': c.muted,
    '--faint': c.faint,
    '--tint': c.tint,
    '--acid': c.accent,
    '--acid-bright': c.accentBright,
    '--accent-end': c.accentEnd,
    '--aqua': c.accent2,
    '--on-accent': c.onAccent,
    '--danger': c.danger,
    '--warning': c.warning,
    '--well': c.well,
  };
  for (const [name, value] of Object.entries(variables)) root.style.setProperty(name, value);
  root.dataset.mode = theme.mode;
  root.style.colorScheme = theme.mode;
  monaco.editor.defineTheme(THEME_NAME, editorTheme(theme));
  monaco.editor.setTheme(THEME_NAME);
}

/** The last theme used, so that the first paint does not flash the default. */
export function restoreTheme(): void {
  const id = localStorage.getItem(STORAGE_KEY);
  if (id) useSettings.setState({ theme: id });
}

export function keepThemeCurrent(): () => void {
  apply(useSettings.getState().theme);
  return useSettings.subscribe((settings, previous) => {
    if (settings.theme === previous.theme) return;
    localStorage.setItem(STORAGE_KEY, settings.theme);
    apply(settings.theme);
  });
}

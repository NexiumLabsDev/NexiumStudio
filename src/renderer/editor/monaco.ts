/** Loads Monaco with its workers bundled, so the editor works offline. */
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import CssWorker from 'monaco-editor/language/css/css.worker?worker';
import HtmlWorker from 'monaco-editor/language/html/html.worker?worker';
import JsonWorker from 'monaco-editor/language/json/json.worker?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import { DEFAULT_THEME } from '../../shared/themes';
import { editorTheme, THEME_NAME } from './theme';

self.MonacoEnvironment = {
  getWorker(_, label) {
    if (label === 'json') return new JsonWorker();
    if (label === 'css' || label === 'scss' || label === 'less') return new CssWorker();
    if (label === 'html' || label === 'handlebars' || label === 'razor') return new HtmlWorker();
    if (label === 'typescript' || label === 'javascript') return new TsWorker();
    return new EditorWorker();
  },
};

monaco.editor.defineTheme(THEME_NAME, editorTheme(DEFAULT_THEME));

// The language service only sees open files, so type errors about imports and
// project settings would be noise. Syntax errors are still reported.
for (const defaults of [
  monaco.typescript.typescriptDefaults,
  monaco.typescript.javascriptDefaults,
]) {
  defaults.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });
  defaults.setCompilerOptions({
    target: monaco.typescript.ScriptTarget.ESNext,
    module: monaco.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.typescript.ModuleResolutionKind.NodeJs,
    jsx: monaco.typescript.JsxEmit.ReactJSX,
    allowJs: true,
    allowNonTsExtensions: true,
  });
  defaults.setEagerModelSync(true);
}

monaco.json.jsonDefaults.setDiagnosticsOptions({
  validate: true,
  allowComments: true,
  trailingCommas: 'ignore',
});

// Glyph widths are measured once; measure again when the bundled font arrives.
void document.fonts.load("14px 'Geist Mono Variable'").then(() => monaco.editor.remeasureFonts());

const extraLanguages: Record<string, string> = {
  '.env': 'ini',
  '.gitignore': 'ini',
  '.dockerignore': 'ini',
  '.editorconfig': 'ini',
  '.toml': 'ini',
  '.vue': 'html',
  '.svelte': 'html',
  '.astro': 'html',
  '.ejs': 'html',
  '.jsonc': 'json',
  '.prettierrc': 'json',
  '.zsh': 'shell',
};

export function languageFor(path: string): string | undefined {
  const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
  if (name.startsWith('.env')) return 'ini';
  const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
  return extraLanguages[extension];
}

export { monaco };

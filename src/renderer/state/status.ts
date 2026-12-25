/** Cursor position and diagnostics, shown in the status bar and Problems panel. */
import { create } from 'zustand';
import { monaco } from '../editor/monaco';

export const useCursor = create(() => ({ line: 1, column: 1, selected: 0, eol: 'LF' }));

export interface Problem {
  path: string;
  severity: 'error' | 'warning';
  message: string;
  line: number;
  column: number;
}

export const useProblems = create<{ problems: Problem[] }>(() => ({ problems: [] }));

export const useProblemCounts = () => {
  const problems = useProblems((state) => state.problems);
  const errors = problems.filter((problem) => problem.severity === 'error').length;
  return { errors, warnings: problems.length - errors };
};

monaco.editor.onDidChangeMarkers(() => {
  const problems: Problem[] = monaco.editor
    .getModelMarkers({})
    .filter((marker) => marker.severity >= monaco.MarkerSeverity.Warning)
    .filter((marker) => marker.resource.scheme === 'file')
    .map((marker) => ({
      path: marker.resource.fsPath,
      severity: marker.severity === monaco.MarkerSeverity.Error ? 'error' : 'warning',
      message: marker.message,
      line: marker.startLineNumber,
      column: marker.startColumn,
    }));
  useProblems.setState({ problems });
});

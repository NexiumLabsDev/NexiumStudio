import { useEffect, useState, type FormEvent } from 'react';
import type { TemplateInfo } from '../../../shared/types';
import { openFile, openFolder } from '../../actions/files';
import { invoke } from '../../lib/bridge';
import { join } from '../../lib/paths';
import { confirm, notify, reportError } from '../../state/overlay';
import { loadTemplates, saveAsTemplate, useTemplates } from '../../state/templates';
import { runTask } from '../../state/terminals';
import { useWorkspace } from '../../state/workspace';

const LOCATION_KEY = 'nexium.projectLocation';

interface Options {
  templateId: string;
  name: string;
  location: string;
  git: boolean;
  install: boolean;
}

async function createProject({ git, install, ...project }: Options): Promise<void> {
  const created = await invoke('templates:create', project);
  localStorage.setItem(LOCATION_KEY, project.location);
  if (git) {
    await invoke('git:init', created.path).catch((error: Error) =>
      notify(`Git was not set up: ${error.message}`, 'error'),
    );
  }
  await openFolder(created.path);
  // Unsaved work may have kept the previous folder open.
  if (useWorkspace.getState().root !== created.path) {
    notify(`Created ${created.path}.`, 'success');
    return;
  }
  const readme = join(created.path, 'README.md');
  if (await invoke('fs:stat', readme)) openFile(readme);
  if (install && created.install) {
    await runTask({
      id: `template:${created.path}`,
      group: 'New project',
      label: 'install',
      command: created.install,
      cwd: created.path,
    });
  }
}

async function addFolder(): Promise<void> {
  const folder = await invoke('dialog:openFolder');
  if (folder) await saveAsTemplate(folder);
}

async function remove(template: TemplateInfo): Promise<void> {
  const confirmed = await confirm(
    `Delete the template "${template.name}"?`,
    'Its folder will be moved to the trash. Projects made from it are not affected.',
    'Move to Trash',
    'danger',
  );
  if (!confirmed) return;
  await invoke('templates:remove', template.id);
  await loadTemplates();
}

export function NewProject() {
  const templates = useTemplates((state) => state.templates);
  const [selected, setSelected] = useState('website');
  const [name, setName] = useState('my-project');
  const [location, setLocation] = useState(() => localStorage.getItem(LOCATION_KEY) ?? '');
  const [git, setGit] = useState(true);
  const [install, setInstall] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void loadTemplates().catch(reportError);
    if (!localStorage.getItem(LOCATION_KEY)) {
      void invoke('templates:location').then((path) => setLocation((current) => current || path));
    }
  }, []);

  const builtIn = templates.filter((template) => !template.path);
  const own = templates.filter((template) => template.path);
  const current = templates.find((template) => template.id === selected) ?? templates[0];

  const browse = async () => {
    const folder = await invoke('dialog:openFolder');
    if (folder) setLocation(folder);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!current || busy) return;
    setBusy(true);
    createProject({ templateId: current.id, name: name.trim(), location, git, install })
      .catch(reportError)
      .finally(() => setBusy(false));
  };

  const card = (template: TemplateInfo) => (
    <button
      key={template.id}
      type="button"
      className="template-card"
      aria-pressed={template.id === current?.id}
      onClick={() => setSelected(template.id)}
    >
      <strong>{template.name}</strong>
      <span>{template.description || 'Your template'}</span>
      {template.missing && <em>Needs {template.missing}</em>}
    </button>
  );

  return (
    <div className="page">
      <div className="page-inner templates-page">
        <h1>
          New <em>project</em>
        </h1>

        <div className="template-grid">{builtIn.map(card)}</div>

        <h2>My templates</h2>
        {own.length === 0 && (
          <p className="muted-note">
            Save any folder as a template to reuse your own setup. Write {'{{projectName}}'} in a
            file and it is replaced with the new project’s name.
          </p>
        )}
        <div className="template-grid">{own.map(card)}</div>
        <div className="template-actions">
          <button
            type="button"
            className="button"
            onClick={() => void addFolder().catch(reportError)}
          >
            Add a folder as template…
          </button>
          <button
            type="button"
            className="button"
            onClick={() =>
              void invoke('templates:directory')
                .then((path) => invoke('app:openInDefaultApp', path))
                .catch(reportError)
            }
          >
            Show templates folder
          </button>
          {current?.path && (
            <>
              <button
                type="button"
                className="button"
                onClick={() => void openFolder(current.path!).catch(reportError)}
              >
                Edit “{current.name}”
              </button>
              <button
                type="button"
                className="button button-danger"
                onClick={() => void remove(current).catch(reportError)}
              >
                Delete
              </button>
            </>
          )}
        </div>

        <form className="template-form" onSubmit={submit}>
          <label>
            <span>Project name</span>
            <input
              className="field"
              value={name}
              spellCheck={false}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            <span>Location</span>
            <span className="template-location">
              <input
                className="field"
                value={location}
                spellCheck={false}
                onChange={(event) => setLocation(event.target.value)}
              />
              <button type="button" className="button" onClick={() => void browse()}>
                Browse…
              </button>
            </span>
          </label>
          <div className="template-options">
            <label>
              <input type="checkbox" checked={git} onChange={(e) => setGit(e.target.checked)} />
              Set up Git
            </label>
            <label>
              <input
                type="checkbox"
                checked={install}
                onChange={(e) => setInstall(e.target.checked)}
              />
              Install dependencies
            </label>
          </div>
          <button
            type="submit"
            className="button button-primary"
            disabled={busy || !current || !name.trim() || !location}
          >
            {busy ? 'Creating…' : `Create ${current?.name ?? 'project'}`}
          </button>
        </form>
      </div>
    </div>
  );
}

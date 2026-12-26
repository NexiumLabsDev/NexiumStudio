/**
 * Creates projects from templates. A user's own template is simply a folder in
 * the templates directory, so it can also be added or edited by hand.
 */
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { NewProject, ProjectCreated, TemplateInfo } from '../../shared/types';
import { walk } from '../files/walk';
import { which } from '../util/which';
import { builtInTemplates } from './builtin';

/** Name and description of a saved template. Never copied into projects. */
const DETAILS = 'nexium-template.json';
const USER = 'user:';
const MAX_FILES = 2000;
const MAX_BYTES = 50 * 1024 * 1024;
/** Files larger than this are copied without filling in placeholders. */
const MAX_TEXT = 1024 * 1024;

/** Keys, secrets and caches that must not travel into a template. */
const PRIVATE = [
  /(^|\/)\.env(\.(?!example$|sample$|template$)[^/]*)?$/i,
  /\.(pem|key|p12|pfx)$/i,
  /(^|\/)id_(rsa|ed25519|ecdsa)$/i,
  /(^|\/)(__pycache__|\.venv|venv)\//,
];

/** Why a name cannot be used for a folder, or null when it can. */
export function nameProblem(name: string): string | null {
  if (!name) return 'Enter a name.';
  if (name.length > 80) return 'That name is too long.';
  // eslint-disable-next-line no-control-regex
  if (/[<>:"/\\|?*\x00-\x1f]/.test(name)) return 'A name cannot contain < > : " / \\ | ? or *.';
  if (name.startsWith(' ') || /[. ]$/.test(name)) {
    return 'A name cannot start with a space, or end with a space or a dot.';
  }
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) return 'Windows reserves that name.';
  return null;
}

export function packageName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9-~]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'my-project';
}

const fill = (text: string, name: string) =>
  text.replaceAll('{{projectName}}', name).replaceAll('{{packageName}}', packageName(name));

export class Templates {
  constructor(readonly directory: string) {}

  async list(): Promise<TemplateInfo[]> {
    const hasNode = which('node') !== null;
    const hasPython = ['py', 'python3', 'python'].some((program) => which(program) !== null);
    const builtIn = builtInTemplates.map(({ id, name, description, needs }): TemplateInfo => {
      let missing: string | null = null;
      if (needs === 'node' && !hasNode) missing = 'Node.js';
      if (needs === 'python' && !hasPython) missing = 'Python';
      return { id, name, description, missing, path: null };
    });

    const entries = await readdir(this.directory, { withFileTypes: true }).catch(() => []);
    const own = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && !nameProblem(entry.name))
        .map((entry) => this.describe(entry.name)),
    );
    return [...builtIn, ...own.sort((a, b) => a.name.localeCompare(b.name))];
  }

  private async describe(folder: string): Promise<TemplateInfo> {
    const path = join(this.directory, folder);
    const details = await readFile(join(path, DETAILS), 'utf8')
      .then((text) => JSON.parse(text) as { description?: unknown })
      .catch(() => ({ description: undefined }));
    const description = typeof details.description === 'string' ? details.description : '';
    return { id: `${USER}${folder}`, name: folder, description, missing: null, path };
  }

  /** The folder of a saved template. Rejects ids that point anywhere else. */
  folderOf(id: string): string {
    const name = id.startsWith(USER) ? id.slice(USER.length) : '';
    if (nameProblem(name)) throw new Error('That template does not exist.');
    return join(this.directory, name);
  }

  async create({ templateId, name, location }: NewProject): Promise<ProjectCreated> {
    const problem = nameProblem(name);
    if (problem) throw new Error(problem);
    if (!(await stat(location).catch(() => null))?.isDirectory()) {
      throw new Error('Choose an existing folder to create the project in.');
    }
    const target = join(resolve(location), name);
    const existing = await readdir(target).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw new Error(`${target} already exists and is not a folder.`);
    });
    if (existing.length > 0) throw new Error(`${target} already exists and is not empty.`);

    const builtIn = builtInTemplates.find((template) => template.id === templateId);
    if (builtIn) await writeBuiltIn(builtIn.files, target, name);
    else await copyTemplate(this.folderOf(templateId), target, name);
    return { path: target, install: await installCommand(target) };
  }

  /** Saves a folder as a template, leaving out dependencies and secrets. */
  async save(source: string, name: string, description: string): Promise<void> {
    const problem = nameProblem(name);
    if (problem) throw new Error(problem);
    const target = join(this.directory, name);
    if (await stat(target).catch(() => null)) {
      throw new Error(`A template called "${name}" already exists.`);
    }

    // The list is made first, so a folder that is too big leaves nothing behind.
    const files: { path: string; relativePath: string }[] = [];
    let bytes = 0;
    for await (const file of walk(resolve(source))) {
      if (file.relativePath === DETAILS) continue;
      if (PRIVATE.some((pattern) => pattern.test(file.relativePath))) continue;
      bytes += (await stat(file.path)).size;
      files.push(file);
      if (files.length > MAX_FILES || bytes > MAX_BYTES) {
        throw new Error('That folder is too large for a template (2,000 files or 50 MB).');
      }
    }
    if (files.length === 0) throw new Error('There are no files to save in that folder.');

    try {
      await mkdir(target, { recursive: true });
      for (const file of files) {
        const destination = join(target, file.relativePath);
        await mkdir(dirname(destination), { recursive: true });
        await copyFile(file.path, destination);
      }
      await writeFile(join(target, DETAILS), `${JSON.stringify({ description }, null, 2)}\n`);
    } catch (error) {
      await rm(target, { recursive: true, force: true });
      throw error;
    }
  }
}

async function writeBuiltIn(
  files: Record<string, string>,
  target: string,
  name: string,
): Promise<void> {
  for (const [relative, content] of Object.entries(files)) {
    const path = join(target, relative);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, fill(content, name), { flag: 'wx' });
  }
}

/** Copies a saved template, filling in placeholders in its text files. */
async function copyTemplate(source: string, target: string, name: string): Promise<void> {
  if (!(await stat(source).catch(() => null))?.isDirectory()) {
    throw new Error('That template does not exist.');
  }
  const queue = [''];
  await mkdir(target, { recursive: true });
  while (queue.length > 0) {
    const folder = queue.shift()!;
    for (const entry of await readdir(join(source, folder), { withFileTypes: true })) {
      const relative = join(folder, entry.name);
      if (entry.name === '.git' || relative === DETAILS) continue;
      if (entry.isDirectory()) {
        await mkdir(join(target, relative), { recursive: true });
        queue.push(relative);
      } else if (entry.isFile()) {
        const data = await readFile(join(source, relative));
        const text = data.length <= MAX_TEXT && !data.includes(0) ? data.toString('utf8') : null;
        // Only rewrite files that survive the round trip through text unchanged.
        const isText = text !== null && Buffer.from(text, 'utf8').equals(data);
        const output = isText ? Buffer.from(fill(text, name), 'utf8') : data;
        await writeFile(join(target, relative), output, { flag: 'wx' });
      }
    }
  }
}

/** How to fetch what the new project depends on, if it depends on anything. */
async function installCommand(project: string): Promise<string | null> {
  const read = (file: string) => readFile(join(project, file), 'utf8').catch(() => '');

  try {
    const manifest = JSON.parse(await read('package.json')) as Record<string, object>;
    const count = ['dependencies', 'devDependencies'].reduce(
      (total, key) => total + Object.keys(manifest[key] ?? {}).length,
      0,
    );
    if (count > 0) return 'npm install';
  } catch {
    // No package.json, or one that npm could not read either.
  }

  const requirements = await read('requirements.txt');
  if (!requirements.split('\n').some((line) => line.trim() && !line.trim().startsWith('#'))) {
    return null;
  }
  const python = process.platform === 'win32' ? (which('py') ? 'py' : 'python') : 'python3';
  return `${python} -m pip install -r requirements.txt`;
}

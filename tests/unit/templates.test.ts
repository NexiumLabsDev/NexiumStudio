import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { builtInTemplates } from '../../src/main/templates/builtin';
import { nameProblem, Templates } from '../../src/main/templates/templates';

let root: string;
let templates: Templates;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nexium-templates-'));
  templates = new Templates(join(root, 'templates'));
});
afterEach(() => rm(root, { recursive: true, force: true }));

async function write(files: Record<string, string | Buffer>, base: string): Promise<void> {
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(base, name)), { recursive: true });
    await writeFile(join(base, name), content);
  }
}

const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

describe('built in templates', () => {
  it('all create a project with a README and no placeholders left', async () => {
    for (const template of builtInTemplates) {
      const { path } = await templates.create({
        templateId: template.id,
        name: `My ${template.id}`,
        location: root,
      });
      for (const file of Object.keys(template.files)) {
        const text = await readFile(join(path, file), 'utf8');
        expect(text).not.toMatch(/\{\{(projectName|packageName)\}\}/);
        if (file.endsWith('.json')) expect(() => JSON.parse(text)).not.toThrow();
      }
      expect(template.files).toHaveProperty(['README.md']);
    }
  });

  it('says how to install dependencies only when there are some', async () => {
    const make = (templateId: string) =>
      templates.create({ templateId, name: templateId, location: root });
    expect((await make('react-app')).install).toBe('npm install');
    expect((await make('node-app')).install).toBeNull();
    expect((await make('python-script')).install).toBeNull();
    expect((await make('flask-app')).install).toContain('-m pip install -r requirements.txt');
  });

  it('will not write over a folder that has files', async () => {
    await write({ 'taken/keep.txt': 'mine' }, root);
    await expect(
      templates.create({ templateId: 'node-app', name: 'taken', location: root }),
    ).rejects.toThrow('not empty');
    expect(await readdir(join(root, 'taken'))).toEqual(['keep.txt']);
  });
});

describe('saved templates', () => {
  it('leave out secrets and dependencies, and fill in the new name', async () => {
    const source = join(root, 'source');
    const image = Buffer.from([0x89, 0x50, 0x00, 0xff]);
    await write(
      {
        'README.md': '# {{projectName}}\n',
        'src/app.js': 'export const id = "{{packageName}}";\n',
        'logo.png': image,
        '.env': 'TOKEN=secret',
        '.env.example': 'TOKEN=',
        'server.pem': 'secret',
        'node_modules/pkg/index.js': '',
        '.gitignore': 'dist/\n',
        'dist/out.js': '',
      },
      source,
    );
    await templates.save(source, 'Starter', 'My setup');

    const saved = (await templates.list()).find((item) => item.id === 'user:Starter');
    expect(saved).toMatchObject({ name: 'Starter', description: 'My setup' });

    const { path } = await templates.create({
      templateId: 'user:Starter',
      name: 'New Thing',
      location: root,
    });
    expect(await readFile(join(path, 'README.md'), 'utf8')).toBe('# New Thing\n');
    expect(await readFile(join(path, 'src/app.js'), 'utf8')).toContain('"new-thing"');
    expect(await readFile(join(path, 'logo.png'))).toEqual(image);
    expect(await exists(join(path, '.env.example'))).toBe(true);
    for (const gone of ['.env', 'server.pem', 'node_modules', 'dist', 'nexium-template.json']) {
      expect(await exists(join(path, gone))).toBe(false);
    }
  });

  it('refuses to replace an existing template', async () => {
    const source = join(root, 'source');
    await write({ 'a.txt': 'a' }, source);
    await templates.save(source, 'One', '');
    await expect(templates.save(source, 'One', '')).rejects.toThrow('already exists');
  });

  it('never reaches outside the templates folder', async () => {
    for (const id of ['user:..', 'user:../x', 'user:a/b', 'user:', 'other']) {
      expect(() => templates.folderOf(id)).toThrow('does not exist');
    }
    await expect(
      templates.create({ templateId: 'node-app', name: '../escape', location: root }),
    ).rejects.toThrow();
  });

  it('rejects names that are not safe folder names', () => {
    for (const name of ['', '..', 'a"b', 'a\\b', 'CON', 'trailing.', ' lead']) {
      expect(nameProblem(name)).not.toBeNull();
    }
    expect(nameProblem("Bob's app")).toBeNull();
  });
});

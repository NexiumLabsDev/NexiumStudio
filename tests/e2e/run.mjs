/**
 * Drives the built application through its main workflows.
 *
 *   npm run test:e2e
 *
 * Environment: NEXIUM_EXECUTABLE tests a packaged build, NEXIUM_SCREENSHOTS
 * saves a picture of each step.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fakeDiscord } from '../fake-discord.mjs';
import { createFixture, launch, withGit } from './harness.mjs';

const screenshots = process.env.NEXIUM_SCREENSHOTS;
const executable = process.env.NEXIUM_EXECUTABLE;
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
const gitEnv = withGit({ ...process.env });

const fixture = await createFixture();
const profile = join(fixture.root, 'profile');
const file = (name) => join(fixture.project, name);
const read = (name) => readFile(file(name), 'utf8');

const discord = await fakeDiscord();
let session = await launch({
  profile,
  target: fixture.project,
  executable,
  discord: discord.prefix,
});
let { app, page } = session;
const results = [];

async function resize() {
  await app.evaluate(({ BrowserWindow }) => {
    const [window] = BrowserWindow.getAllWindows();
    window.setSize(1360, 860);
    // Off screen, so that a stray mouse cannot interfere with the run.
    window.setPosition(-2600, 0);
  });
}

async function shot(name) {
  if (!screenshots) return;
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: join(screenshots, `${name}.png`) });
}

async function until(check, label, timeout = 20_000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      if (await check()) return;
    } catch (error) {
      last = error;
    }
    await page.waitForTimeout(100);
  }
  throw new Error(`Timed out waiting for ${label}${last ? `: ${last.message}` : ''}`);
}

async function step(name, run) {
  try {
    await run();
    results.push(`  ok    ${name}`);
  } catch (error) {
    results.push(`  FAIL  ${name}\n        ${error.message.split('\n').join('\n        ')}`);
    await shot(`failure-${results.length}`).catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }
  console.log(results.at(-1));
}

const treeItem = (name) => page.getByRole('treeitem', { name, exact: false }).first();
const tab = (name) => page.locator('.tab', { hasText: name }).first();
// Monaco draws spaces as non-breaking spaces.
const editorText = async () =>
  (await page.locator('.editor-group.is-active .view-lines').first().innerText()).replaceAll(
    '\u00a0',
    ' ',
  );
const terminalText = () => page.locator('.terminal-instance:not([hidden]) .xterm-rows').innerText();

async function command(title) {
  await page.keyboard.press(`${mod}+Shift+P`);
  await page.locator('.palette-input').fill(`>${title}`);
  await page.keyboard.press('Enter');
}

async function quickOpen(name) {
  await page.keyboard.press(`${mod}+P`);
  await page.locator('.palette-input').fill(name);
  await page.locator('.palette-row', { hasText: name }).first().waitFor();
  await page.keyboard.press('Enter');
}

await resize();

await step('opens the folder passed on the command line', async () => {
  await treeItem('package.json').waitFor();
  await until(async () => (await page.title()).startsWith('sample project'), 'window title');
  await shot('welcome');
});

await step('opens, edits and saves a file', async () => {
  await treeItem('src').click();
  await treeItem('index.js').dblclick();
  await page.locator('.view-lines', { hasText: 'hello from nexium' }).waitFor();
  await page.locator('.view-lines').click();
  await page.keyboard.press(`${mod}+End`);
  await page.keyboard.type('// edited by the test');
  await until(async () => (await page.locator('.tab.is-dirty').count()) === 1, 'unsaved marker');
  await page.keyboard.press(`${mod}+S`);
  await until(async () => (await read('src/index.js')).includes('// edited by the test'), 'save');
  await until(async () => (await page.locator('.tab.is-dirty').count()) === 0, 'clean tab');
});

await step('keeps UTF-8 BOM and CRLF line endings', async () => {
  await writeFile(file('src/windows.txt'), '\uFEFFfirst\r\nsecond\r\n');
  await treeItem('windows.txt').dblclick();
  await page.locator('.view-lines', { hasText: 'second' }).waitFor();
  await page.locator('.view-lines').click();
  await page.keyboard.press(`${mod}+End`);
  await page.keyboard.type('third');
  await page.keyboard.press(`${mod}+S`);
  await until(
    async () => (await read('src/windows.txt')) === '\uFEFFfirst\r\nsecond\r\nthird',
    'preserved bytes',
  );
  await page.keyboard.press(`${mod}+W`);
});

await step('reloads files changed by another program', async () => {
  await tab('index.js').click();
  await writeFile(file('src/index.js'), "console.log('changed outside');\n");
  await until(async () => (await editorText()).includes('outside'), 'reload');
});

await step('creates, renames and deletes from the explorer', async () => {
  await treeItem('styles').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'New File' }).click();
  await page.locator('.tree-input').fill('theme.css');
  await page.keyboard.press('Enter');
  await until(async () => (await stat(file('styles/theme.css'))).isFile(), 'new file');
  // The new file takes the keyboard once it has loaded. F2 must not race that.
  await until(
    () => page.evaluate(() => Boolean(document.activeElement?.closest('.monaco-editor'))),
    'the new file to open',
  );

  await treeItem('theme.css').click();
  await page.locator('.tree').focus();
  await page.keyboard.press('F2');
  await page.locator('.tree-input').fill('colors.css');
  await page.keyboard.press('Enter');
  await until(async () => (await stat(file('styles/colors.css'))).isFile(), 'rename');
  await tab('colors.css').waitFor();

  await treeItem('colors.css').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Move to Trash' }).click();
  await until(
    async () =>
      stat(file('styles/colors.css')).then(
        () => false,
        () => true,
      ),
    'deletion',
  );
});

await step('jumps to a file with quick open', async () => {
  await quickOpen('math.ts');
  await until(async () => (await editorText()).includes('export function add'), 'file');
  await shot('editor');
});

await step('shows the project and file on Discord', async () => {
  await until(() => discord.activities.at(-1)?.state === 'Editing math.ts', 'the Discord activity');
  assert.equal(discord.activities.at(-1).details, 'In sample project');
  assert.equal(discord.clientId, '1578874071255351438');
});

await step('draws a solid right-click menu in the editor', async () => {
  await page.locator('.view-lines').click({ button: 'right' });
  const menu = page.locator('.monaco-menu-container > .monaco-scrollable-element');
  await menu.waitFor();
  const background = await menu.evaluate((element) => getComputedStyle(element).backgroundColor);
  assert.match(background, /^rgb\(/, `see-through menu: ${background}`);
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'detached' });
});

await step('offers TypeScript completions', async () => {
  await page.locator('.view-lines').click();
  await page.keyboard.press(`${mod}+End`);
  await page.keyboard.type('tot');
  await page.keyboard.press(`${mod}+Space`);
  await page.locator('.suggest-widget .monaco-list-row', { hasText: 'total' }).first().waitFor();
  await shot('completions');
  await page.keyboard.press('Escape');
  await command('Revert File');
  await until(async () => (await page.locator('.tab.is-dirty').count()) === 0, 'revert');
});

await step('searches and replaces across the project', async () => {
  await page.keyboard.press(`${mod}+Shift+F`);
  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('accent');
  await page.locator('.result-match', { hasText: 'accent' }).first().waitFor();
  await page.getByRole('button', { name: 'Toggle Replace' }).click();
  await page.getByRole('textbox', { name: 'Replace', exact: true }).fill('brand');
  await shot('search');
  await page.getByRole('button', { name: 'Replace All' }).click();
  await page.getByRole('button', { name: 'Replace', exact: true }).click();
  await until(async () => (await read('styles/site.css')).includes('--brand'), 'replacement');
});

await step('runs commands in the integrated terminal', async () => {
  await page.keyboard.press(`${mod}+Backquote`);
  await until(async () => (await terminalText()).trim().length > 0, 'shell prompt');
  await page.keyboard.type('node -e "console.log(6*7*1000)"');
  await page.keyboard.press('Enter');
  await until(async () => (await terminalText()).includes('42000'), 'command output');
});

await step('runs the project with F5', async () => {
  await writeFile(file('src/index.js'), "console.log('project ' + 'is running');\n");
  await page.keyboard.press('F5');
  await page.locator('.palette-row', { hasText: 'start' }).first().click();
  await until(async () => (await terminalText()).includes('project is running'), 'script output');
  await until(async () => (await terminalText()).includes('exited with code 0'), 'exit code');
  // Stays visible after the program's output has repainted the terminal.
  assert.match(await page.locator('.terminal-command').innerText(), /npm run start/);
  await shot('run');
});

await step('runs the current file', async () => {
  await quickOpen('index.js');
  await page.keyboard.press(`${mod}+F5`);
  const shown = page.locator('.terminal-command');
  await until(async () => (await shown.innerText()).includes('index.js'), 'the command line');
  await until(async () => (await terminalText()).includes('project is running'), 'file output');
});

await step('lists run targets in the Run view', async () => {
  await page.keyboard.press(`${mod}+Shift+D`);
  await page.locator('.run-row', { hasText: 'start' }).first().waitFor();
  await shot('run-view');
});

await step('commits with source control', async () => {
  await page.keyboard.press(`${mod}+Shift+G`);
  await page.getByRole('button', { name: 'Initialize Repository' }).click();
  await page.locator('.change-row').first().waitFor();
  const git = (...args) =>
    execFileSync('git', args, { cwd: fixture.project, encoding: 'utf8', env: gitEnv });
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  git('config', 'core.autocrlf', 'false');

  await page.locator('.list-header', { hasText: 'Changes' }).hover();
  await page.getByRole('button', { name: 'Stage All' }).click();
  await page.getByRole('textbox', { name: 'Commit message' }).fill('Initial commit');
  await page.getByRole('button', { name: 'Commit', exact: true }).click();
  await page.getByText('Your working tree is clean').waitFor();
  assert.match(git('log', '--oneline'), /Initial commit/);
});

await step('shows a diff for a modified file', async () => {
  await writeFile(file('README.md'), '# Fixture\n\nChanged line.\n');
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.locator('.change-row', { hasText: 'README.md' }).click();
  await page.locator('.monaco-diff-editor').waitFor();
  await until(
    async () => (await page.locator('.monaco-diff-editor').innerText()).includes('Changed'),
    'diff content',
  );
  await page.waitForTimeout(500);
  await shot('diff');
});

await step('previews Markdown beside the source', async () => {
  await quickOpen('README.md');
  await command('Markdown Preview');
  await page.locator('.markdown h1', { hasText: 'Fixture' }).waitFor();
  await page.waitForTimeout(500);
  await shot('markdown');
});

await step('persists settings', async () => {
  await page.keyboard.press(`${mod}+Comma`);
  const row = page.locator('.setting', { hasText: 'Word wrap' });
  await row.locator('input').check();
  await shot('settings');
  await until(
    async () => JSON.parse(await readFile(join(profile, 'settings.json'), 'utf8')).wordWrap,
    'saved setting',
  );
});

await step('hides names or turns off the Discord status', async () => {
  const toggle = (label) => page.locator('.setting', { hasText: label }).locator('input');
  await toggle('Include project and file names').uncheck();
  await until(() => discord.activities.at(-1)?.details === 'In a project', 'hidden names');
  await toggle('Show activity on Discord').uncheck();
  await until(() => discord.connections === 0, 'disconnect');
  await toggle('Show activity on Discord').check();
  await until(() => discord.connections === 1, 'reconnect');
});

await step('changes a shortcut and uses it', async () => {
  await command('Keyboard Shortcuts');
  const change = page.getByRole('button', { name: 'Change shortcut for Toggle Minimap' });
  await change.click();
  await page.keyboard.press('F8');
  await until(async () => (await change.innerText()).includes('F8'), 'new shortcut');
  await shot('shortcuts');
  const minimap = async () =>
    JSON.parse(await readFile(join(profile, 'settings.json'), 'utf8')).minimap;
  await page.keyboard.press('F8');
  await until(async () => (await minimap()) === false, 'the shortcut to run');

  // Taking a chord that is in use asks first.
  await change.click();
  await page.keyboard.press(`${mod}+P`);
  await page.getByRole('button', { name: 'Reassign' }).click();
  await until(async () => (await change.innerText()).includes('P'), 'reassigned');
  await page.getByRole('button', { name: 'Reset all' }).click();
  await until(async () => (await change.innerText()).includes('Add'), 'reset');
});

await step('switches between themes', async () => {
  await page.keyboard.press(`${mod}+Comma`);
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  for (const [name, color] of [
    ['Midnight', 'rgb(5, 7, 15)'],
    ['Ember', 'rgb(13, 7, 5)'],
    ['Graphite', 'rgb(15, 16, 18)'],
    ['Daylight', 'rgb(232, 238, 234)'],
  ]) {
    await page.locator('.theme-card', { hasText: name }).click();
    await until(async () => (await background()) === color, `the ${name} theme`);
  }
  await shot('light-settings');
  // Reopening a loaded file must not type the Enter that chose it.
  await quickOpen('math.ts');
  await until(async () => (await editorText()).includes('export function add'), 'file');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.tab.is-dirty').count(), 0, 'Enter typed into the file');
  const titleBar = await page.locator('.titlebar').boundingBox();
  assert.equal(titleBar.height, 38, 'title bar height');
  await shot('light-editor');
});

await step('creates a project from a template, and saves one', async () => {
  await command('New Project');
  await page.locator('.template-card', { hasText: 'Node app' }).click();
  await page.getByLabel('Project name').fill('made here');
  await page.getByLabel('Location').fill(fixture.root);
  await shot('new-project');
  await page.getByRole('button', { name: 'Create Node app' }).click();
  await until(async () => (await page.title()).startsWith('made here'), 'the new project');
  const index = await readFile(join(fixture.root, 'made here', 'index.js'), 'utf8');
  assert.match(index, /Hello from made here/);
  assert.ok((await stat(join(fixture.root, 'made here', '.git'))).isDirectory());

  await command('Save Folder as Template');
  await page.getByRole('dialog').locator('input').fill('My starter');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('dialog').locator('input').fill('For tests');
  await page.getByRole('button', { name: 'Save template' }).click();
  await command('New Project');
  await page.locator('.template-card', { hasText: 'My starter' }).click();
  await shot('my-templates');

  // Back to where the remaining steps expect to be.
  await page.getByLabel('Location').fill(fixture.root);
  await page.getByLabel('Project name').fill('from mine');
  await page.getByRole('button', { name: 'Create My starter' }).click();
  await until(async () => (await page.title()).startsWith('from mine'), 'project from mine');
  await app.evaluate(({ BrowserWindow }, path) => {
    const [window] = BrowserWindow.getAllWindows();
    window.webContents.send('app:open', { path, kind: 'directory' });
  }, fixture.project);
  await until(async () => (await page.title()).startsWith('sample project'), 'the first project');
  await quickOpen('index.js');
  await quickOpen('README.md');
});

await step('asks before closing with unsaved changes', async () => {
  await quickOpen('site.css');
  await page.locator('.view-lines').last().click();
  await page.keyboard.press(`${mod}+End`);
  await page.keyboard.type('/* unsaved */');
  await command('Close Window');
  await page.getByRole('dialog').waitFor();
  await shot('unsaved');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal((await read('styles/site.css')).includes('unsaved'), false);

  const closed = app.waitForEvent('close');
  await command('Close Window');
  await page.getByRole('button', { name: "Don't Save" }).click();
  await closed;
});

await step('restores the previous session', async () => {
  session = await launch({ profile, executable });
  ({ app, page } = session);
  await resize();
  await treeItem('package.json').waitFor();
  await tab('README.md').waitFor();
  await tab('index.js').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.mode), 'light');
  await shot('light-restored');
});

await step('logs no errors', async () => {
  assert.deepEqual(session.problems, []);
});

await app.close().catch(() => {});
await discord.close();
await fixture.remove().catch(() => {});

const failed = results.filter((line) => line.includes('FAIL')).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);

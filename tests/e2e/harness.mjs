import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { _electron as electron } from 'playwright';

const require = createRequire(import.meta.url);

/** PATH with a bundled Git in front, for machines without a system install. */
export function withGit(env) {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
    return env;
  } catch {
    const bundled = join(dirname(require.resolve('dugite/package.json')), 'git');
    const bin = join(bundled, process.platform === 'win32' ? 'cmd' : 'bin');
    const key = Object.keys(env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
    return { ...env, [key]: `${bin}${delimiter}${env[key]}` };
  }
}

const fixtureFiles = {
  'package.json': JSON.stringify(
    { name: 'fixture', private: true, type: 'module', scripts: { start: 'node src/index.js' } },
    null,
    2,
  ),
  'README.md': '# Fixture\n\nA small project used by the end to end tests.\n\n- one\n- two\n',
  '.gitignore': 'dist/\n',
  'src/index.js': "const greeting = 'hello from nexium';\nconsole.log(greeting);\n",
  'src/math.ts':
    'export function add(a: number, b: number): number {\n  return a + b;\n}\n\nexport const total = add(2, 3);\n',
  'dist/ignored.js': 'const greeting = 1;\n',
  'styles/site.css': ':root {\n  --accent: #79ff9f;\n}\n',
};

export async function createFixture() {
  const root = await mkdtemp(join(tmpdir(), 'nexium-e2e-'));
  const project = join(root, 'sample project');
  for (const [name, content] of Object.entries(fixtureFiles)) {
    await mkdir(dirname(join(project, name)), { recursive: true });
    await writeFile(join(project, name), content);
  }
  return { root, project, remove: () => rm(root, { recursive: true, force: true }) };
}

/** Starts the built app (or a packaged one) against a throwaway profile. */
export async function launch({ profile, target, executable, discord }) {
  const env = withGit({ ...process.env, NEXIUM_USER_DATA: profile });
  // Never the real Discord: a test run must not show up in anyone's status.
  env.NEXIUM_DISCORD_PIPE = discord ?? join(tmpdir(), 'nexium-no-discord-');
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch(
    executable
      ? { executablePath: executable, args: target ? [target] : [], env }
      : { args: [resolve('.'), ...(target ? [target] : [])], env },
  );
  const page = await app.firstWindow();
  const problems = [];
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });
  await page.waitForSelector('.titlebar');
  return { app, page, problems };
}

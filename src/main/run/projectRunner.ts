import { readdir, readFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import type { RunTarget } from '../../shared/types';
import { which } from '../util/which';
import { fileTarget } from './fileRunner';
import { quote } from './quote';

interface Project {
  root: string;
  files: Set<string>;
}

type Detector = (project: Project) => Promise<RunTarget[]> | RunTarget[];

const isWindows = process.platform === 'win32';

const target = (
  project: Project,
  group: string,
  label: string,
  command: string,
  cwd = project.root,
): RunTarget => ({ id: `${group}:${label}`, group, label, command, cwd });

const readProjectFile = (project: Project, name: string) =>
  readFile(join(project.root, name), 'utf8').catch(() => '');

/** Tasks the project author defined in `.nexium/tasks.json`. */
const customTasks: Detector = async (project) => {
  const source = await readProjectFile(project, join('.nexium', 'tasks.json'));
  if (!source) return [];
  try {
    const { tasks } = JSON.parse(source) as {
      tasks?: { name?: unknown; command?: unknown; cwd?: unknown }[];
    };
    return (tasks ?? []).flatMap((task) => {
      if (typeof task.name !== 'string' || typeof task.command !== 'string') return [];
      const cwd = typeof task.cwd === 'string' ? resolve(project.root, task.cwd) : project.root;
      if (cwd !== project.root && !cwd.startsWith(project.root + sep)) return [];
      return [target(project, 'Tasks', task.name, task.command, cwd)];
    });
  } catch {
    return [];
  }
};

const npmScripts: Detector = async (project) => {
  if (!project.files.has('package.json')) return [];
  let scripts: Record<string, string>;
  try {
    scripts = JSON.parse(await readProjectFile(project, 'package.json')).scripts ?? {};
  } catch {
    return [];
  }

  let manager = 'npm';
  if (project.files.has('pnpm-lock.yaml')) manager = 'pnpm';
  else if (project.files.has('yarn.lock')) manager = 'yarn';
  else if (project.files.has('bun.lockb') || project.files.has('bun.lock')) manager = 'bun';

  const priority = ['dev', 'start', 'serve', 'build', 'test'];
  const rank = (name: string) => priority.indexOf(name) + 1 || priority.length + 1;
  const targets = Object.keys(scripts)
    .sort((a, b) => rank(a) - rank(b))
    .map((name) => target(project, manager, name, `${manager} run ${quote(name)}`));
  targets.push(target(project, manager, 'install', `${manager} install`));
  return targets;
};

const cargo: Detector = (project) =>
  project.files.has('Cargo.toml')
    ? ['run', 'build', 'test'].map((verb) => target(project, 'Cargo', verb, `cargo ${verb}`))
    : [];

const goModule: Detector = (project) =>
  project.files.has('go.mod')
    ? [
        target(project, 'Go', 'run', 'go run .'),
        target(project, 'Go', 'build', 'go build ./...'),
        target(project, 'Go', 'test', 'go test ./...'),
      ]
    : [];

const dotnet: Detector = (project) =>
  [...project.files].some((name) => /\.(sln|slnx|csproj|fsproj)$/i.test(name))
    ? ['run', 'build', 'test'].map((verb) => target(project, '.NET', verb, `dotnet ${verb}`))
    : [];

const pythonProject: Detector = (project) => {
  const python = isWindows ? (which('py') ? 'py' : 'python') : 'python3';
  const targets: RunTarget[] = [];
  if (project.files.has('manage.py')) {
    targets.push(target(project, 'Python', 'runserver', `${python} manage.py runserver`));
  }
  for (const entry of ['main.py', 'app.py', '__main__.py']) {
    if (project.files.has(entry)) {
      targets.push(target(project, 'Python', entry, `${python} ${entry}`));
    }
  }
  if (project.files.has('requirements.txt')) {
    targets.push(
      target(
        project,
        'Python',
        'install requirements',
        `${python} -m pip install -r requirements.txt`,
      ),
    );
  }
  return targets;
};

const jvm: Detector = (project) => {
  if (project.files.has('pom.xml')) {
    return ['compile', 'test', 'package'].map((goal) =>
      target(project, 'Maven', goal, `mvn ${goal}`),
    );
  }
  if (project.files.has('build.gradle') || project.files.has('build.gradle.kts')) {
    let gradle = 'gradle';
    if (project.files.has('gradlew')) gradle = isWindows ? 'gradlew.bat' : './gradlew';
    return ['run', 'build', 'test'].map((task) =>
      target(project, 'Gradle', task, `${gradle} ${task}`),
    );
  }
  return [];
};

const make: Detector = async (project) => {
  const name = ['Makefile', 'makefile', 'GNUmakefile'].find((file) => project.files.has(file));
  if (!name) return [];
  const source = await readProjectFile(project, name);
  const targets = [...source.matchAll(/^([A-Za-z0-9][\w.-]*)\s*:(?!=)/gm)].map(
    (match) => match[1]!,
  );
  return [...new Set(targets)]
    .slice(0, 20)
    .map((goal) => target(project, 'Make', goal, `make ${goal}`));
};

const cmake: Detector = (project) =>
  project.files.has('CMakeLists.txt')
    ? [target(project, 'CMake', 'configure and build', 'cmake -B build && cmake --build build')]
    : [];

const compose: Detector = (project) =>
  ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml'].some((file) =>
    project.files.has(file),
  )
    ? [target(project, 'Docker', 'compose up', 'docker compose up')]
    : [];

const detectors: Detector[] = [
  customTasks,
  npmScripts,
  cargo,
  goModule,
  dotnet,
  pythonProject,
  jvm,
  make,
  cmake,
  compose,
];

export async function findRunTargets(
  root: string | null,
  activeFile: string | null,
): Promise<RunTarget[]> {
  const targets: RunTarget[] = [];
  const current = activeFile ? fileTarget(activeFile) : null;

  if (root) {
    const project: Project = {
      root: resolve(root),
      files: new Set(await readdir(root).catch(() => [])),
    };
    for (const detect of detectors) targets.push(...(await detect(project)));
  }
  if (current) targets.push(current);
  return targets;
}

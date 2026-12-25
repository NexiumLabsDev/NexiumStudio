import { spawn } from 'node:child_process';
import electron from 'electron';
import { context } from 'esbuild';
import { createServer } from 'vite';
import { mainBuildOptions } from './esbuild.config.mjs';

const server = await createServer();
await server.listen();
const url = server.resolvedUrls.local[0];

let app = null;
let restarting = false;

function launch() {
  app = spawn(electron, ['.', ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, NEXIUM_DEV_URL: url },
  });
  app.on('exit', () => {
    if (restarting) {
      restarting = false;
      launch();
    } else {
      process.exit(0);
    }
  });
}

const restartPlugin = {
  name: 'restart-electron',
  setup(build) {
    build.onEnd((result) => {
      if (result.errors.length > 0) return;
      if (!app) {
        launch();
      } else {
        restarting = true;
        app.kill();
      }
    });
  },
};

const options = mainBuildOptions({ production: false });
const watcher = await context({ ...options, plugins: [restartPlugin] });
await watcher.watch();

import { rm } from 'node:fs/promises';
import { build as esbuild } from 'esbuild';
import { build as vite } from 'vite';
import { mainBuildOptions } from './esbuild.config.mjs';
import { writeNotices } from './notices.mjs';

await rm('dist', { recursive: true, force: true });
await Promise.all([esbuild(mainBuildOptions({ production: true })), vite()]);
await writeNotices();

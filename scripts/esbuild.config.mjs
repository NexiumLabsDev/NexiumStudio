/** Shared esbuild settings for the Electron main and preload bundles. */
export function mainBuildOptions({ production }) {
  return {
    entryPoints: {
      'main/index': 'src/main/index.ts',
      'main/searchWorker': 'src/main/search/worker.ts',
      'preload/index': 'src/preload/index.ts',
    },
    outdir: 'dist',
    outExtension: { '.js': '.cjs' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron', '@lydell/node-pty'],
    sourcemap: !production,
    minify: production,
    keepNames: true,
    logLevel: 'info',
  };
}

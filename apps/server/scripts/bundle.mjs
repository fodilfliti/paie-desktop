/**
 * Bundle the sync server into self-contained ESM files (no node_modules / tsx needed at runtime).
 *
 *   npm run build -w @paie/server
 *
 * Output: apps/server/dist/{server,migrate,reset}.mjs — they read SQL from ../db (keep that layout).
 */
import { build } from 'esbuild';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const outdir = join(serverDir, 'dist');

rmSync(outdir, { recursive: true, force: true });

await build({
  absWorkingDir: serverDir,
  entryPoints: {
    server: 'src/index.ts',
    migrate: 'src/migrate.ts',
    reset: 'src/reset.ts',
  },
  outdir,
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  splitting: false,
  minify: false,
  sourcemap: false,
  legalComments: 'none',
  // pg only loads pg-native when NODE_PG_FORCE_NATIVE is set.
  external: ['pg-native'],
  // CJS deps (express, pg) call require() on Node builtins inside an ESM bundle.
  banner: {
    js: "import { createRequire as __ojorCreateRequire } from 'node:module';\nconst require = __ojorCreateRequire(import.meta.url);",
  },
  logLevel: 'info',
});

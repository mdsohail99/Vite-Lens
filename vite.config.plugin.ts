// Builds the Vite plugin, CLI runner, and universal runtime.
// Two configs (ES + CJS) instead of one dual-format build: Vite 8/Rolldown
// replaces import.meta with {} in CJS output, which broke dist/plugin.cjs
// (src/plugin.ts resolves its own path via import.meta.url). The CJS config
// defines import.meta.url as the equivalent __filename-based URL.
import { defineConfig, type UserConfig } from 'vite';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function makeConfig(format: 'es' | 'cjs'): UserConfig {
  return {
    define: {
      // Runtime bundles React (kept bundled so it works in any app); force
      // the production React build so dev-only code is tree-shaken out.
      // Without this, dist/runtime.* shipped the React development build
      // (~1.7 MB each).
      'process.env.NODE_ENV': JSON.stringify('production'),
      ...(format === 'cjs'
        ? {
            'import.meta.url':
              "require('url').pathToFileURL(__filename).href",
          }
        : {}),
    },
    esbuild: {
      legalComments: 'none',
    },
    build: {
      lib: {
        entry: {
          plugin: resolve(__dirname, 'src/plugin.ts'),
          cli: resolve(__dirname, 'src/cli.ts'),
          runtime: resolve(__dirname, 'src/runtime.ts'),
        },
        formats: [format],
        fileName: (_format, entryName) =>
          `${entryName}.${format === 'cjs' ? 'cjs' : 'js'}`,
      },
      outDir: 'dist',
      emptyOutDir: false,
      rollupOptions: {
        treeshake: true,
        external: [
          'vite',
          'path',
          'fs',
          'url',
          'child_process',
          'readline',
          'node:path',
          'node:fs',
          'node:url',
          'node:child_process',
          'node:readline',
        ],
        output: {
          exports: 'named',
          compact: true,
        },
      },
      // true = Vite's default minifier (esbuild on Vite <=7, oxc on Vite 8;
      // naming 'esbuild' explicitly breaks on Vite 8 without esbuild installed)
      minify: true,
      target: 'es2022',
    },
  };
}

// Run twice from package.json: `vite build --config vite.config.plugin.ts`
// (ES) and the same with `--mode cjs` (CJS).
export default defineConfig(({ mode }) =>
  makeConfig(mode === 'cjs' ? 'cjs' : 'es'),
);

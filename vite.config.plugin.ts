// Builds the Vite plugin and CLI runner (CJS + ESM, Node target, no React)
import { defineConfig } from 'vite';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  build: {
    lib: {
      entry: {
        plugin: resolve(__dirname, 'src/plugin.ts'),
        cli: resolve(__dirname, 'src/cli.ts'),
      },
      formats: ['es', 'cjs'],
      fileName: (format, entryName) => `${entryName}.${format === 'cjs' ? 'cjs' : 'js'}`,
    },
    outDir: 'dist',
    emptyOutDir: false,
    rollupOptions: {
      external: [
        'vite',
        'path',
        'fs',
        'url',
        'child_process',
        'node:path',
        'node:fs',
        'node:url',
        'node:child_process',
      ],
      output: {
        exports: 'named',
      },
    },
    minify: false,
    target: 'node18',
  },
});

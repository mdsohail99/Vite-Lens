// Builds the self-contained inspector bundle (React bundled in, IIFE format)
// This file is served at runtime by the plugin middleware.
import { defineConfig } from 'vite';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import react from '@vitejs/plugin-react';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  define: {
    // Strip React dev warnings in the bundled inspector to keep it lightweight
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    lib: {
      entry: resolve(__dirname, 'src/inspector/index.tsx'),
      formats: ['iife'],
      name: 'ViteLens',
      fileName: () => 'inspector.iife.js',
    },
    outDir: 'dist',
    emptyOutDir: false, // Don't wipe plugin.js if built first
    rollupOptions: {
      // Bundle React inside — inspector must be fully self-contained
      // so it works in any project regardless of its React setup
      output: {
        exports: 'named',
      },
    },
    minify: true,
    target: 'es2018',
  },
});

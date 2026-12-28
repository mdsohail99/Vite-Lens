import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { loadPlugin, makeFixtureApp, repoRoot } from './helpers.mjs';

function allFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? allFiles(p) : [p];
  });
}

test('production build contains zero vite-lens traces', async () => {
  const { build } = await import('vite');
  const { viteLens } = await loadPlugin();
  const { root } = makeFixtureApp();
  const outDir = join(root, 'dist-out');

  await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [viteLens({ editor: 'vscode' })],
    build: { outDir, emptyOutDir: true },
    resolve: { alias: {
      react: join(repoRoot, 'node_modules/react'),
      'react-dom': join(repoRoot, 'node_modules/react-dom'),
    } },
  });

  const files = allFiles(outDir);
  assert.ok(files.length > 0, 'build produced output');
  const forbidden = [
    'data-lens-source',
    'data-vite-lens-bootstrap',
    '__vite_lens__',
    '__VITE_LENS_PROJECT_ROOT__',
    root, // absolute local project path must never ship
  ];
  for (const file of files) {
    if (statSync(file).size > 5_000_000) continue;
    const content = readFileSync(file, 'utf8');
    for (const needle of forbidden) {
      assert.ok(!content.includes(needle), `${file} must not contain ${JSON.stringify(needle)}`);
    }
  }
  // No forced sourcemaps in production output.
  const maps = files.filter((f) => f.endsWith('.map'));
  assert.deepEqual(maps, [], 'vite-lens must not force sourcemap output in production builds');
});

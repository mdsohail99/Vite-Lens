import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cliPath, makeTempDir } from './helpers.mjs';

function runCli(cwd, ...args) {
  return execFileSync(process.execPath, [cliPath, ...args], {
    cwd, encoding: 'utf8', timeout: 30_000,
    env: { ...process.env, NO_COLOR: '1', TERM: 'dumb' },
  });
}

const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

test('CLI enable/status/inject/clean cycle on a temp project', () => {
  const root = makeTempDir('vite-lens-cli-');
  mkdirSync(join(root, 'src'), { recursive: true });
  const configPath = join(root, 'vite.config.ts');
  const entryPath = join(root, 'src', 'main.tsx');
  const originalConfig = [
    "import { defineConfig } from 'vite';",
    "import react from '@vitejs/plugin-react';",
    '',
    'export default defineConfig({',
    '  plugins: [react()],',
    '});',
    '',
  ].join('\n');
  const originalEntry = "import React from 'react';\nconsole.log(React);\n";
  writeFileSync(configPath, originalConfig);
  writeFileSync(entryPath, originalEntry);
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'cli-fixture', private: true, type: 'module' }));

  // enable: import + plugin inserted, viteLens before react() (line-number correctness)
  const enableOut = stripAnsi(runCli(root, 'enable'));
  assert.match(enableOut, /Enabled|enabled/);
  const enabled = readFileSync(configPath, 'utf8');
  assert.match(enabled, /from ['"]vite-lens['"]/);
  assert.match(enabled, /viteLens\(/);
  assert.ok(
    enabled.indexOf('viteLens(') < enabled.indexOf('react()'),
    'viteLens() must come before react() so line numbers stay exact',
  );

  // status: reports enabled
  const statusOut = stripAnsi(runCli(root, 'status'));
  assert.match(statusOut, /ENABLED/);

  // inject: runtime import added to entry
  runCli(root, 'inject', 'src/main.tsx');
  assert.match(readFileSync(entryPath, 'utf8'), /vite-lens\/runtime/);

  // clean: plugin/import removed from config and runtime import removed from entry
  runCli(root, 'clean');
  const cleaned = readFileSync(configPath, 'utf8');
  assert.ok(!cleaned.includes('vite-lens'), 'clean removes vite-lens from config');
  assert.ok(!cleaned.includes('viteLens('), 'clean removes viteLens() call');
  assert.match(cleaned, /react\(\)/, 'clean keeps the rest of the config intact');
  assert.ok(!readFileSync(entryPath, 'utf8').includes('vite-lens/runtime'),
    'clean removes the injected runtime import');
});

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join, delimiter } from 'node:path';
import { makeFixtureApp, makeFakeEditors, startDevServer, waitFor } from './helpers.mjs';

// Expected command shape per editor id, for file src/App.jsx line 3 col 24.
// {file} is replaced with the absolute fixture path.
const CASES = [
  ['vscode', 'code -g {file}:3:24'],
  ['cursor', 'cursor -g {file}:3:24'],
  ['windsurf', 'windsurf -g {file}:3:24'],
  ['devin-desktop', 'devin-desktop -g {file}:3:24'],
  ['antigravity', 'antigravity-ide -g {file}:3:24'],
  ['vscode-insiders', 'code-insiders -g {file}:3:24'],
  ['vscodium', 'codium -g {file}:3:24'],
  ['webstorm', 'webstorm --line 3 --column 24 {file}'],
  ['intellij', 'idea --line 3 --column 24 {file}'],
  ['phpstorm', 'phpstorm --line 3 --column 24 {file}'],
  ['pycharm', 'pycharm --line 3 --column 24 {file}'],
  ['zed', 'zed {file}:3:24'],
  ['sublime', 'subl {file}:3:24'],
];
const ALL_BINS = ['code', 'cursor', 'windsurf', 'devin-desktop', 'antigravity-ide',
  'code-insiders', 'codium', 'webstorm', 'idea', 'phpstorm', 'pycharm', 'zed', 'subl'];

let fixture, fake, server, base;
const originalPath = process.env.PATH;
const originalLocalAppData = process.env.LOCALAPPDATA;

before(async () => {
  // Prevent the antigravity test from launching a real local IDE install.
  delete process.env.LOCALAPPDATA;
  fixture = makeFixtureApp();
  fake = makeFakeEditors();
  fake.install(ALL_BINS);
  fake.use();
  ({ server, base } = await startDevServer(fixture.root));
});

after(async () => {
  process.env.PATH = originalPath;
  if (originalLocalAppData === undefined) delete process.env.LOCALAPPDATA;
  else process.env.LOCALAPPDATA = originalLocalAppData;
  await server?.close();
});

async function openInEditor(ide) {
  fake.clear();
  const res = await fetch(`${base}/__vite_lens__/open-in-editor?file=src/App.jsx&line=3&col=24&ide=${ide}`);
  assert.equal(res.status, 200, `endpoint responds 200 for ${ide}`);
  const lines = await waitFor(() => (fake.read().length ? fake.read() : null));
  return lines ?? [];
}

const isWin = process.platform === 'win32';
// Windows may report the temp dir as an 8.3 short path (RUNNER~1) in the
// test process while the plugin resolves the real long path (runneradmin).
// Compare commands with the fixture-dir prefix normalised away.
const normaliseCmd = (line) =>
  line.replace(/[^\s]*?(vite-lens-fixture-[^\\/\s]+)/, '$1');
const assertCmd = (lines, want) =>
  assert.deepEqual(lines.map(normaliseCmd), [normaliseCmd(want)]);
const pathForOnly = (dir) => isWin ? dir : `${dir}${delimiter}/usr/bin${delimiter}/bin`;

for (const [ide, expected] of CASES) {
  test(`editor command: ${ide}`, async (t) => {
    // On Windows, src/plugin.ts intentionally spawns webstorm/idea without .cmd.
    if (isWin && (ide === 'webstorm' || ide === 'intellij')) {
      t.skip(`${ide} does not use a .cmd shim in src/plugin.ts on Windows`);
      return;
    }
    const lines = await openInEditor(ide);
    const want = expected.replace('{file}', join(fixture.root, 'src', 'App.jsx'));
    assertCmd(lines, want);
  });
}

test('windsurf falls back to devin-desktop when windsurf binary is missing', async () => {
  // Fresh fake dir with ONLY devin-desktop installed.
  const only = makeFakeEditors();
  only.install(['devin-desktop']);
  process.env.PATH = pathForOnly(only.dir);
  try {
    const res = await fetch(`${base}/__vite_lens__/open-in-editor?file=src/App.jsx&line=3&col=24&ide=windsurf`);
    assert.equal(res.status, 200);
    const lines = await waitFor(() => (only.read().length ? only.read() : null));
    assertCmd(lines, `devin-desktop -g ${join(fixture.root, 'src', 'App.jsx')}:3:24`);
  } finally {
    process.env.PATH = originalPath;
    fake.use();
  }
});

test('devin-desktop falls back to windsurf when devin-desktop binary is missing', async () => {
  const only = makeFakeEditors();
  only.install(['windsurf']);
  process.env.PATH = pathForOnly(only.dir);
  try {
    const res = await fetch(`${base}/__vite_lens__/open-in-editor?file=src/App.jsx&line=3&col=24&ide=devin-desktop`);
    assert.equal(res.status, 200);
    const lines = await waitFor(() => (only.read().length ? only.read() : null));
    assertCmd(lines, `windsurf -g ${join(fixture.root, 'src', 'App.jsx')}:3:24`);
  } finally {
    process.env.PATH = originalPath;
    fake.use();
  }
});

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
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

before(async () => {
  fixture = makeFixtureApp();
  fake = makeFakeEditors();
  fake.install(ALL_BINS);
  fake.use();
  ({ server, base } = await startDevServer(fixture.root));
});

after(async () => {
  process.env.PATH = originalPath;
  await server?.close();
});

async function openInEditor(ide) {
  fake.clear();
  const res = await fetch(`${base}/__vite_lens__/open-in-editor?file=src/App.jsx&line=3&col=24&ide=${ide}`);
  assert.equal(res.status, 200, `endpoint responds 200 for ${ide}`);
  const lines = await waitFor(() => (fake.read().length ? fake.read() : null));
  return lines ?? [];
}

for (const [ide, expected] of CASES) {
  test(`editor command: ${ide}`, async () => {
    const lines = await openInEditor(ide);
    const want = expected.replace('{file}', join(fixture.root, 'src', 'App.jsx'));
    assert.deepEqual(lines, [want]);
  });
}

test('windsurf falls back to devin-desktop when windsurf binary is missing', async () => {
  // Fresh fake dir with ONLY devin-desktop installed.
  const only = makeFakeEditors();
  only.install(['devin-desktop']);
  process.env.PATH = `${only.dir}:/usr/bin:/bin`;
  try {
    const res = await fetch(`${base}/__vite_lens__/open-in-editor?file=src/App.jsx&line=3&col=24&ide=windsurf`);
    assert.equal(res.status, 200);
    const lines = await waitFor(() => (only.read().length ? only.read() : null));
    assert.deepEqual(lines, [`devin-desktop -g ${join(fixture.root, 'src', 'App.jsx')}:3:24`]);
  } finally {
    fake.use();
  }
});

test('devin-desktop falls back to windsurf when devin-desktop binary is missing', async () => {
  const only = makeFakeEditors();
  only.install(['windsurf']);
  process.env.PATH = `${only.dir}:/usr/bin:/bin`;
  try {
    const res = await fetch(`${base}/__vite_lens__/open-in-editor?file=src/App.jsx&line=3&col=24&ide=devin-desktop`);
    assert.equal(res.status, 200);
    const lines = await waitFor(() => (only.read().length ? only.read() : null));
    assert.deepEqual(lines, [`windsurf -g ${join(fixture.root, 'src', 'App.jsx')}:3:24`]);
  } finally {
    fake.use();
  }
});

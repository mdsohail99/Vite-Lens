import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeFixtureApp, makeFakeEditors, startDevServer, sleep } from './helpers.mjs';

let fixture, fake, server, base, port;
const originalPath = process.env.PATH;

before(async () => {
  fixture = makeFixtureApp();
  fake = makeFakeEditors();
  fake.install(['code']);
  fake.use();
  ({ server, base, port } = await startDevServer(fixture.root));
});

after(async () => {
  process.env.PATH = originalPath;
  await server?.close();
});

async function request(path, headers = {}) {
  fake.clear();
  const res = await fetch(`${base}${path}`, { headers });
  await sleep(300); // give a (wrongly) spawned editor time to log
  return { status: res.status, editorCalls: fake.read() };
}

test('file inside project is allowed', async () => {
  const { status, editorCalls } = await request('/__vite_lens__/open-in-editor?file=src/App.jsx&line=2&col=3&ide=vscode');
  assert.equal(status, 200);
  assert.equal(editorCalls.length, 1);
});

test('absolute path outside project is rejected and editor not launched', async () => {
  const { status, editorCalls } = await request('/__vite_lens__/open-in-editor?file=/etc/passwd&line=1&col=1&ide=vscode');
  assert.ok(status >= 400, `expected rejection status, got ${status}`);
  assert.deepEqual(editorCalls, [], 'editor must not be launched for paths outside the project');
});

test('relative traversal outside project is rejected', async () => {
  const { status, editorCalls } = await request('/__vite_lens__/open-in-editor?file=../../../../etc/passwd&line=1&col=1&ide=vscode');
  assert.ok(status >= 400, `expected rejection status, got ${status}`);
  assert.deepEqual(editorCalls, []);
});

test('non-localhost Origin is rejected', async () => {
  const { status, editorCalls } = await request(
    '/__vite_lens__/open-in-editor?file=src/App.jsx&line=2&col=3&ide=vscode',
    { Origin: 'https://evil.example.com' },
  );
  assert.ok(status >= 400, `expected rejection status, got ${status}`);
  assert.deepEqual(editorCalls, [], 'editor must not be launched for cross-origin requests');
});

test('non-localhost Host is rejected (DNS rebinding)', async () => {
  // fetch() forbids setting Host; use raw http.
  const { request: httpRequest } = await import('node:http');
  fake.clear();
  const status = await new Promise((resolve, reject) => {
    const req = httpRequest({
      host: '127.0.0.1', port, path: '/__vite_lens__/open-in-editor?file=src/App.jsx&line=2&col=3&ide=vscode',
      headers: { Host: 'evil.example.com' },
    }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject);
    req.end();
  });
  await sleep(300);
  assert.ok(status >= 400, `expected rejection status, got ${status}`);
  assert.deepEqual(fake.read(), [], 'editor must not be launched for non-localhost Host');
});

test('select-directory rejects non-localhost Origin', async () => {
  const { status } = await request('/__vite_lens__/select-directory', { Origin: 'https://evil.example.com' });
  assert.ok(status >= 400, `expected rejection status, got ${status}`);
});

test('IPv6 localhost [::1] Host and Origin are allowed', async () => {
  const { request: httpRequest } = await import('node:http');
  fake.clear();
  const status = await new Promise((resolve, reject) => {
    const req = httpRequest({
      host: '127.0.0.1', port, path: '/__vite_lens__/open-in-editor?file=src/App.jsx&line=2&col=3&ide=vscode',
      headers: { Host: `[::1]:${port}`, Origin: `http://[::1]:${port}` },
    }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
    req.on('error', reject);
    req.end();
  });
  await sleep(300);
  assert.equal(status, 200, `expected 200 for IPv6 localhost, got ${status}`);
  assert.equal(fake.read().length, 1);
});

test('absolute path outside project matching an existing basename is rejected', async () => {
  const { status, editorCalls } = await request('/__vite_lens__/open-in-editor?file=/etc/App.jsx&line=1&col=1&ide=vscode');
  assert.equal(status, 403, `expected 403 for outside-root path with matching basename, got ${status}`);
  assert.deepEqual(editorCalls, []);
});

test('symlink pointing outside project is rejected', async (t) => {
  const { symlinkSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { makeTempDir } = await import('./helpers.mjs');
  const outsideDir = makeTempDir('vite-lens-outside-');
  const secretFile = join(outsideDir, 'secret.txt');
  writeFileSync(secretFile, 'nope');
  const linkPath = join(fixture.root, 'src', 'escape.txt');
  try {
    symlinkSync(secretFile, linkPath);
  } catch (err) {
    t.skip(`symlink creation not permitted in this environment: ${err.code}`);
    return;
  }
  const { status, editorCalls } = await request('/__vite_lens__/open-in-editor?file=src/escape.txt&line=1&col=1&ide=vscode');
  assert.equal(status, 403, `expected 403 for symlink escape, got ${status}`);
  assert.deepEqual(editorCalls, []);
});

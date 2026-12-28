// Shared helpers for Vite-Lens portable tests. Node built-ins + installed deps only.
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, readFileSync, existsSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, delimiter } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
export const pluginPath = join(repoRoot, 'dist', 'plugin.js');
export const cliPath = join(repoRoot, 'dist', 'cli.js');

export function loadPlugin() {
  return import(pathToFileURL(pluginPath).href);
}

/** Normalise a Vite plugin hook that may be a function or { handler }. */
export function hook(plugin, name) {
  const h = plugin[name];
  if (!h) return null;
  return typeof h === 'function' ? h : h.handler;
}

export function transformCode(viteLens, code, id = '/project/src/App.tsx', options = {}) {
  const plugin = viteLens(options);
  const t = hook(plugin, 'transform');
  const out = t.call({}, code, id);
  return typeof out === 'string' ? out : out?.code ?? code;
}

/** Extract [{tag, file, line, col}] from transformed code. */
export function extractTags(code) {
  const tags = [];
  const re = /<([A-Za-z][\w.$-]*)\s+data-lens-source="([^"]+):(\d+):(\d+)"/g;
  let m;
  while ((m = re.exec(code))) tags.push({ tag: m[1], file: m[2], line: +m[3], col: +m[4] });
  return tags;
}

export function makeTempDir(prefix = 'vite-lens-test-') {
  // Canonicalise: on Windows tmpdir() can be an 8.3 short path
  // (C:\Users\RUNNER~1\...) while the plugin resolves real paths
  // (C:\Users\runneradmin\...), which broke editor-command assertions.
  return realpathSync(mkdtempSync(join(tmpdir(), prefix)));
}

/** Minimal React-free Vite fixture app (plain JS entry) using the built plugin. */
export function makeFixtureApp({ entry = null, editor = 'vscode' } = {}) {
  const root = makeTempDir('vite-lens-fixture-');
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'fixture', private: true, type: 'module' }));
  writeFileSync(join(root, 'index.html'),
    '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.jsx"></script></body></html>');
  writeFileSync(join(root, 'src', 'main.jsx'), entry ?? [
    'export function App() {',
    '  return (',
    '    <main>',
    '      <h1>Hello fixture</h1>',
    '      <button>Click me</button>',
    '    </main>',
    '  );',
    '}',
    'document.getElementById("root").textContent = "fixture";',
    '',
  ].join('\n'));
  writeFileSync(join(root, 'src', 'App.jsx'),
    'export default function App() {\n  return <main><h1>Hi</h1></main>;\n}\n');
  return { root, editor };
}

export async function startDevServer(root, editor = 'vscode') {
  const { createServer } = await import('vite');
  const { viteLens } = await loadPlugin();
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [viteLens({ editor })],
    server: { port: 0, strictPort: false, host: '127.0.0.1' },
  });
  await server.listen();
  const { port } = server.httpServer.address();
  return { server, base: `http://127.0.0.1:${port}`, port };
}

/**
 * Create fake editor executables that append "name arg1 arg2..." to a log file.
 * Returns { dir, log, read(), install(names), use() } — call use() to prepend to PATH.
 */
export function makeFakeEditors() {
  const dir = makeTempDir('vite-lens-fake-editors-');
  const log = join(dir, 'calls.log');
  writeFileSync(log, '');
  const isWin = process.platform === 'win32';
  const loggerScript = join(dir, '_log.mjs');
  if (isWin) {
    writeFileSync(
      loggerScript,
      `import { appendFileSync } from 'node:fs';\nconst [name, ...args] = process.argv.slice(2);\nappendFileSync(${JSON.stringify(log)}, name + (args.length ? ' ' + args.join(' ') : '') + '\\n');\n`,
    );
  }
  const install = (names) => {
    for (const name of names) {
      if (isWin) {
        const script = join(dir, `${name}.cmd`);
        writeFileSync(script, `@echo off\r\n"${process.execPath}" "${loggerScript}" ${name} %*\r\n`);
      } else {
        const script = join(dir, name);
        writeFileSync(script, `#!/bin/sh\necho "${name} $@" >> ${JSON.stringify(log)}\n`);
        chmodSync(script, 0o755);
      }
    }
  };
  const use = () => { process.env.PATH = `${dir}${delimiter}${process.env.PATH}`; };
  const read = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split(/\r?\n/).filter(Boolean) : []);
  const clear = () => writeFileSync(log, '');
  return { dir, log, install, use, read, clear };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(fn, timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const v = fn();
    if (v) return v;
    await sleep(50);
  }
  return fn();
}

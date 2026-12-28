import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, cpSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlugin, transformCode, extractTags, makeTempDir, makeFakeEditors, sleep } from './helpers.mjs';

const { viteLens } = await loadPlugin();
const fixtureSrc = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'complex-src');

// Exact JSX opening-tag counts per fixture file (counted from source).
// The clinic dashboard renders 150 DOM elements from these 104 source tags
// (lists/tables repeat). Every source tag must be labelled exactly.
const EXPECTED = {
  'main.tsx': 2,
  'App.tsx': 14,
  'components/Header.tsx': 13,
  'components/Sidebar.tsx': 13,
  'components/StatsGrid.tsx': 5,
  'components/PatientTable.tsx': 23,
  'components/BookingForm.tsx': 28,
  'components/Footer.tsx': 6,
};

test('complex page: every source tag labelled with exact file:line:col', () => {
  let totalExpected = 0;
  let totalTagged = 0;
  for (const [rel, expected] of Object.entries(EXPECTED)) {
    const file = join(fixtureSrc, rel);
    const code = readFileSync(file, 'utf8');
    const lines = code.split('\n');
    const tags = extractTags(transformCode(viteLens, code, file));
    totalExpected += expected;
    totalTagged += tags.length;
    assert.equal(tags.length, expected,
      `${rel}: expected ${expected} labelled tags, got ${tags.length} (${tags.map((t) => t.tag).join(',')})`);
    for (const t of tags) {
      const atCol = (lines[t.line - 1] ?? '').slice(t.col - 1);
      assert.ok(atCol.startsWith('<' + t.tag),
        `${rel} ${t.tag} label ${t.line}:${t.col} does not point at the tag (found ${JSON.stringify(atCol.slice(0, 30))})`);
      assert.equal(t.file, file.replace(/\\/g, '/'));
    }
  }
  assert.equal(totalTagged, totalExpected);
});

test('complex page: browser DOM audit (skips if puppeteer-core/Chrome unavailable)', async (t) => {
  let puppeteer = null;
  for (const candidate of ['puppeteer-core', join(process.cwd(), 'sandbox-demo/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js')]) {
    try { puppeteer = (await import(candidate)).default; break; } catch { /* try next */ }
  }
  const chromePath = process.env.CHROME_PATH
    || join(process.env.HOME ?? '', '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome');
  if (!puppeteer || !existsSync(chromePath)) {
    t.skip('puppeteer-core or Chrome not available; transform audit above still covers source mapping');
    return;
  }

  // Materialise the fixture as a runnable app in a temp dir.
  const root = makeTempDir('vite-lens-complex-');
  cpSync(fixtureSrc, join(root, 'src'), { recursive: true });
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'complex-fixture', private: true, type: 'module' }));
  writeFileSync(join(root, 'index.html'),
    '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>');

  const { createServer } = await import('vite');
  const react = (await import('@vitejs/plugin-react')).default;
  const fake = makeFakeEditors();
  fake.install(['code']);
  const originalPath = process.env.PATH;
  fake.use();
  const server = await createServer({
    root, configFile: false, logLevel: 'silent',
    plugins: [viteLens({ editor: 'vscode' }), react()],
    server: { port: 0, host: '127.0.0.1' },
    resolve: { alias: {
      react: join(process.cwd(), 'node_modules/react'),
      'react-dom': join(process.cwd(), 'node_modules/react-dom'),
    } },
  });
  await server.listen();
  const { port } = server.httpServer.address();
  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: chromePath, headless: true, args: ['--no-sandbox', '--disable-gpu'],
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 1100 });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle2', timeout: 30_000 });
    await sleep(1500);
    const els = await page.evaluate(() => [...document.querySelectorAll('#root *')].map((e) => ({
      tag: e.tagName.toLowerCase(), src: e.getAttribute('data-lens-source'),
    })));
    const tagged = els.filter((e) => e.src);
    // Exact counts for this fixture: 150 rendered elements, all must be labelled.
    assert.equal(els.length, 150, `expected 150 rendered elements, got ${els.length}`);
    assert.equal(tagged.length, 150,
      `expected all 150 elements labelled, got ${tagged.length}; unlabelled: ${els.filter((e) => !e.src).map((e) => e.tag).join(',')}`);
    const cache = {};
    for (const el of tagged) {
      const m = el.src.match(/^(.*):(\d+):(\d+)$/);
      const [, file, line, col] = m;
      cache[file] ??= readFileSync(file, 'utf8').split('\n');
      const atCol = (cache[file][+line - 1] ?? '').slice(+col - 1);
      assert.ok(atCol.toLowerCase().startsWith('<' + el.tag),
        `${el.tag} label ${el.src} does not point at the tag in source`);
    }
  } finally {
    process.env.PATH = originalPath;
    await browser?.close();
    await server.close();
  }
});

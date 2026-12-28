import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repoRoot } from './helpers.mjs';

const { createServer } = await import('vite');
const server = await createServer({
  root: repoRoot,
  configFile: false,
  logLevel: 'silent',
  server: { middlewareMode: true },
});
let getPlaywrightLocator;
try {
  ({ getPlaywrightLocator } = await server.ssrLoadModule('/src/inspector/exporters.ts'));
} finally {
  await server.close();
}

test('getPlaywrightLocator matches exact leaf tag, not ancestor/class substrings', () => {
  assert.equal(
    getPlaywrightLocator('aside > div', 'Sidebar note', 'click'),
    "page.locator('div').filter({ hasText: 'Sidebar note' })",
  );
  assert.equal(
    getPlaywrightLocator('article > p', 'Body text', 'click'),
    "page.locator('p').filter({ hasText: 'Body text' })",
  );
  assert.equal(
    getPlaywrightLocator('div.button-group > span', 'Label', 'click'),
    "page.locator('span').filter({ hasText: 'Label' })",
  );
  assert.equal(
    getPlaywrightLocator('main > button.primary', 'Save', 'click'),
    "page.getByRole('button', { name: 'Save' })",
  );
  assert.equal(
    getPlaywrightLocator('nav > a.nav-link', 'Home', 'click'),
    "page.getByRole('link', { name: 'Home' })",
  );
  assert.equal(
    getPlaywrightLocator('section > h2.title', 'Overview', 'click'),
    "page.getByRole('heading', { name: 'Overview' })",
  );
});

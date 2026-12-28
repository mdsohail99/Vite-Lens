import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPlugin, transformCode, extractTags } from './helpers.mjs';

const { viteLens } = await loadPlugin();
const ID = '/project/src/App.tsx';

test('plugin is serve-only (no production transform/bootstrap)', () => {
  const plugin = viteLens();
  assert.equal(plugin.apply, 'serve', 'plugin must set apply: "serve" so vite build is untouched');
});

test('adjacent tags are all tagged', () => {
  const code = 'export default function App() {\n  return <main><h1>Hi</h1><p>Text</p></main>;\n}\n';
  const tags = extractTags(transformCode(viteLens, code, ID));
  assert.deepEqual(tags.map((t) => t.tag), ['main', 'h1', 'p']);
});

test('self-closing tags are tagged', () => {
  const code = [
    'export default function App() {',
    '  return (',
    '    <main>',
    '      <br />',
    '      <input type="text" />',
    '      <Widget />',
    '      <img src="/x.png" alt="x"/>',
    '    </main>',
    '  );',
    '}',
  ].join('\n');
  const tags = extractTags(transformCode(viteLens, code, ID));
  assert.deepEqual(tags.map((t) => t.tag), ['main', 'br', 'input', 'Widget', 'img']);
});

test('fragments: children tagged, fragment itself not', () => {
  const code = 'const x = (\n  <>\n    <p>one</p>\n    <span>two</span>\n  </>\n);\n';
  const out = transformCode(viteLens, code, ID);
  const tags = extractTags(out);
  assert.deepEqual(tags.map((t) => t.tag), ['p', 'span']);
  assert.ok(!out.includes('<> data-lens-source'), 'fragment must not receive an attribute');
});

test('exact line:col for formatted JSX', () => {
  const code = [
    'export default function App() {',   // 1
    '  return (',                        // 2
    '    <main>',                        // 3
    '      <h1>Hi</h1>',                 // 4
    '      <button>Go</button>',         // 5
    '    </main>',                       // 6
    '  );',                              // 7
    '}',                                 // 8
  ].join('\n');
  const tags = extractTags(transformCode(viteLens, code, ID));
  assert.deepEqual(
    tags.map((t) => `${t.tag}:${t.line}:${t.col}`),
    ['main:3:5', 'h1:4:7', 'button:5:7'],
  );
  for (const t of tags) assert.equal(t.file, ID);
});

test('tags inside comments are not tagged', () => {
  const code = [
    'export default function App() {',
    '  // <div>not real</div>',
    '  return <main>Hi</main>;',
    '}',
  ].join('\n');
  const tags = extractTags(transformCode(viteLens, code, ID));
  assert.deepEqual(tags.map((t) => t.tag), ['main']);
});

test('generics / comparisons are not tagged as JSX', () => {
  const code = [
    'function id<T>(v: T): T { return v; }',
    'const ok = a < b && c > d;',
    'export default function App() { return <main>Hi</main>; }',
  ].join('\n');
  const tags = extractTags(transformCode(viteLens, code, ID));
  assert.deepEqual(tags.map((t) => t.tag), ['main']);
});

test('vue and svelte files are tagged', () => {
  const vue = '<template>\n  <main>\n    <h1>Hi</h1>\n    <button>Go</button>\n  </main>\n</template>\n';
  const vueTags = extractTags(transformCode(viteLens, vue, '/project/src/App.vue'));
  assert.deepEqual(vueTags.map((t) => `${t.tag}:${t.line}`), ['main:2', 'h1:3', 'button:4']);

  const svelte = '<main>\n  <h1>Hi</h1>\n  <button>Go</button>\n</main>\n';
  const svelteTags = extractTags(transformCode(viteLens, svelte, '/project/src/App.svelte'));
  assert.deepEqual(svelteTags.map((t) => `${t.tag}:${t.line}`), ['main:1', 'h1:2', 'button:3']);
});

test('node_modules and non-component files are skipped', () => {
  const code = 'export const x = <main>Hi</main>;\n';
  assert.equal(extractTags(transformCode(viteLens, code, '/project/node_modules/pkg/App.tsx')).length, 0);
  assert.equal(extractTags(transformCode(viteLens, code, '/project/src/util.ts')).length, 0);
});

test('URLs and globs in quoted attributes do not swallow tags', () => {
  const code = [
    'export default function App() {',
    '  return (',
    '    <main>',
    '      <a href="https://example.com"><span>Link</span></a>',
    '      <input type="file" accept="image/*" />',
    '      <div>After glob</div>',
    '      <p>Today\'s patients</p> // <b>commented</b>',
    '      /* <section>block commented</section> */',
    '      <footer>End</footer>',
    '    </main>',
    '  );',
    '}',
  ].join('\n');
  const tags = extractTags(transformCode(viteLens, code, ID));
  assert.deepEqual(
    tags.map((t) => t.tag),
    ['main', 'a', 'span', 'input', 'div', 'p', 'footer'],
  );
});

test('astro bootstrap only injected into documents with </body> and marked is:inline', () => {
  const component = '---\nconst title = "Hi";\n---\n<div class="card"><h1>{title}</h1></div>\n';
  const compOut = transformCode(viteLens, component, '/project/src/components/Card.astro');
  assert.ok(!compOut.includes('data-vite-lens-bootstrap'), 'child Astro component must not get bootstrap script');
  assert.deepEqual(extractTags(compOut).map((t) => t.tag), ['div', 'h1']);

  const layout = '---\n---\n<html><body><main>Hi</main></body></html>\n';
  const layoutOut = transformCode(viteLens, layout, '/project/src/layouts/Layout.astro');
  assert.match(layoutOut, /<script is:inline data-vite-lens-bootstrap>/);
});

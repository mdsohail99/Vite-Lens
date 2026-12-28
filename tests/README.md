# Vite-Lens tests

Portable tests using only the Node.js built-in test runner — no extra
test-framework dependency, no hard-coded local paths.

## Run

```sh
npm run build
node --test tests/*.test.mjs
```

Suggested `package.json` wiring (coordinator):

```json
"test": "npm run build && node --test tests/*.test.mjs"
```

## Coverage

- `transform.test.mjs` — tagging: adjacent tags, self-closing tags,
  fragments, exact line:col, comments, generics, Vue/Svelte, serve-only plugin.
- `production.test.mjs` — `vite build` output has zero vite-lens traces
  (no labels, no bootstrap, no local paths, no forced sourcemaps).
- `cli.test.mjs` — enable/status/inject/clean cycle on a temp project.
- `editors.test.mjs` — exact editor command for every supported editor
  (fake editor executables on PATH), including Antigravity and the
  Windsurf ↔ Devin Desktop fallback in both directions.
- `endpoint-safety.test.mjs` — open-in-editor/select-directory reject
  paths outside the project and non-localhost Origin/Host.
- `complex-audit.test.mjs` — clinic-dashboard fixture: every one of the
  104 source tags labelled with exact file:line:col, plus a browser DOM
  audit (150/150 elements) that skips gracefully when puppeteer-core or
  Chrome is unavailable. Set `CHROME_PATH` to point at a Chrome binary.

CI (`.github/workflows/ci.yml`) runs build + typecheck + this suite on
Node 20/22 × Vite 5/6/7/8.

# Changelog

All notable changes to Vite-Lens are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versioning follows [Semantic Versioning](https://semver.org/).

## [0.3.0] — 2026-12-28

Full-fix release: every problem found in the 2026-12-28 audit of 0.2.0,
verified against a complex multi-component page (150/150 elements mapped to
the exact source file, line and column), real framework apps, and real
editor installs.

### Fixed

- **Production leak**: the plugin now uses `apply: 'serve'`, so the
  inspector script, `data-lens-source` labels, local file paths and forced
  sourcemaps no longer end up in `vite build` output. "Zero production
  overhead" is now true.
- **Missing element labels**: adjacent tags (`<main><h1>`) and self-closing
  tags (`<br />`, `<App />`) are now labelled.
- **Wrong line numbers**: source lines are correct regardless of plugin
  order in `vite.config` (previously the README order reported line 3 as
  line 22); README and CLI now agree on ordering.
- **Local endpoint safety**: `/__vite_lens__/open-in-editor` and
  `select-directory` validate host/origin and only open files inside the
  project.
- **React component name**: hover no longer shows `<Root />` in React apps.
- **Recorder**: typing into inputs is recorded as a fill/input step, not
  just a click, so exported tests replay the entered text.
- **Cypress export**: no longer emits invalid selectors such as
  `cy.get('main > button["Click me"]')`.
- **Windsurf renamed**: Windsurf is now Devin Desktop; the launcher falls
  back to the `devin-desktop` binary and the docs use the new name.
- **Windows editor launching**: newer Node refuses to spawn `.cmd` editor
  shims directly (CVE-2024-27980 hardening); the launcher now verifies the
  editor exists on PATH and launches it through `cmd.exe` with quoted
  arguments, so Alt+Click works on Windows again.
- **Comment detection**: URLs (`https://…`) and globs inside strings no
  longer hide real tags after them.
- **Path containment hardening**: symlink-aware project-root checks;
  absolute paths outside the project are rejected outright, and the
  inspector no longer falls back to a protocol link when the endpoint
  explicitly rejects a request.
- **CJS build on Vite 8**: `dist/plugin.cjs` works again (Rolldown emptied
  `import.meta.url` in CJS output; the build now shims it per format).

### Changed

- **Runtime size**: `dist/runtime.js` 1.70 MB → ~375 kB and
  `dist/runtime.cjs` 1.70 MB → ~274 kB. React stays bundled (so the runtime
  works in any app), but the production React build is now forced and the
  output is minified — previously the React *development* build shipped
  unminified.
- **Dependencies updated**: Vite 6.4 → 8.4, @vitejs/plugin-react 4.7 → 6.4,
  TypeScript 5.9 → 7.1, @types/node 22 → 26, React 19.2 → 19.3. The peer
  range stays `vite >=5`; Vite 5, 6, 7 and 8 are all verified.
- **Node engines (breaking)**: `engines.node >=20.19.0` declared,
  matching current Vite. Node 18 is no longer supported.
- **Extension permissions narrowed**: host access is localhost-only by
  default (`localhost`, `127.0.0.1`, `[::1]`, `*.localhost`, `*.local`).
  All-websites mode is now an optional permission requested from the popup
  when enabled and removed when disabled, instead of permanent
  `<all_urls>` access. Extension version synced with the package (0.3.0,
  was stuck at 0.1.0).
- **Docs honesty**: compatibility matrix lists only verified framework
  versions as verified, bundler range corrected to Vite 5–8, extension
  permission description corrected.

### Added

- **Astro support**: the inspector bootstrap is injected into Astro pages
  and element labels carry true `.astro` source lines (broken in 0.2.0).
- **CI matrix**: GitHub Actions runs build, typecheck and the full test
  suite on Ubuntu with Node 20/22/24 × Vite 5/6/7/8, plus a Windows job.

- Portable automated test suite and CI (replacing the single
  Windows-only `test:ide` script): transform/tagging tests, complex-page
  source-mapping audit, framework fixtures (React/Vue/Svelte/Solid),
  production-leak test, CLI enable/inject/clean on a temp project, and
  editor-launch tests using fake editor commands.
- `npm run lint` (typecheck) script.
- This changelog.

## [0.2.0] — 2026-08-31

- Last release before the full-fix audit. Known issues fixed in 0.3.0 are
  listed above.

<div align="center">
  <img src="assets/logo.png" alt="ViteLens Logo" width="88" height="88" />
  <h1>ViteLens</h1>
  <p><strong>Modern In-Browser Component Inspector, UI Flow Recorder &amp; Editor Navigator for Vite Projects</strong></p>

  <p>
    <a href="https://www.npmjs.com/package/vite-lens"><img src="https://img.shields.io/npm/v/vite-lens.svg?style=flat-square&color=38bdf8" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/vite-lens"><img src="https://img.shields.io/npm/dm/vite-lens.svg?style=flat-square&color=818cf8" alt="npm downloads" /></a>
    <img src="https://img.shields.io/github/last-commit/mdsohail99/vite-lens?style=flat-square&color=blueviolet" alt="Last commit" />
    <img src="https://img.shields.io/github/stars/mdsohail99/vite-lens?style=flat-square&color=yellow" alt="Stars" />
    <img src="https://img.shields.io/github/issues/mdsohail99/vite-lens?style=flat-square&color=red" alt="Issues" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-38bdf8.svg?style=flat-square" alt="license" /></a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Vite-6.x-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" />
    <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/React-18%20%2F%2019-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18/19" />
    <img src="https://img.shields.io/badge/Vue-2%20%2F%203-4FC08D?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue" />
    <img src="https://img.shields.io/badge/Svelte-3%2F4%2F5-FF3E00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte" />
    <img src="https://img.shields.io/badge/SolidJS-1.8-2C4F7C?style=flat-square&logo=solid&logoColor=white" alt="SolidJS" />
    <img src="https://img.shields.io/badge/Playwright-E2E-45ba4b?style=flat-square&logo=playwright&logoColor=white" alt="Playwright" />
    <img src="https://img.shields.io/badge/Cypress-Testing-17202C?style=flat-square&logo=cypress&logoColor=white" alt="Cypress" />
  </p>
</div>

---

## Overview

**ViteLens** connects your browser DOM directly to your local code editor. It eliminates frontend context-switching by allowing you to inspect rendered UI elements in real time, jump directly into source files with 1 click, record user journeys into test scripts, and capture rich context for AI coding assistants.

### Key Capabilities

1. **1-Click Editor Jumps (`Alt + Click`)**: Click any element on your page to open its exact source file and line in **Antigravity IDE**, **Cursor**, **VS Code**, **Windsurf / Devin Desktop**, **WebStorm**, **IntelliJ IDEA**, **Zed**, or **Sublime Text**.
2. **Inspect Boxes Toggle (`Alt + X`)**: Toggle hover selection boxes on or off instantly. Pause highlighting whenever you want a clean browsing experience while keeping the recorder and drawer available.
3. **UI Flow Recording**: Record user interactions (clicks, keyboard navigation, inputs) and export ready-to-run **Playwright** TypeScript tests, **Cypress** test specs, structured **JSON**, or **AI Prompt Markdown**.
4. **Multi-Element Selection (`Ctrl + Click` / `Cmd + Click`)**: Select multiple components across the page to copy their full disk paths or export batch metadata for AI refactoring prompts.
5. **3-Way Theme Switcher**: Choose Auto (System / Webpage adaptive), Light, or Dark mode directly from the DevTools drawer.
6. **Zero-Config Workspace Root**: Automatically embeds and detects your local project directory at compile time, with manual override support and live connection indicators (`● Connected`).

---

## Features

- **Visual Component Inspection**: Real-time bounding overlays, element breadcrumbs, and component source resolution.
- **Inspect Boxes Toggle**: Quickly pause/resume hover outlines with `Alt + X` for clean browsing.
- **Editor Navigation**: Jump directly to source code in your configured editor with 1-indexed line and column precision.
- **UI Journey Flow Recorder**: Record user interactions (clicks, inputs, navigations) and export runnable test suites.
- **AI Prompt Context Extractor**: Select multiple elements (`Ctrl + Click`) to generate Markdown tables tailored for AI coding assistants.
- **2D Spatial Navigation**: Navigate between adjacent UI layout boxes using `Shift + Arrow Keys` or step through reading order with `Shift + Tab`.
- **Non-Blocking Overlay**: Floating inspector badge with non-interfering cursor pass-through.
- **Zero Production Overhead**: Physically omitted during `vite build` with localhost-only execution boundaries.

---

## Architecture

```mermaid
flowchart TD
    subgraph Browser["In-Browser Runtime (Localhost)"]
        User["User Interaction"] --> Hover["Hover / Alt+Click"]
        User --> Record["Record Flow"]
        Hover --> Inspector["Inspector Overlay & Breadcrumbs"]
        Inspector --> Resolver["Source Path & Component Resolver"]
        Record --> StepRecorder["Step Action Engine"]
    end

    subgraph Channel["Communication Fast Path"]
        Resolver -->|Vite Plugin Mode| HMR["Vite WebSocket (0ms HMR)"]
        Resolver -->|Extension Mode| Protocol["Custom Editor Protocol URI"]
        StepRecorder --> Exporter["Playwright / Cypress / AI Exporter"]
    end

    subgraph Host["Developer Environment"]
        HMR --> NodeLauncher["Node.js Process Launcher"]
        Protocol --> NativeOS["OS Protocol Handler"]
        NodeLauncher --> Editor["Target Editor (Antigravity, Cursor, VS Code, WebStorm)"]
        NativeOS --> Editor
    end

    style Browser fill:#0f172a,stroke:#38bdf8,color:#f8fafc
    style Channel fill:#0f172a,stroke:#818cf8,color:#f8fafc
    style Host fill:#0f172a,stroke:#22c55e,color:#f8fafc
```

---

## Interface Preview

| Visual Component Inspector | Flow Recorder & Controls |
|---|---|
| ![Visual Component Inspector](assets/inspector-preview.png) | ![Flow Recorder Drawer](assets/recorder-preview.png) |
| *Real-time component breadcrumb & inspector tooltip* | *Interactive DevTools drawer with user flow recording & exporters* |

---

## Compatibility Matrix

| Category | Supported Technologies |
|---|---|
| **Frameworks** | React 18 & 19, SolidJS, Vue 3, Svelte 5 (verified); Preact, Vue 2, Svelte 3/4 (expected, unverified); Astro — see note below |
| **Bundlers** | Vite 5.x, 6.x, 7.x, 8.x (peer range `vite >=5`) |
| **Editors** | Antigravity IDE, Cursor, Visual Studio Code, VS Code Insiders, Windsurf / Devin Desktop, VSCodium, WebStorm, IntelliJ IDEA, Zed, Sublime Text |
| **Browsers** | Chrome, Edge, Brave, Arc, Opera, Firefox, Safari |
| **Platforms** | Windows 10/11, macOS, Linux |

> **Astro note:** Fixed in 0.3.0 — add `viteLens()` under `vite.plugins` in `astro.config.mjs`; the inspector loads in dev and source lines point at the raw `.astro` file. (In 0.2.0 the inspector did not load in Astro and source lines were wrong.)

---

## Quick Start (Interactive TUI)

The fastest way to install, configure, and manage ViteLens in any project is through the zero-dependency interactive Terminal User Interface:

```bash
npx vite-lens
```

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        ViteLens Management Console                     │
│               Component Inspector & UI Flow Recorder v0.2.0            │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  ? Select an action:                                                   │
│                                                                        │
│  ❯ [1] ⚡ 1-Click Auto-Detect & Setup   (Recommended)                  │
│    [2] 🔌 Enable Vite Plugin           Configure vite.config.ts        │
│    [3] 🧩 Inject Client Runtime         Insert import into entry file   │
│    [4] 📦 Install Package (npm)        Run npm install -D vite-lens    │
│    [5] 🌐 Browser Extension Guide      Load unpacked extension         │
│    [6] 🚀 Run In-Memory Dev Server     Start vite with live overlay    │
│    [7] 🛠️  Set Default Editor           Set Cursor, VS Code, etc.       │
│    [8] 📊 Integration Status Report    Inspect active configuration    │
│    [9] 🧹 Clean Uninstall & Rollback    Remove all imports & hooks      │
│    [0] 🚪 Exit                                                         │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Integration Options

ViteLens supports three integration options to match your project architecture:

### Option 1: Interactive TUI and 1-Command CLI

Automate configuration with zero manual file editing, or install as a standard dev dependency.

#### 1-Command CLI Automation

Automatically scan and patch your `vite.config.ts` (including nested monorepo packages):

```bash
# Launch interactive TUI console
npx vite-lens

# Or enable directly via CLI flag
npx vite-lens enable

# Check active integration health
npx vite-lens status
```

#### Manual Plugin Installation

If you prefer explicit configuration in your project:

1. Install the package:
   ```bash
   npm install -D vite-lens
   # or
   pnpm add -D vite-lens
   # or
   yarn add -D vite-lens
   ```

2. Add `viteLens()` to your `vite.config.ts`:
   ```ts
   import { defineConfig } from 'vite';
   import react from '@vitejs/plugin-react';
   import { viteLens } from 'vite-lens';

   export default defineConfig({
     plugins: [
       // List viteLens() first (the CLI does this too). Line numbers stay
       // exact either way, but first is the recommended order.
       viteLens({
         editor: 'auto', // 'antigravity' | 'cursor' | 'vscode' | 'windsurf' | 'devin-desktop' | 'webstorm' | 'auto'
       }),
       react(),
     ],
   });
   ```

---

### Option 2: Direct Client Runtime Import

For applications built on Next.js, Electron, Remix, Astro, custom Node/Express dev servers, or pre-bundled single-page applications where the standard Vite plugin pipeline is not used, ViteLens provides a client runtime package.

#### Automated Entry Injection

Run the CLI command to automatically detect and inject the runtime import into your application entry file (`main.tsx`, `index.tsx`, `App.tsx`, or `app/layout.tsx`):

```bash
npx vite-lens inject
# Or specify a custom entry file path:
npx vite-lens inject src/main.tsx
```

#### Manual Runtime Import

Add the runtime import at the top of your application's entry point:

```tsx
// src/main.tsx (or app/layout.tsx, src/index.tsx, src/App.tsx)
import 'vite-lens/runtime';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
```

> [!NOTE]
> The client runtime auto-mounts the ViteLens floating inspector and DevTools drawer directly into the DOM on localhost, providing full editor navigation and UI flow recording capabilities across any framework or bundler.

---

### Option 3: Standalone Browser Extension

Inspect and record flows on any local web application with zero npm dependencies and zero codebase changes.

1. Clone or download the repository:
   ```bash
   git clone https://github.com/mdsohail99/vite-lens.git
   ```
2. Open the extension manager in your Chromium-based browser:
   - **Google Chrome**: Navigate to `chrome://extensions`
   - **Microsoft Edge**: Navigate to `edge://extensions`
   - **Brave / Arc / Opera**: Open browser extension management
3. Enable **Developer mode** using the toggle in the upper-right corner.
4. Click **Load unpacked** and select the `extension` directory inside the repository.
5. Open your local application at `http://localhost:*` — ViteLens activates automatically.

The extension only has access to localhost-style addresses by default (`localhost`, `127.0.0.1`, `[::1]`, `*.localhost`, `*.local`). Turning on **All Websites** in the popup asks Chrome for optional access to all sites at that moment; turning it off removes that access again. The inspector bundle is listed as a web-accessible resource so the page can load it when the extension is active.

---

## Supported Editors & Configuration

ViteLens supports automatic detection and direct execution across all major development environments:

| Editor | Option Identifier | Protocol / CLI Strategy | Spaces & Windows Paths |
|---|---|---|:---:|
| **Antigravity IDE** | `'antigravity'` | `antigravity-ide://` & CLI binary | Full Support |
| **Cursor** | `'cursor'` | `cursor://file/...` | Full Support |
| **Visual Studio Code** | `'vscode'` | `vscode://file/...` | Full Support |
| **VS Code Insiders** | `'vscode-insiders'` | `vscode-insiders://file/...` | Full Support |
| **Windsurf / Devin Desktop** | `'windsurf'` | `windsurf://file/...` | Full Support |
| **VSCodium** | `'vscodium'` | `vscodium://file/...` | Full Support |
| **WebStorm** | `'webstorm'` | `webstorm://open?file=...` | Full Support |
| **IntelliJ IDEA** | `'intellij'` | `idea://open?file=...` | Full Support |
| **Zed** | `'zed'` | `zed://file/...` | Full Support |
| **Sublime Text** | `'sublime'` | `subl://open?url=...` | Full Support |

---

## Keyboard Shortcuts Reference

| Shortcut | Action | Description |
|---|---|---|
| **`Alt + Click`** | **Open in Editor** | Jump directly to the component's authoring source file and line in your IDE |
| **`Alt + X`** | **Toggle Inspect Boxes** | Pause or resume hover selection boxes for clean, uninterrupted browsing |
| **`Ctrl + Click`** / **`Cmd + Click`** | **Multi-Select** | Select multiple elements for batch export, path copying, or AI prompt context |
| **`Shift + ↑ / ↓ / ← / →`** | **2D Spatial Nav** | Move focus visually between adjacent layout elements and component cards |
| **`Shift + Tab`** | **Reading Order** | Step forward through the natural visual DOM reading flow |
| **`Escape`** | **Clear Selection** | Clear active highlights, tooltips, and multi-element selections |
| **Click Floating Badge** | **Toggle Drawer** | Open the ViteLens DevTools drawer for recording, settings, and exports |

---

## UI Flow Recording & Test Generation

Click the floating controller button or press `Alt + V` to open the ViteLens Drawer:

1. **Start Recording**: Click **Record User Flow** to begin tracking clicks, text inputs, and navigation actions in real time.
2. **Export to Playwright**: Generates a resilient Playwright test script:
   ```ts
   import { test, expect } from '@playwright/test';

   test('user navigation journey', async ({ page }) => {
     await page.goto('http://localhost:5173/');
     await page.locator('#login-button').click();
     await page.locator('input#email').fill('user@example.com');
     await page.locator('button#submit-button').click();
   });
   ```
3. **Export to Cypress**: Generates standard Cypress E2E test suites with semantic selectors.
4. **Export to JSON**: Generates complete metadata arrays containing DOM selectors, bounding boxes, text content, and component disk paths.
5. **Export to AI Context**: Generates structured Markdown tables designed for prompt injection into AI coding assistants (Claude, Gemini, ChatGPT, Codex).

---

## Configuration Reference

```ts
import { defineConfig } from 'vite';
import { viteLens } from 'vite-lens';

export default defineConfig({
  plugins: [
    viteLens({
      // Preferred editor ('antigravity' | 'cursor' | 'vscode' | 'windsurf' | 'devin-desktop' | 'webstorm' | 'auto')
      editor: 'auto',

      // Custom project root directory (useful for monorepos)
      projectRoot: process.cwd(),

      // Custom allowed hostnames for inspector activation
      allowedHosts: ['localhost', '127.0.0.1', '::1'],

      // Disable inspector conditionally (e.g. during automated CI runs)
      disabled: process.env.NODE_ENV === 'test',
    }),
  ],
});
```

---

## Production Safety & Security Boundaries

ViteLens enforces three strict fail-closed security boundaries:

1. **Build Isolation**: Uses Vite's `apply: 'serve'` lifecycle hook. The plugin and its runtime scripts are physically omitted from production bundles (`vite build`).
2. **Hostname Validation**: The client script validates `window.location.hostname` and remains inactive on non-localhost origins.
3. **Extension Permission Bounds**: The browser extension holds host permissions only for localhost-style addresses (`localhost`, `127.0.0.1`, `[::1]`, `*.localhost`, `*.local`). Access to all websites is an *optional* permission, requested only when you enable All Websites in the popup and removed when you disable it.

---

## Clean Uninstallation

ViteLens is engineered to leave zero residual modifications when uninstalled.

### Step 1: Clean Config and Runtime Injections

Run the CLI disable command to automatically remove the `viteLens()` plugin hook from your `vite.config.ts` and clean any injected `import 'vite-lens/runtime'` statements from your application entry files:

```bash
npx vite-lens disable
```

### Step 2: Remove Package Dependency

Uninstall ViteLens from your package dependencies:

```bash
npm uninstall vite-lens
# or
pnpm remove vite-lens
# or
yarn remove vite-lens
```

### Step 3: Remove Browser Extension (If Applicable)

1. Open `chrome://extensions` or `edge://extensions`.
2. Locate **ViteLens** in your installed extensions list.
3. Click **Remove** to delete the unpacked extension.

---

## Roadmap

- [x] **Visual Component Inspector & Breadcrumb Hierarchy**
- [x] **Multi-IDE Launcher (Antigravity, Cursor, VS Code, Windsurf / Devin Desktop, WebStorm)**
- [x] **0ms Vite HMR WebSocket Fast Path**
- [x] **UI Journey Flow Recorder (Playwright & Cypress Exporters)**
- [x] **Multi-Select AI Prompt Context Generator**
- [x] **2D Spatial Keyboard Navigation Engine**
- [x] **Interactive TUI & 1-Command CLI (`npx vite-lens`)**
- [x] **Direct Client Runtime Import (`import 'vite-lens/runtime'`)**
- [ ] **Component Render Performance Profiler**
- [ ] **Visual Regression Snapshot Exporter**

---

## Contributing

Contributions are welcome! Please feel free to open an issue or submit a pull request on GitHub:

```bash
# 1. Clone the repository
git clone https://github.com/mdsohail99/vite-lens.git
cd vite-lens

# 2. Install dependencies
npm install

# 3. Build all targets
npm run build

# 4. Run automated IDE integration test
npm run test:ide
```

---

## License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for details.

© 2026 [mdsohail99](https://github.com/mdsohail99)

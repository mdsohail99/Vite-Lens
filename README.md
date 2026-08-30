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

## Project Overview

**ViteLens** is a developer companion tool designed to eliminate context-switching during frontend development. It bridges the gap between your rendered browser DOM and your local code editor.

When inspecting complex component trees or testing user workflows, developers often spend unnecessary time searching through nested folder structures (`src/components/...`) to locate the file rendering a specific button or container.

With ViteLens:
1. **Hover & Inspect**: Hover over any UI element to view real-time component names, DOM hierarchies, and file locations.
2. **Instant Navigation**: Press `Alt + Click` to jump directly to the exact file and line number inside your editor (**Antigravity IDE**, **Cursor**, **VS Code**, **Windsurf**, or **WebStorm**).
3. **Flow Recording**: Record user journeys across your application and export ready-to-run **Playwright** and **Cypress** test scripts, or generate structured Markdown context tables for AI coding assistants.
4. **Zero Production Risk**: Built with fail-closed development guards (`apply: 'serve'`), ensuring ViteLens is physically stripped from production builds.

---

## Features

- **Visual Component Inspection**: Real-time bounding overlays, element breadcrumbs, and component source resolution.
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
| **Frameworks** | React 18 & 19, Preact, SolidJS, Vue 2 & 3, Svelte (3/4/5), Astro |
| **Bundlers** | Vite 5.x, Vite 6.x |
| **Editors** | Antigravity IDE, Cursor, Visual Studio Code, VS Code Insiders, Windsurf, VSCodium, WebStorm, IntelliJ IDEA, Zed, Sublime Text |
| **Browsers** | Chrome, Edge, Brave, Arc, Opera, Firefox, Safari |
| **Platforms** | Windows 10/11, macOS, Linux |

---

## Quick Start

Choose the integration method that fits your workflow:

### Option 1: Vite Plugin (Recommended)

#### 1. Install ViteLens:
```bash
npm install -D vite-lens
# or
pnpm add -D vite-lens
# or
yarn add -D vite-lens
```

#### 2. Add to `vite.config.ts`:
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteLens } from 'vite-lens';

export default defineConfig({
  plugins: [
    react(),
    viteLens({
      editor: 'auto', // 'antigravity' | 'cursor' | 'vscode' | 'windsurf' | 'webstorm' | 'auto'
    }),
  ],
});
```

---

### Option 2: Zero-Config CLI (`npx vite-lens`)

Manage ViteLens directly from your command line without manually editing configuration files:

```bash
# 1. Enable vite-lens inside your vite.config.ts
npx vite-lens enable

# 2. Check active integration status
npx vite-lens status

# 3. Remove vite-lens when done
npx vite-lens disable

# 4. Run dev server with in-memory injection (0 files modified on disk)
npx vite-lens dev
```

---

### Option 3: Browser Extension (Zero Code Changes)

Inspect any localhost application without adding npm dependencies:

1. Clone or download this repository:
   ```bash
   git clone https://github.com/mdsohail99/vite-lens.git
   ```
2. Open your browser extension manager:
   - **Chrome**: `chrome://extensions`
   - **Edge**: `edge://extensions`
3. Toggle on **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `extension` folder.
5. Navigate to your local web app (`http://localhost:*`) — ViteLens is active.

---

## Supported Editors & Configuration

ViteLens supports automatic detection and direct execution across all major development environments:

| Editor | Option Identifier | Protocol / CLI Strategy | Spaces & Windows Paths |
|---|---|---|:---:|
| **Antigravity IDE** | `'antigravity'` | `antigravity-ide://` & CLI binary | Full Support |
| **Cursor** | `'cursor'` | `cursor://file/...` | Full Support |
| **Visual Studio Code** | `'vscode'` | `vscode://file/...` | Full Support |
| **VS Code Insiders** | `'vscode-insiders'` | `vscode-insiders://file/...` | Full Support |
| **Windsurf** | `'windsurf'` | `windsurf://file/...` | Full Support |
| **VSCodium** | `'vscodium'` | `vscodium://file/...` | Full Support |
| **WebStorm** | `'webstorm'` | `webstorm://open?file=...` | Full Support |
| **IntelliJ IDEA** | `'intellij'` | `idea://open?file=...` | Full Support |
| **Zed** | `'zed'` | `zed://file/...` | Full Support |
| **Sublime Text** | `'sublime'` | `subl://open?url=...` | Full Support |

---

## Keyboard Shortcuts Reference

| Shortcut | Action | Description |
|---|---|---|
| **`Alt + Click`** | **Open in Editor** | Opens the authoring source file at the selected element and line |
| **`Ctrl + Click`** / **`Cmd + Click`** | **Multi-Select** | Selects multiple elements for batch export and AI context tables |
| **`Shift + ↑ / ↓ / ← / →`** | **2D Spatial Nav** | Navigates visually between layout elements across columns and rows |
| **`Shift + Tab`** | **Reading Order** | Steps forward through the natural visual reading flow |
| **`Escape`** | **Clear** | Clears active highlights and multi-element selections |
| **Click Floating Button** | **Open Drawer** | Opens the ViteLens drawer for flow recording and settings |

---

## UI Flow Recording & Test Generation

Click the floating controller button to open the ViteLens Drawer:

1. **Start Recording**: Click **Record User Flow** to capture clicks, text entries, and page navigations.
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
3. **Export to Cypress**: Generates standard Cypress test suites.
4. **Export to AI Context**: Generates structured Markdown tables containing DOM hierarchies, CSS classes, and bounding coordinates.

---

## Configuration Reference

```ts
import { defineConfig } from 'vite';
import { viteLens } from 'vite-lens';

export default defineConfig({
  plugins: [
    viteLens({
      // Preferred editor ('antigravity' | 'cursor' | 'vscode' | 'windsurf' | 'webstorm' | 'auto')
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
3. **Extension Permission Bounds**: The browser extension requests permissions strictly for `http://localhost/*` and `http://127.0.0.1/*`.

---

## Roadmap

- [x] **Visual Component Inspector & Breadcrumb Hierarchy**
- [x] **Multi-IDE Launcher (Antigravity, Cursor, VS Code, Windsurf, WebStorm)**
- [x] **0ms Vite HMR WebSocket Fast Path**
- [x] **UI Journey Flow Recorder (Playwright & Cypress Exporters)**
- [x] **Multi-Select AI Prompt Context Generator**
- [x] **2D Spatial Keyboard Navigation Engine**
- [x] **Zero-Config CLI (`npx vite-lens`)**
- [ ] **Next.js & Turbopack Support Module**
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

#!/usr/bin/env node

/**
 * ViteLens CLI & Interactive Terminal User Interface (TUI)
 *
 * Dev inspector, UI flow recorder & click-to-editor navigator.
 * Zero external dependencies: Uses native Node.js readline, raw mode & ANSI escape codes.
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { spawn, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

// ── Types ──

export type SupportedIDE =
  | 'auto'
  | 'antigravity'
  | 'cursor'
  | 'vscode'
  | 'windsurf'
  | 'devin'
  | 'devin-desktop'
  | 'webstorm'
  | 'intellij'
  | 'zed'
  | 'sublime'
  | 'vscode-insiders'
  | 'vscodium'
  | 'phpstorm'
  | 'pycharm'
  | 'rider'
  | 'goland'
  | 'rubymine';

export interface EditorInfo {
  id: SupportedIDE;
  name: string;
  command: string;
  icon: string;
  category: 'primary' | 'jetbrains' | 'other';
}

export interface ConfigStatus {
  path: string;
  relativePath: string;
  hasImport: boolean;
  hasPlugin: boolean;
  configuredEditor?: SupportedIDE;
  status: 'ENABLED' | 'PARTIAL' | 'DISABLED';
}

export interface EntryStatus {
  path: string;
  relativePath: string;
  isInjected: boolean;
}

export interface ProjectStatusData {
  root: string;
  configs: ConfigStatus[];
  entries: EntryStatus[];
  activeEditor: SupportedIDE;
  overallStatus: 'ENABLED' | 'PARTIAL' | 'DISABLED';
}

export interface MenuItem {
  key?: string;
  label: string;
  description: string;
  action: () => Promise<void> | void;
}

// ── Constants & Editor Registry ──

const VERSION = '0.2.0';

const CONFIG_CANDIDATES = [
  'vite.config.ts',
  'vite.config.js',
  'vite.config.mjs',
  'vite.config.mts',
  'vite.config.cjs',
  'vite.config.cts',
];

const ENTRY_CANDIDATES = [
  'src/main-react.tsx',
  'src/main.tsx',
  'src/main.jsx',
  'src/main.ts',
  'src/main.js',
  'src/index.tsx',
  'src/index.jsx',
  'src/index.ts',
  'src/index.js',
  'src/App.tsx',
  'src/App.jsx',
  'src/App.vue',
  'src/App.svelte',
  'src/entry-client.tsx',
  'src/entry-client.ts',
  'src/entry-client.jsx',
  'src/entry-client.js',
  'app/layout.tsx',
  'app/layout.jsx',
  'app/page.tsx',
  'app/page.jsx',
  'pages/_app.tsx',
  'pages/_app.jsx',
];

export const EDITORS: EditorInfo[] = [
  { id: 'antigravity', name: 'Antigravity IDE', command: 'antigravity-ide', icon: '🪐', category: 'primary' },
  { id: 'cursor', name: 'Cursor', command: 'cursor', icon: '⚡', category: 'primary' },
  { id: 'vscode', name: 'Visual Studio Code', command: 'code', icon: '📘', category: 'primary' },
  { id: 'windsurf', name: 'Windsurf / Devin Desktop', command: 'windsurf', icon: '🌊', category: 'primary' },
  { id: 'devin-desktop', name: 'Devin Desktop (formerly Windsurf)', command: 'devin-desktop', icon: '🌊', category: 'primary' },
  { id: 'webstorm', name: 'WebStorm', command: 'webstorm', icon: '🌐', category: 'primary' },
  { id: 'intellij', name: 'IntelliJ IDEA', command: 'idea', icon: '☕', category: 'primary' },
  { id: 'zed', name: 'Zed', command: 'zed', icon: '⚡', category: 'primary' },
  { id: 'sublime', name: 'Sublime Text', command: 'subl', icon: '📝', category: 'primary' },
  { id: 'auto', name: 'Auto-detect (Default)', command: 'auto', icon: '✨', category: 'primary' },
  { id: 'vscode-insiders', name: 'VS Code Insiders', command: 'code-insiders', icon: '🔷', category: 'other' },
  { id: 'vscodium', name: 'VSCodium', command: 'codium', icon: '💠', category: 'other' },
  { id: 'phpstorm', name: 'PhpStorm', command: 'phpstorm', icon: '🐘', category: 'jetbrains' },
  { id: 'pycharm', name: 'PyCharm', command: 'pycharm', icon: '🐍', category: 'jetbrains' },
  { id: 'rider', name: 'Rider', command: 'rider', icon: '🎯', category: 'jetbrains' },
  { id: 'goland', name: 'GoLand', command: 'goland', icon: '🐹', category: 'jetbrains' },
  { id: 'rubymine', name: 'RubyMine', command: 'rubymine', icon: '💎', category: 'jetbrains' },
];

// ── ANSI Escape Codes ──

const c = {
  reset: '\x1B[0m',
  bold: '\x1B[1m',
  dim: '\x1B[2m',
  italic: '\x1B[3m',
  underline: '\x1B[4m',
  inverse: '\x1B[7m',

  black: '\x1B[30m',
  red: '\x1B[31m',
  green: '\x1B[32m',
  yellow: '\x1B[33m',
  blue: '\x1B[34m',
  magenta: '\x1B[35m',
  cyan: '\x1B[36m',
  white: '\x1B[37m',
  gray: '\x1B[90m',

  brightRed: '\x1B[91m',
  brightGreen: '\x1B[92m',
  brightYellow: '\x1B[93m',
  brightBlue: '\x1B[94m',
  brightMagenta: '\x1B[95m',
  brightCyan: '\x1B[96m',
  brightWhite: '\x1B[97m',

  bgCyan: '\x1B[46m',
  bgBlue: '\x1B[44m',
  bgGray: '\x1B[100m',
};

// ── Terminal Management & Cleanup ──

let rawModeActive = false;
let keypressHandler: ((str: string, key: readline.Key) => void) | null = null;

export function restoreTerminal(): void {
  if (keypressHandler) {
    process.stdin.removeListener('keypress', keypressHandler);
    keypressHandler = null;
  }
  if (rawModeActive && process.stdin.isTTY) {
    try {
      process.stdin.setRawMode(false);
    } catch {}
    rawModeActive = false;
  }
  process.stdout.write('\x1B[?25h'); // Restore cursor
}

export function setupTerminalRawMode(onKey?: (str: string, key: readline.Key) => void): () => void {
  restoreTerminal();
  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) {
    try {
      process.stdin.setRawMode(true);
      rawModeActive = true;
    } catch {}
  }
  process.stdout.write('\x1B[?25l'); // Hide cursor
  process.stdin.resume();

  if (onKey) {
    keypressHandler = onKey;
  }
  if (keypressHandler) {
    process.stdin.on('keypress', keypressHandler);
  }

  return restoreTerminal;
}

process.on('SIGINT', () => {
  restoreTerminal();
  process.stdout.write('\n');
  process.exit(0);
});

process.on('SIGTERM', () => {
  restoreTerminal();
  process.stdout.write('\n');
  process.exit(0);
});

process.on('exit', () => {
  restoreTerminal();
});

// ── File Discovery & Workspace Scanning ──

export function findViteConfigsRecursive(dir = process.cwd(), depth = 0, results: string[] = []): string[] {
  if (depth > 5) return results;
  const ignored = new Set([
    'node_modules',
    '.git',
    'dist',
    'build',
    '.next',
    '.turbo',
    '.vscode',
    '.idea',
    'coverage',
    '.cache',
    'temp',
    '.output',
    'reference',
    'references',
    'vendor',
    'extension',
  ]);

  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (ignored.has(entry.name) || entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isFile() && CONFIG_CANDIDATES.includes(entry.name)) {
        results.push(fullPath);
      } else if (entry.isDirectory()) {
        findViteConfigsRecursive(fullPath, depth + 1, results);
      }
    }
  } catch {}

  return results;
}

export function findViteConfig(targetArg?: string, cwd = process.cwd()): string | null {
  if (targetArg && fs.existsSync(targetArg)) {
    const stat = fs.statSync(targetArg);
    if (stat.isFile()) return path.resolve(targetArg);
    if (stat.isDirectory()) {
      for (const name of CONFIG_CANDIDATES) {
        const p = path.join(targetArg, name);
        if (fs.existsSync(p)) return path.resolve(p);
      }
    }
  }

  // 1. Current working directory
  for (const name of CONFIG_CANDIDATES) {
    const fullPath = path.join(cwd, name);
    if (fs.existsSync(fullPath)) {
      return fullPath;
    }
  }

  // 2. Nested monorepo directories
  const nested = findViteConfigsRecursive(cwd);
  if (nested.length > 0) {
    return nested[0];
  }

  return null;
}

export function findEntryFilesRecursive(dir = process.cwd(), depth = 0, results: string[] = []): string[] {
  if (depth > 5) return results;
  const ignored = new Set([
    'node_modules',
    '.git',
    'dist',
    'build',
    '.next',
    '.turbo',
    '.vscode',
    '.idea',
    'coverage',
    '.cache',
    'temp',
    '.output',
    'reference',
    'references',
    'vendor',
    'extension',
    // Ignore all backend, server, adapter, and tool directories:
    'adapters',
    'adapter',
    'server',
    'servers',
    'backend',
    'api',
    'cli',
    'scripts',
    'bin',
    'services',
    'service',
    'database',
    'db',
    'models',
    'routes',
    'controllers',
    'middleware',
    'tests',
    'test',
    '__tests__',
  ]);

  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (ignored.has(entry.name.toLowerCase()) || entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isFile()) {
        const rel = path.relative(process.cwd(), fullPath).replace(/\\/g, '/');
        const isClientPath =
          /^(?:clients|client|src|app|ui|web|frontend|views|pages)\//i.test(rel) ||
          /(?:^|\/)(?:clients|client|src|app|ui|web|frontend)\//i.test(rel);
        const isUiExtension = /\.(?:tsx|jsx|vue|svelte)$/i.test(entry.name);
        const isClientEntryName = /^(?:main-react|main|App|layout|index|entry-client)\./i.test(entry.name);

        if (ENTRY_CANDIDATES.includes(rel) || (isClientPath && isClientEntryName && (isUiExtension || /^(?:main|entry-client)\.[jt]s$/i.test(entry.name)))) {
          results.push(fullPath);
        }
      } else if (entry.isDirectory()) {
        findEntryFilesRecursive(fullPath, depth + 1, results);
      }
    }
  } catch {}

  return results;
}

export function findEntryFiles(targetArg?: string, cwd = process.cwd()): string[] {
  if (targetArg && fs.existsSync(targetArg)) {
    return [path.resolve(targetArg)];
  }

  const found: string[] = [];
  for (const cand of ENTRY_CANDIDATES) {
    const p = path.resolve(cwd, cand);
    if (fs.existsSync(p)) {
      found.push(p);
    }
  }

  // Also check monorepo package entry paths like apps/web/src/main.tsx
  const recursive = findEntryFilesRecursive(cwd);
  for (const rec of recursive) {
    if (!found.includes(rec)) {
      found.push(rec);
    }
  }

  return found;
}

// ── Editor Preference Management ──

const RC_CONFIG_FILE = '.vitelensrc.json';

export function readEditorConfig(cwd = process.cwd()): SupportedIDE {
  const rcPath = path.join(cwd, RC_CONFIG_FILE);
  if (fs.existsSync(rcPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(rcPath, 'utf8'));
      if (data.editor) return data.editor as SupportedIDE;
    } catch {}
  }

  // Also check vite.config
  const viteConfig = findViteConfig(undefined, cwd);
  if (viteConfig && fs.existsSync(viteConfig)) {
    try {
      const content = fs.readFileSync(viteConfig, 'utf8');
      const match = content.match(/viteLens\(\s*\{\s*[^}]*editor:\s*['"]([^'"]+)['"]/);
      if (match && match[1]) {
        return match[1] as SupportedIDE;
      }
    } catch {}
  }

  return 'auto';
}

export function writeEditorConfig(editor: SupportedIDE, cwd = process.cwd()): void {
  const rcPath = path.join(cwd, RC_CONFIG_FILE);
  let data: Record<string, any> = {};
  if (fs.existsSync(rcPath)) {
    try {
      data = JSON.parse(fs.readFileSync(rcPath, 'utf8'));
    } catch {}
  }
  data.editor = editor;
  fs.writeFileSync(rcPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

// ── Config & Runtime Transformations ──

export function enableViteLens(
  configPath: string,
  preferredEditor?: SupportedIDE
): { success: boolean; message: string; alreadyEnabled: boolean } {
  if (!fs.existsSync(configPath)) {
    return { success: false, message: `Config file not found: ${configPath}`, alreadyEnabled: false };
  }

  const code = fs.readFileSync(configPath, 'utf8');
  const relPath = path.relative(process.cwd(), configPath) || configPath;

  const hasImport = /import\s*\{\s*viteLens\s*\}\s*from\s*['"]vite-lens['"]/.test(code);
  const hasPlugin = /viteLens\s*\(/.test(code);

  const editorArg = preferredEditor && preferredEditor !== 'auto' ? `{ editor: '${preferredEditor}' }` : '';
  const pluginCall = `viteLens(${editorArg})`;

  if (hasImport && hasPlugin) {
    if (preferredEditor && preferredEditor !== 'auto') {
      let updated = code.replace(/viteLens\(\s*\{?[\s\S]*?\}?\s*\)/g, pluginCall);
      if (updated !== code) {
        fs.writeFileSync(configPath, updated, 'utf8');
        return { success: true, message: `Updated editor to '${preferredEditor}' in ${relPath}`, alreadyEnabled: true };
      }
    }
    return { success: true, message: `vite-lens is already enabled in ${relPath}`, alreadyEnabled: true };
  }

  let newCode = code;

  // 1. Add import statement
  if (!hasImport) {
    const importStatement = "import { viteLens } from 'vite-lens';\n";
    const lastImportMatch = [...newCode.matchAll(/(?:^|\n)import\s+[\s\S]*?;(?=\n|$)/g)].pop();
    if (lastImportMatch && lastImportMatch.index !== undefined) {
      const insertPos = lastImportMatch.index + lastImportMatch[0].length;
      newCode = newCode.slice(0, insertPos) + '\n' + importStatement.trim() + newCode.slice(insertPos);
    } else {
      newCode = importStatement + newCode;
    }
  }

  // 2. Insert into plugins array (handles ternary, standard array, or empty plugins)
  const ternaryPluginsRegex = /plugins\s*:\s*([a-zA-Z0-9_$().\s]+)\s*\?\s*\[([^\]]*)\]\s*:\s*\[\s*\]/;
  const standardPluginsRegex = /plugins\s*:\s*\[/;

  if (ternaryPluginsRegex.test(newCode)) {
    newCode = newCode.replace(ternaryPluginsRegex, (_match, cond, inner) => {
      const cleanInner = inner.trim();
      return `plugins: [\n      ${cond.trim()} ? [${cleanInner || cond.trim()}] : [],\n      ${pluginCall},\n    ].flat()`;
    });
    fs.writeFileSync(configPath, newCode, 'utf8');
    return { success: true, message: `Successfully enabled vite-lens in ${relPath}!`, alreadyEnabled: false };
  } else if (standardPluginsRegex.test(newCode)) {
    newCode = newCode.replace(standardPluginsRegex, `plugins: [\n    ${pluginCall},`);
    fs.writeFileSync(configPath, newCode, 'utf8');
    return { success: true, message: `Successfully enabled vite-lens in ${relPath}!`, alreadyEnabled: false };
  } else if (newCode.includes('defineConfig({')) {
    newCode = newCode.replace('defineConfig({', `defineConfig({\n  plugins: [${pluginCall}],`);
    fs.writeFileSync(configPath, newCode, 'utf8');
    return { success: true, message: `Successfully added plugins array and enabled vite-lens in ${relPath}!`, alreadyEnabled: false };
  } else {
    return {
      success: false,
      message: `Could not automatically locate 'plugins: [' in ${relPath}. Please add '${pluginCall}' manually.`,
      alreadyEnabled: false,
    };
  }
}

export function disableViteLens(configPath: string): { success: boolean; message: string; changed: boolean } {
  if (!fs.existsSync(configPath)) {
    return { success: false, message: `Config file not found: ${configPath}`, changed: false };
  }

  let code = fs.readFileSync(configPath, 'utf8');
  const relPath = path.relative(process.cwd(), configPath) || configPath;

  const hadImport = code.includes('vite-lens');
  const hadPlugin = code.includes('viteLens');

  if (!hadImport && !hadPlugin) {
    return { success: true, message: `vite-lens is not present in ${relPath}`, changed: false };
  }

  // Remove import statements
  code = code.replace(/import\s*\{\s*viteLens\s*\}\s*from\s*['"]vite-lens['"];?\r?\n?/g, '');
  code = code.replace(/const\s*\{\s*viteLens\s*\}\s*=\s*require\(['"]vite-lens['"]\);?\r?\n?/g, '');

  // Remove plugin call from array
  code = code.replace(/\s*viteLens\(\s*\{?[\s\S]*?\}?\s*\),?/g, '');

  fs.writeFileSync(configPath, code, 'utf8');
  return { success: true, message: `Successfully disabled vite-lens in ${relPath}!`, changed: true };
}

export function injectRuntime(targetFile: string): { success: boolean; message: string; alreadyInjected: boolean } {
  if (!fs.existsSync(targetFile)) {
    return { success: false, message: `Entry file not found: ${targetFile}`, alreadyInjected: false };
  }

  const content = fs.readFileSync(targetFile, 'utf8');
  const relPath = path.relative(process.cwd(), targetFile) || targetFile;

  if (content.includes('vite-lens/runtime') || content.includes('vite-lens/client')) {
    return { success: true, message: `vite-lens runtime is already injected in ${relPath}`, alreadyInjected: true };
  }

  const updated = `import 'vite-lens/runtime';\n` + content;
  fs.writeFileSync(targetFile, updated, 'utf8');
  return { success: true, message: `Successfully injected vite-lens runtime into ${relPath}!`, alreadyInjected: false };
}

export function removeRuntime(targetFile: string): { success: boolean; message: string; changed: boolean } {
  if (!fs.existsSync(targetFile)) {
    return { success: false, message: `Entry file not found: ${targetFile}`, changed: false };
  }

  const content = fs.readFileSync(targetFile, 'utf8');
  const relPath = path.relative(process.cwd(), targetFile) || targetFile;

  if (!content.includes('vite-lens/runtime') && !content.includes('vite-lens/client')) {
    return { success: true, message: `vite-lens runtime is not present in ${relPath}`, changed: false };
  }

  const updated = content.replace(/import\s*['"]vite-lens\/(?:runtime|client)['"];?\r?\n?/g, '');
  fs.writeFileSync(targetFile, updated, 'utf8');
  return { success: true, message: `Successfully removed vite-lens runtime from ${relPath}!`, changed: true };
}

export function cleanUninstall(cwd = process.cwd()): {
  configsModified: string[];
  entriesModified: string[];
  rcRemoved: boolean;
} {
  const configs = findViteConfigsRecursive(cwd);
  const entries = findEntryFiles(undefined, cwd);

  const configsModified: string[] = [];
  const entriesModified: string[] = [];

  for (const cfg of configs) {
    const res = disableViteLens(cfg);
    if (res.changed) {
      configsModified.push(path.relative(cwd, cfg));
    }
  }

  for (const ent of entries) {
    const res = removeRuntime(ent);
    if (res.changed) {
      entriesModified.push(path.relative(cwd, ent));
    }
  }

  let rcRemoved = false;
  const rcPath = path.join(cwd, RC_CONFIG_FILE);
  if (fs.existsSync(rcPath)) {
    try {
      fs.unlinkSync(rcPath);
      rcRemoved = true;
    } catch {}
  }

  return { configsModified, entriesModified, rcRemoved };
}

export function isPackageInstalled(pkgName = 'vite-lens', cwd = process.cwd()): boolean {
  try {
    const pkgJsonPath = path.join(cwd, 'package.json');
    if (fs.existsSync(pkgJsonPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies };
      if (deps[pkgName]) return true;
    }
  } catch {}
  return false;
}

export function autoDetectAndSetup(cwd = process.cwd()): { success: boolean; message: string; actions: string[] } {
  const actions: string[] = [];
  const configs = findViteConfigsRecursive(cwd);
  const entries = findEntryFiles(undefined, cwd);
  const editor = readEditorConfig(cwd);

  let configsPatched = 0;
  for (const cfg of configs) {
    const res = enableViteLens(cfg, editor);
    if (res.success) {
      configsPatched++;
      actions.push(`Configured plugin in ${path.relative(cwd, cfg)}`);
    }
  }

  // Only inject the single main frontend UI entry file if one is found
  let entriesInjected = 0;
  if (entries.length > 0) {
    const primaryEntry =
      entries.find((e) => /(?:main-react|main)\.[jt]sx?/i.test(path.basename(e))) ||
      entries.find((e) => /(?:App|layout)\.[jt]sx?/i.test(path.basename(e))) ||
      entries[0];

    if (primaryEntry) {
      const res = injectRuntime(primaryEntry);
      if (res.success) {
        entriesInjected++;
        actions.push(`Injected runtime into ${path.relative(cwd, primaryEntry)}`);
      }
    }
  }

  if (actions.length === 0) {
    return {
      success: true,
      message: 'ViteLens is already configured!',
      actions: ['All detected files are active.'],
    };
  }

  return {
    success: true,
    message: `Auto-setup complete! Updated ${configsPatched} Vite config(s) and ${entriesInjected} client entry file(s).`,
    actions,
  };
}

export function getProjectStatus(cwd = process.cwd()): ProjectStatusData {
  const configPaths = findViteConfigsRecursive(cwd);
  const entryPaths = findEntryFiles(undefined, cwd);
  const activeEditor = readEditorConfig(cwd);

  const configs: ConfigStatus[] = configPaths.map((cfg) => {
    const code = fs.readFileSync(cfg, 'utf8');
    const hasImport = /import\s*\{\s*viteLens\s*\}\s*from\s*['"]vite-lens['"]/.test(code);
    const hasPlugin = /viteLens\s*\(/.test(code);
    const match = code.match(/viteLens\(\s*\{\s*[^}]*editor:\s*['"]([^'"]+)['"]/);
    const configuredEditor = match && match[1] ? (match[1] as SupportedIDE) : undefined;

    let status: 'ENABLED' | 'PARTIAL' | 'DISABLED' = 'DISABLED';
    if (hasImport && hasPlugin) status = 'ENABLED';
    else if (hasImport || hasPlugin) status = 'PARTIAL';

    return {
      path: cfg,
      relativePath: path.relative(cwd, cfg),
      hasImport,
      hasPlugin,
      configuredEditor,
      status,
    };
  });

  const entries: EntryStatus[] = entryPaths.map((ent) => {
    const content = fs.readFileSync(ent, 'utf8');
    const isInjected = content.includes('vite-lens/runtime') || content.includes('vite-lens/client');
    return {
      path: ent,
      relativePath: path.relative(cwd, ent),
      isInjected,
    };
  });

  let overallStatus: 'ENABLED' | 'PARTIAL' | 'DISABLED' = 'DISABLED';
  const anyConfigEnabled = configs.some((c) => c.status === 'ENABLED');
  const anyEntryInjected = entries.some((e) => e.isInjected);

  if (anyConfigEnabled || anyEntryInjected) {
    overallStatus = 'ENABLED';
  } else if (configs.some((c) => c.status === 'PARTIAL')) {
    overallStatus = 'PARTIAL';
  }

  return {
    root: cwd,
    configs,
    entries,
    activeEditor,
    overallStatus,
  };
}

// ── Dev Server Runner ──

export function runDevServer(extraArgs: string[] = []): void {
  restoreTerminal();

  console.log(`\n${c.cyan}${c.bold}🚀 Launching Vite Dev Server with ViteLens...${c.reset}\n`);

  const isWin = process.platform === 'win32';
  const localViteBin = path.resolve(process.cwd(), 'node_modules/.bin', isWin ? 'vite.cmd' : 'vite');

  let bin = 'npx';
  let args = ['vite', ...extraArgs];

  if (fs.existsSync(localViteBin)) {
    bin = localViteBin;
    args = extraArgs;
  }

  const child = spawn(bin, args, {
    stdio: 'inherit',
    shell: isWin && bin.endsWith('.cmd'),
    env: {
      ...process.env,
      FORCE_COLOR: '1',
    },
  });

  child.on('close', (code) => {
    process.exit(code || 0);
  });
}

function getHeaderLines(status: ProjectStatusData): string[] {
  const activeEditorObj = EDITORS.find((e) => e.id === status.activeEditor);
  const editorDisplay = `${activeEditorObj?.icon || '🛠️'} ${activeEditorObj?.name || status.activeEditor}`;

  let statusBadge = `${c.gray}⚪ Not configured${c.reset}`;
  if (status.overallStatus === 'ENABLED') {
    statusBadge = `${c.brightGreen}${c.bold}🟢 Active & Ready${c.reset}`;
  } else if (status.overallStatus === 'PARTIAL') {
    statusBadge = `${c.brightYellow}${c.bold}🟡 Partial Config${c.reset}`;
  }

  const width = 64;
  const line = '─'.repeat(width);

  const enabledConfig = status.configs.find((cfg) => cfg.status === 'ENABLED');
  const displayConfig = enabledConfig || (status.configs.length > 0 ? status.configs[0] : null);

  const configText = displayConfig
    ? `${displayConfig.relativePath} (${displayConfig.status === 'ENABLED' ? `${c.green}✔ Enabled${c.reset}` : `${c.gray}Disabled${c.reset}`})`
    : `${c.yellow}No vite.config found${c.reset}`;

  const injectedEntry = status.entries.find((ent) => ent.isInjected);
  const displayEntry = injectedEntry || (status.entries.length > 0 ? status.entries[0] : null);

  const entryText = displayEntry
    ? `${displayEntry.relativePath} (${displayEntry.isInjected ? `${c.green}✔ Injected${c.reset}` : `${c.gray}Not Injected${c.reset}`})`
    : `${c.gray}None${c.reset}`;

  return [
    `${c.brightCyan}┌${line}┐${c.reset}`,
    `${c.brightCyan}│${c.reset}  ${c.bold}${c.brightWhite}▲ ViteLens${c.reset} ${c.dim}v${VERSION} — Dev Inspector & DevTools${c.reset}` +
      ' '.repeat(Math.max(1, width - 40 - VERSION.length)) +
      `${c.brightCyan}│${c.reset}`,
    `${c.brightCyan}├${line}┤${c.reset}`,
    `  ${c.dim}Status:${c.reset}   ${statusBadge}`,
    `  ${c.dim}Config:${c.reset}   ${configText}`,
    `  ${c.dim}Runtime:${c.reset}  ${entryText}`,
    `  ${c.dim}Editor:${c.reset}   ${c.brightWhite}${editorDisplay}${c.reset}`,
    `${c.brightCyan}└${line}┘${c.reset}`,
  ];
}

export function detectPackageManager(cwd = process.cwd()): 'pnpm' | 'yarn' | 'bun' | 'npm' {
  if (fs.existsSync(path.join(cwd, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(cwd, 'yarn.lock'))) return 'yarn';
  if (fs.existsSync(path.join(cwd, 'bun.lockb'))) return 'bun';
  return 'npm';
}

export function getExtensionDirectory(): string {
  const candidates = [
    path.resolve(__dirname, '../extension'),
    path.resolve(__dirname, '../../extension'),
    path.resolve(process.cwd(), 'extension'),
    'C:\\Dev\\vite-lens\\extension',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p) && fs.existsSync(path.join(p, 'manifest.json'))) {
      return p;
    }
  }
  return path.resolve(__dirname, '../extension');
}

export async function runInteractiveMenu(initialNotice?: string): Promise<void> {
  let selectedIndex = 0;
  let notice: string | null = initialNotice || null;
  let currentScreen:
    | 'MAIN'
    | 'SELECT_EDITOR'
    | 'SELECT_CONFIG'
    | 'SELECT_ENTRY'
    | 'INSTALL_PACKAGE'
    | 'BROWSER_GUIDE'
    | 'STATUS_VIEW' = 'MAIN';

  const refreshStatus = () => getProjectStatus();
  let projectStatus = refreshStatus();

  const detectedPM = detectPackageManager();
  const installOptions = [
    { label: `${detectedPM === 'npm' ? '★ ' : ''}npm install -D vite-lens`, cmd: 'npm', args: ['install', '-D', 'vite-lens'] },
    { label: `${detectedPM === 'pnpm' ? '★ ' : ''}pnpm add -D vite-lens`, cmd: 'pnpm', args: ['add', '-D', 'vite-lens'] },
    { label: `${detectedPM === 'yarn' ? '★ ' : ''}yarn add -D vite-lens`, cmd: 'yarn', args: ['add', '-D', 'vite-lens'] },
    { label: `${detectedPM === 'bun' ? '★ ' : ''}bun add -d vite-lens`, cmd: 'bun', args: ['add', '-d', 'vite-lens'] },
    { label: `📦 npm install -D C:\\Dev\\vite-lens (Local Repository)`, cmd: 'npm', args: ['install', '-D', 'C:\\Dev\\vite-lens'] },
  ];

  // Initial full screen wipe once on startup
  if (process.stdout.isTTY) {
    process.stdout.write('\x1B[2J\x1B[H');
  }
  return new Promise<void>((resolve) => {
    function render(): void {
      const buf: string[] = [];

      if (currentScreen === 'MAIN') {
        buf.push(...getHeaderLines(projectStatus));

        if (notice) {
          buf.push(`  ${notice}`, '');
        }

        const menuItems: MenuItem[] = [
          {
            key: '1',
            label: '🚀 Auto-Detect & Setup (Recommended • 1-Click)',
            description: 'Automatically analyzes your project architecture and configures ViteLens instantly.',
            action: async () => {
              const res = autoDetectAndSetup();
              projectStatus = refreshStatus();
              notice = res.success
                ? `${c.brightGreen}✔ ${res.message}${c.reset}`
                : `${c.brightYellow}⚠ ${res.message}${c.reset}`;
              render();
            },
          },
          {
            key: '2',
            label: '⚡ Configure Vite Plugin Only (vite.config.ts)',
            description: 'Custom setup for standard Vite dev servers (React, Vue, Svelte, Solid).',
            action: async () => {
              const configs = findViteConfigsRecursive();
              if (configs.length === 0) {
                notice = `${c.brightRed}❌ No vite.config.(ts|js|mjs) found in workspace.${c.reset}`;
                render();
                return;
              }
              if (configs.length === 1) {
                const res = enableViteLens(configs[0], projectStatus.activeEditor);
                projectStatus = refreshStatus();
                notice = res.success
                  ? `${c.brightGreen}✔ ${res.message}${c.reset}`
                  : `${c.brightYellow}⚠ ${res.message}${c.reset}`;
                render();
              } else {
                currentScreen = 'SELECT_CONFIG';
                selectedIndex = 0;
                render();
              }
            },
          },
          {
            key: '3',
            label: '🧩 Inject Client Runtime Only (main.tsx / App.tsx)',
            description: 'Direct runtime injection for Custom Node servers, Next.js, Electron, or SPAs.',
            action: async () => {
              const entries = findEntryFiles();
              if (entries.length === 0) {
                notice = `${c.brightRed}❌ No application entry files found in workspace.${c.reset}`;
                render();
                return;
              }
              if (entries.length === 1) {
                const res = injectRuntime(entries[0]);
                projectStatus = refreshStatus();
                notice = res.success
                  ? `${c.brightGreen}✔ ${res.message}${c.reset}`
                  : `${c.brightYellow}⚠ ${res.message}${c.reset}`;
                render();
              } else {
                currentScreen = 'SELECT_ENTRY';
                selectedIndex = 0;
                render();
              }
            },
          },
          {
            key: '4',
            label: '📦 Install Dependency into package.json (npm / pnpm / yarn / bun)',
            description: 'Automatically install vite-lens into your package.json with your package manager.',
            action: () => {
              currentScreen = 'INSTALL_PACKAGE';
              selectedIndex = 0;
              render();
            },
          },
          {
            key: '5',
            label: '🌐 Browser Extension Setup (Zero Code Changes)',
            description: 'Inspect any localhost web app with zero dependencies or file edits.',
            action: () => {
              currentScreen = 'BROWSER_GUIDE';
              render();
            },
          },
          {
            key: '6',
            label: '🚀 Start Dev Server (Zero File Edits)',
            description: 'Starts Vite development server with in-memory inspection ready.',
            action: () => {
              restoreTerminal();
              runDevServer();
            },
          },
          {
            key: '7',
            label: `🛠️  Set Default Editor (${EDITORS.find((e) => e.id === projectStatus.activeEditor)?.name || 'Auto'})`,
            description: 'Choose your default IDE for click-to-editor source jump.',
            action: () => {
              currentScreen = 'SELECT_EDITOR';
              const curIdx = EDITORS.findIndex((e) => e.id === projectStatus.activeEditor);
              selectedIndex = curIdx >= 0 ? curIdx : 0;
              render();
            },
          },
          {
            key: '8',
            label: '📊 View Integration Status',
            description: 'Inspect detailed plugin and runtime integration diagnostics.',
            action: () => {
              projectStatus = refreshStatus();
              currentScreen = 'STATUS_VIEW';
              render();
            },
          },
          {
            key: '9',
            label: '🧹 Clean Uninstall & Rollback',
            description: 'Cleanly removes all vite-lens imports, plugins, and runtime scripts.',
            action: () => {
              const res = cleanUninstall();
              projectStatus = refreshStatus();
              notice = `${c.brightGreen}✔ Cleaned ${res.configsModified.length} configs and ${res.entriesModified.length} entry files.${c.reset}`;
              render();
            },
          },
          {
            key: '0',
            label: '🚪 Exit',
            description: 'Exit ViteLens CLI.',
            action: () => {
              restoreTerminal();
              console.log(`\n${c.dim}👋 Happy debugging with ViteLens!${c.reset}\n`);
              resolve();
              process.exit(0);
            },
          },
        ];

        buf.push(`  ${c.dim}Use ↑/↓ arrows to navigate, Enter to select, Esc to exit:${c.reset}`, '');

        menuItems.forEach((item, idx) => {
          const isSelected = idx === selectedIndex;
          const numKey = `${c.dim}[${item.key}]${c.reset}`;
          if (isSelected) {
            buf.push(`  ${c.brightCyan}${c.bold}❯ ${item.label}${c.reset} ${numKey}`);
            buf.push(`    ${c.dim}${item.description}${c.reset}`);
          } else {
            buf.push(`    ${c.white}${item.label}${c.reset} ${numKey}`);
          }
        });

        buf.push('');
        buf.push(`  ${c.dim}────────────────────────────────────────────────────────────${c.reset}`);
        buf.push(`  ${c.dim}[↑/↓] Move   [Enter] Select   [1-9,0] Direct   [Esc/q] Quit${c.reset}`);
      } else if (currentScreen === 'INSTALL_PACKAGE') {
        const line = '─'.repeat(64);
        buf.push(`${c.brightCyan}╭${line}╮${c.reset}`);
        buf.push(`${c.brightCyan}│${c.reset}  ${c.bold}${c.brightWhite}📦 Install vite-lens as Dependency${c.reset}` + ' '.repeat(26) + `${c.brightCyan}│${c.reset}`);
        buf.push(`${c.brightCyan}│${c.reset}  ${c.dim}Detected lockfile indicates:${c.reset} ${c.brightGreen}${detectedPM}${c.reset}` + ' '.repeat(34 - detectedPM.length) + `${c.brightCyan}│${c.reset}`);
        buf.push(`${c.brightCyan}╰${line}╯${c.reset}`, '');

        installOptions.forEach((opt, idx) => {
          const isSelected = idx === selectedIndex;
          if (isSelected) {
            buf.push(`  ${c.brightCyan}${c.bold}❯ ${opt.label}${c.reset}`);
          } else {
            buf.push(`    ${c.white}${opt.label}${c.reset}`);
          }
        });

        buf.push('', `  ${c.dim}Press [Enter] to run install, [Esc] to return to main menu.${c.reset}`);
      } else if (currentScreen === 'BROWSER_GUIDE') {
        const extDir = getExtensionDirectory();
        const line = '─'.repeat(64);
        buf.push(`${c.brightCyan}╭${line}╮${c.reset}`);
        buf.push(`${c.brightCyan}│${c.reset}  ${c.bold}${c.brightWhite}🌐 Browser Extension Setup (Zero Code Changes)${c.reset}` + ' '.repeat(13) + `${c.brightCyan}│${c.reset}`);
        buf.push(`${c.brightCyan}╰${line}╯${c.reset}`, '');

        buf.push(`  ${c.bold}📁 Unpacked Extension Path:${c.reset}`);
        buf.push(`  ${c.brightYellow}${extDir}${c.reset}`, '');

        buf.push(`  ${c.bold}📋 Quick 3-Step Setup:${c.reset}`);
        buf.push(`  ${c.brightCyan}1.${c.reset} Open Google Chrome, Brave, Arc, or Edge: ${c.cyan}chrome://extensions${c.reset}`);
        buf.push(`  ${c.brightCyan}2.${c.reset} Enable ${c.bold}"Developer mode"${c.reset} (toggle in top-right corner).`);
        buf.push(`  ${c.brightCyan}3.${c.reset} Click ${c.bold}"Load unpacked"${c.reset} and select the extension folder above.`, '');

        buf.push(`  ${c.green}✔ The ViteLens floating aperture badge will automatically appear on all localhost tabs!${c.reset}`, '');
        buf.push(`  ${c.dim}Press [Enter], [Esc], or [Space] to return to main menu...${c.reset}`);
      } else if (currentScreen === 'SELECT_EDITOR') {
        const line = '─'.repeat(64);
        buf.push(`${c.brightCyan}╭${line}╮${c.reset}`);
        buf.push(`${c.brightCyan}│${c.reset}  ${c.bold}${c.brightWhite}🛠️  Set Default Editor${c.reset}` + ' '.repeat(39) + `${c.brightCyan}│${c.reset}`);
        buf.push(`${c.brightCyan}│${c.reset}  ${c.dim}Select IDE for zero-latency Click-to-Editor navigation${c.reset}` + ' '.repeat(7) + `${c.brightCyan}│${c.reset}`);
        buf.push(`${c.brightCyan}╰${line}╯${c.reset}`, '');

        EDITORS.forEach((ed, idx) => {
          const isSelected = idx === selectedIndex;
          const isCurrent = ed.id === projectStatus.activeEditor;
          const currentBadge = isCurrent ? ` ${c.brightGreen}(current)${c.reset}` : '';

          if (isSelected) {
            buf.push(`  ${c.brightCyan}${c.bold}❯ ${ed.icon} ${ed.name}${c.reset}${currentBadge} ${c.dim}[${ed.command}]${c.reset}`);
          } else {
            buf.push(`    ${ed.icon} ${ed.name}${currentBadge} ${c.dim}[${ed.command}]${c.reset}`);
          }
        });

        buf.push('', `  ${c.dim}Press [Enter] to confirm, [Esc] to return to main menu.${c.reset}`);
      } else if (currentScreen === 'SELECT_CONFIG') {
        const configs = findViteConfigsRecursive();
        buf.push('', `  ${c.bold}⚡ Select Vite Configuration File:${c.reset}`, '');

        buf.push(
          selectedIndex === 0
            ? `  ${c.brightCyan}${c.bold}❯ 📦 Enable in ALL detected configs (${configs.length} files)${c.reset}`
            : `    📦 Enable in ALL detected configs (${configs.length} files)`
        );

        configs.forEach((cfg, idx) => {
          const isSelected = idx + 1 === selectedIndex;
          const rel = path.relative(process.cwd(), cfg);
          if (isSelected) {
            buf.push(`  ${c.brightCyan}${c.bold}❯ 📄 ${rel}${c.reset}`);
          } else {
            buf.push(`    📄 ${rel}`);
          }
        });

        buf.push('', `  ${c.dim}Press [Enter] to select, [Esc] to cancel.${c.reset}`);
      } else if (currentScreen === 'SELECT_ENTRY') {
        const entries = findEntryFiles();
        buf.push('', `  ${c.bold}🧩 Select Entry File for Client Runtime:${c.reset}`, '');

        buf.push(
          selectedIndex === 0
            ? `  ${c.brightCyan}${c.bold}❯ 📦 Inject into ALL detected entry files (${entries.length} files)${c.reset}`
            : `    📦 Inject into ALL detected entry files (${entries.length} files)`
        );

        entries.forEach((ent, idx) => {
          const isSelected = idx + 1 === selectedIndex;
          const rel = path.relative(process.cwd(), ent);
          if (isSelected) {
            buf.push(`  ${c.brightCyan}${c.bold}❯ 📄 ${rel}${c.reset}`);
          } else {
            buf.push(`    📄 ${rel}`);
          }
        });

        buf.push('', `  ${c.dim}Press [Enter] to select, [Esc] to cancel.${c.reset}`);
      } else if (currentScreen === 'STATUS_VIEW') {
        buf.push(...getHeaderLines(projectStatus));

        buf.push(`  ${c.bold}⚡ Vite Configurations:${c.reset}`);
        if (projectStatus.configs.length === 0) {
          buf.push(`    ${c.dim}No vite.config.(ts|js|mjs) files detected.${c.reset}`);
        } else {
          projectStatus.configs.forEach((cfg) => {
            const badge =
              cfg.status === 'ENABLED'
                ? `${c.brightGreen}🟢 ENABLED${c.reset}`
                : cfg.status === 'PARTIAL'
                  ? `${c.brightYellow}🟡 PARTIAL${c.reset}`
                  : `${c.gray}⚪ DISABLED${c.reset}`;
            const editorNote = cfg.configuredEditor ? ` ${c.dim}(editor: ${cfg.configuredEditor})${c.reset}` : '';
            buf.push(`    ● ${cfg.relativePath.padEnd(35)} ${badge}${editorNote}`);
          });
        }

        buf.push('', `  ${c.bold}🧩 Client Application Entries:${c.reset}`);
        if (projectStatus.entries.length === 0) {
          buf.push(`    ${c.dim}No entry files detected in src/ or app/.${c.reset}`);
        } else {
          projectStatus.entries.forEach((ent) => {
            const badge = ent.isInjected
              ? `${c.brightGreen}🟢 INJECTED${c.reset} ${c.dim}(runtime active)${c.reset}`
              : `${c.gray}⚪ NOT INJECTED${c.reset}`;
            buf.push(`    ● ${ent.relativePath.padEnd(35)} ${badge}`);
          });
        }

        buf.push('', `  ${c.bold}🛠️  Editor Preference:${c.reset} ${projectStatus.activeEditor}`);
        buf.push('', `  ${c.dim}Press [Enter], [Esc], or [Space] to return to menu...${c.reset}`);
      }

      // Single atomic write with ANSI home and clear down (100% flicker & scroll free)
      if (process.stdout.isTTY) {
        process.stdout.write('\x1B[H\x1B[J');
      }
      process.stdout.write(buf.join('\n') + '\n');
    }

    setupTerminalRawMode((_str, key) => {
      if (!key) return;

      // Global Exit on Ctrl+C
      if (key.ctrl && key.name === 'c') {
        restoreTerminal();
        process.stdout.write('\n');
        process.exit(0);
      }

      // Escape Handling
      if (key.name === 'escape') {
        if (currentScreen !== 'MAIN') {
          currentScreen = 'MAIN';
          selectedIndex = 0;
          render();
          return;
        } else {
          restoreTerminal();
          console.log(`\n${c.dim}👋 Exited ViteLens TUI.${c.reset}\n`);
          resolve();
          process.exit(0);
        }
      }

      if (currentScreen === 'MAIN') {
        const maxIdx = 9;
        if (key.name === 'up' || key.name === 'k') {
          selectedIndex = selectedIndex > 0 ? selectedIndex - 1 : maxIdx;
          render();
        } else if (key.name === 'down' || key.name === 'j') {
          selectedIndex = selectedIndex < maxIdx ? selectedIndex + 1 : 0;
          render();
        } else if (key.name === 'return' || key.name === 'enter') {
          switch (selectedIndex) {
            case 0: {
              const res = autoDetectAndSetup();
              projectStatus = refreshStatus();
              notice = res.success
                ? `${c.brightGreen}✔ ${res.message}${c.reset}`
                : `${c.brightYellow}⚠ ${res.message}${c.reset}`;
              render();
              break;
            }
            case 1: {
              const configs = findViteConfigsRecursive();
              if (configs.length === 0) {
                notice = `${c.brightRed}❌ No vite.config.(ts|js|mjs) found in workspace.${c.reset}`;
                render();
              } else if (configs.length === 1) {
                const res = enableViteLens(configs[0], projectStatus.activeEditor);
                notice = res.success
                  ? `${c.brightGreen}✔ ${res.message}${c.reset}`
                  : `${c.brightYellow}⚠ ${res.message}${c.reset}`;
                render();
              } else {
                currentScreen = 'SELECT_CONFIG';
                selectedIndex = 0;
                render();
              }
              break;
            }
            case 2: {
              const entries = findEntryFiles();
              if (entries.length === 0) {
                notice = `${c.brightRed}❌ No application entry files found in workspace.${c.reset}`;
                render();
              } else if (entries.length === 1) {
                const res = injectRuntime(entries[0]);
                notice = res.success
                  ? `${c.brightGreen}✔ ${res.message}${c.reset}`
                  : `${c.brightYellow}⚠ ${res.message}${c.reset}`;
                render();
              } else {
                currentScreen = 'SELECT_ENTRY';
                selectedIndex = 0;
                render();
              }
              break;
            }
            case 3: {
              currentScreen = 'INSTALL_PACKAGE';
              selectedIndex = 0;
              render();
              break;
            }
            case 4: {
              currentScreen = 'BROWSER_GUIDE';
              render();
              break;
            }
            case 5: {
              restoreTerminal();
              runDevServer();
              break;
            }
            case 6: {
              currentScreen = 'SELECT_EDITOR';
              const curIdx = EDITORS.findIndex((e) => e.id === projectStatus.activeEditor);
              selectedIndex = curIdx >= 0 ? curIdx : 0;
              render();
              break;
            }
            case 7: {
              projectStatus = refreshStatus();
              currentScreen = 'STATUS_VIEW';
              render();
              break;
            }
            case 8: {
              const res = cleanUninstall();
              projectStatus = refreshStatus();
              notice = `${c.brightGreen}✔ Cleaned ${res.configsModified.length} configs and ${res.entriesModified.length} entry files.${c.reset}`;
              render();
              break;
            }
            case 9: {
              restoreTerminal();
              console.log(`\n${c.dim}👋 Happy debugging with ViteLens!${c.reset}\n`);
              resolve();
              process.exit(0);
              break;
            }
          }
        } else if (key.name && ['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(key.name)) {
          selectedIndex = parseInt(key.name, 10) - 1;
          render();
        } else if (key.name === '0') {
          selectedIndex = 9;
          render();
        } else if (key.name === 'q') {
          restoreTerminal();
          console.log(`\n${c.dim}👋 Exited ViteLens TUI.${c.reset}\n`);
          resolve();
          process.exit(0);
        }
      } else if (currentScreen === 'INSTALL_PACKAGE') {
        const maxIdx = installOptions.length - 1;
        if (key.name === 'up' || key.name === 'k') {
          selectedIndex = selectedIndex > 0 ? selectedIndex - 1 : maxIdx;
          render();
        } else if (key.name === 'down' || key.name === 'j') {
          selectedIndex = selectedIndex < maxIdx ? selectedIndex + 1 : 0;
          render();
        } else if (key.name === 'return' || key.name === 'enter') {
          const opt = installOptions[selectedIndex];
          restoreTerminal();
          console.log(`\n${c.brightCyan}🚀 Running:${c.reset} ${c.bold}${opt.cmd} ${opt.args.join(' ')}${c.reset}\n`);
          try {
            spawnSync(opt.cmd, opt.args, { stdio: 'inherit', shell: true });
            notice = `${c.brightGreen}✔ Package installed successfully!${c.reset}`;
          } catch (err: any) {
            notice = `${c.brightRed}❌ Failed to install package: ${err?.message}${c.reset}`;
          }
          currentScreen = 'MAIN';
          selectedIndex = 2;
          setupTerminalRawMode();
          render();
        }
      } else if (currentScreen === 'BROWSER_GUIDE') {
        if (key.name === 'return' || key.name === 'enter' || key.name === 'space' || key.name === 'escape') {
          currentScreen = 'MAIN';
          selectedIndex = 3;
          render();
        }
      } else if (currentScreen === 'SELECT_EDITOR') {
        const maxIdx = EDITORS.length - 1;
        if (key.name === 'up' || key.name === 'k') {
          selectedIndex = selectedIndex > 0 ? selectedIndex - 1 : maxIdx;
          render();
        } else if (key.name === 'down' || key.name === 'j') {
          selectedIndex = selectedIndex < maxIdx ? selectedIndex + 1 : 0;
          render();
        } else if (key.name === 'return' || key.name === 'enter') {
          const chosen = EDITORS[selectedIndex];
          writeEditorConfig(chosen.id);

          // If vite.config exists, also update or enable
          const configs = findViteConfigsRecursive();
          for (const cfg of configs) {
            enableViteLens(cfg, chosen.id);
          }

          notice = `${c.brightGreen}✔ Default editor set to ${chosen.icon} ${chosen.name}!${c.reset}`;
          currentScreen = 'MAIN';
          selectedIndex = 5;
          render();
        }
      } else if (currentScreen === 'SELECT_CONFIG') {
        const configs = findViteConfigsRecursive();
        const maxIdx = configs.length;
        if (key.name === 'up' || key.name === 'k') {
          selectedIndex = selectedIndex > 0 ? selectedIndex - 1 : maxIdx;
          render();
        } else if (key.name === 'down' || key.name === 'j') {
          selectedIndex = selectedIndex < maxIdx ? selectedIndex + 1 : 0;
          render();
        } else if (key.name === 'return' || key.name === 'enter') {
          if (selectedIndex === 0) {
            // Enable in all
            let count = 0;
            for (const cfg of configs) {
              const res = enableViteLens(cfg, projectStatus.activeEditor);
              if (res.success) count++;
            }
            notice = `${c.brightGreen}✔ Enabled vite-lens across ${count} configuration files!${c.reset}`;
          } else {
            const target = configs[selectedIndex - 1];
            const res = enableViteLens(target, projectStatus.activeEditor);
            notice = res.success
              ? `${c.brightGreen}✔ ${res.message}${c.reset}`
              : `${c.brightYellow}⚠ ${res.message}${c.reset}`;
          }
          currentScreen = 'MAIN';
          selectedIndex = 0;
          render();
        }
      } else if (currentScreen === 'SELECT_ENTRY') {
        const entries = findEntryFiles();
        const maxIdx = entries.length;
        if (key.name === 'up' || key.name === 'k') {
          selectedIndex = selectedIndex > 0 ? selectedIndex - 1 : maxIdx;
          render();
        } else if (key.name === 'down' || key.name === 'j') {
          selectedIndex = selectedIndex < maxIdx ? selectedIndex + 1 : 0;
          render();
        } else if (key.name === 'return' || key.name === 'enter') {
          if (selectedIndex === 0) {
            // Inject in all
            let count = 0;
            for (const ent of entries) {
              const res = injectRuntime(ent);
              if (res.success) count++;
            }
            notice = `${c.brightGreen}✔ Injected runtime into ${count} entry files!${c.reset}`;
          } else {
            const target = entries[selectedIndex - 1];
            const res = injectRuntime(target);
            notice = res.success
              ? `${c.brightGreen}✔ ${res.message}${c.reset}`
              : `${c.brightYellow}⚠ ${res.message}${c.reset}`;
          }
          currentScreen = 'MAIN';
          selectedIndex = 1;
          render();
        }
      } else if (currentScreen === 'STATUS_VIEW') {
        if (key.name === 'return' || key.name === 'enter' || key.name === 'space' || key.name === 'escape') {
          currentScreen = 'MAIN';
          selectedIndex = 6;
          render();
        }
      }
    });

    render();
  });
}

// ── Non-Interactive CLI Print Helpers ──

export function printCliStatus(configArg?: string): void {
  const status = getProjectStatus();

  console.log(`\n${c.brightCyan}${c.bold}ViteLens Integration Status (v${VERSION})${c.reset}`);
  console.log(`${c.dim}Root:${c.reset} ${status.root}\n`);

  console.log(`${c.bold}⚡ Vite Configurations:${c.reset}`);
  if (status.configs.length === 0) {
    console.log(`  ${c.dim}No vite.config.(ts|js|mjs) files found.${c.reset}`);
  } else {
    status.configs.forEach((cfg) => {
      const badge =
        cfg.status === 'ENABLED'
          ? `${c.brightGreen}🟢 ENABLED${c.reset}`
          : cfg.status === 'PARTIAL'
            ? `${c.brightYellow}🟡 PARTIAL${c.reset}`
            : `${c.gray}⚪ DISABLED${c.reset}`;
      const editorNote = cfg.configuredEditor ? ` ${c.dim}(editor: ${cfg.configuredEditor})${c.reset}` : '';
      console.log(`  ● ${cfg.relativePath.padEnd(35)} ${badge}${editorNote}`);
    });
  }

  console.log(`\n${c.bold}🧩 Client Runtime Entries:${c.reset}`);
  if (status.entries.length === 0) {
    console.log(`  ${c.dim}No entry files found.${c.reset}`);
  } else {
    status.entries.forEach((ent) => {
      const badge = ent.isInjected
        ? `${c.brightGreen}🟢 INJECTED${c.reset}`
        : `${c.gray}⚪ NOT INJECTED${c.reset}`;
      console.log(`  ● ${ent.relativePath.padEnd(35)} ${badge}`);
    });
  }

  console.log(`\n${c.bold}🛠️  Active Editor:${c.reset} ${status.activeEditor}`);
  console.log(
    `\n${c.dim}Run ${c.cyan}npx vite-lens menu${c.dim} or ${c.cyan}npx vite-lens${c.dim} for interactive TUI.${c.reset}\n`
  );
}

export function printHelp(): void {
  console.log(`
${c.brightCyan}${c.bold}ViteLens CLI${c.reset} ${c.dim}v${VERSION}${c.reset}
${c.dim}Dev inspector, UI flow recorder & click-to-editor navigator.${c.reset}

${c.bold}USAGE:${c.reset}
  $ ${c.cyan}npx vite-lens${c.reset}                    Launch interactive Terminal UI (TUI)
  $ ${c.cyan}npx vite-lens menu${c.reset}               Launch interactive Terminal UI (TUI)
  $ ${c.cyan}npx vite-lens <command> [options]${c.reset}

${c.bold}COMMANDS:${c.reset}
  ${c.green}enable${c.reset} [config-path]      Enable vite-lens plugin in vite.config.ts
  ${c.green}disable${c.reset} [config-path]     Disable and remove vite-lens from config
  ${c.green}inject${c.reset} [entry-path]       Inject client runtime into main.tsx / App.tsx
  ${c.green}status${c.reset} [config-path]      Check if vite-lens is currently active
  ${c.green}editor${c.reset} <editor-name>      Set default editor (cursor, vscode, antigravity, webstorm...)
  ${c.green}dev${c.reset} [vite-args...]        Run dev server with in-memory injection
  ${c.green}clean${c.reset}                    Clean uninstall from all configs and entry files
  ${c.green}help${c.reset}                     Show this help message

${c.bold}SUPPORTED EDITORS:${c.reset}
  antigravity, cursor, vscode, windsurf, webstorm, intellij,
  zed, sublime, vscode-insiders, vscodium, phpstorm, pycharm, rider, goland, rubymine, auto

${c.bold}EXAMPLES:${c.reset}
  $ ${c.cyan}npx vite-lens${c.reset}
  $ ${c.cyan}npx vite-lens enable${c.reset}
  $ ${c.cyan}npx vite-lens enable apps/web/vite.config.ts${c.reset}
  $ ${c.cyan}npx vite-lens editor cursor${c.reset}
  $ ${c.cyan}npx vite-lens inject src/main.tsx${c.reset}
  $ ${c.cyan}npx vite-lens dev --port 3000 --open${c.reset}
`);
}

// ── CLI Dispatcher ──

export async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0]?.toLowerCase();
  const targetArg = args[1];

  // If no arguments provided or command is 'menu' / 'tui':
  if (!command || command === 'menu' || command === 'tui') {
    if (process.stdin.isTTY) {
      await runInteractiveMenu();
      return;
    } else {
      printCliStatus();
      return;
    }
  }

  switch (command) {
    case 'auto':
    case 'setup': {
      const res = autoDetectAndSetup();
      if (res.success) {
        console.log(`${c.brightGreen}✔ ${res.message}${c.reset}`);
        res.actions.forEach((a) => console.log(`  ● ${a}`));
      } else {
        console.log(`${c.brightYellow}⚠ ${res.message}${c.reset}`);
      }
      break;
    }

    case 'enable':
    case 'on': {
      const editorFlag = args.find((a) => a.startsWith('--editor='));
      const preferredEditor = editorFlag ? (editorFlag.split('=')[1] as SupportedIDE) : undefined;

      if (targetArg === '--all') {
        const configs = findViteConfigsRecursive();
        for (const cfg of configs) {
          enableViteLens(cfg, preferredEditor);
        }
        console.log(`${c.brightGreen}✔ Enabled vite-lens across ${configs.length} configuration file(s)!${c.reset}`);
        break;
      }

      const configPath = findViteConfig(targetArg);
      if (!configPath) {
        console.error(`${c.brightRed}❌ Could not find a vite.config.(ts|js|mjs) in this project.${c.reset}`);
        console.log(`You can run: ${c.cyan}npx vite-lens inject${c.reset} to inject the client runtime.`);
        process.exit(1);
      }

      const res = enableViteLens(configPath, preferredEditor);
      if (res.success) {
        console.log(`${c.brightGreen}✔ ${res.message}${c.reset}`);
      } else {
        console.error(`${c.brightRed}❌ ${res.message}${c.reset}`);
        process.exit(1);
      }
      break;
    }

    case 'disable':
    case 'off': {
      const configPath = findViteConfig(targetArg);
      if (!configPath) {
        console.error(`${c.brightRed}❌ Could not find a vite.config.(ts|js|mjs) in this project.${c.reset}`);
        process.exit(1);
      }
      const res = disableViteLens(configPath);
      console.log(`${c.brightGreen}✔ ${res.message}${c.reset}`);
      break;
    }

    case 'inject': {
      const entryFiles = findEntryFiles(targetArg);
      if (entryFiles.length === 0) {
        console.error(`${c.brightRed}❌ Could not locate an application entry file to inject runtime.${c.reset}`);
        console.log(`Usage: ${c.cyan}npx vite-lens inject <path-to-entry-file>${c.reset}`);
        process.exit(1);
      }
      for (const entry of entryFiles) {
        const res = injectRuntime(entry);
        console.log(`${c.brightGreen}✔ ${res.message}${c.reset}`);
      }
      break;
    }

    case 'clean':
    case 'uninstall': {
      const res = cleanUninstall();
      console.log(`${c.brightGreen}✔ Cleaned ${res.configsModified.length} config files and ${res.entriesModified.length} entry files.${c.reset}`);
      break;
    }

    case 'editor':
    case 'set-editor': {
      if (!targetArg) {
        console.log(`${c.bold}Current editor:${c.reset} ${readEditorConfig()}`);
        console.log(`\nAvailable editors:\n  ${EDITORS.map((e) => e.id).join(', ')}`);
        break;
      }
      const validEditor = EDITORS.find((e) => e.id === targetArg.toLowerCase());
      if (!validEditor) {
        console.error(`${c.brightRed}❌ Unknown editor: ${targetArg}${c.reset}`);
        console.log(`Supported editors: ${EDITORS.map((e) => e.id).join(', ')}`);
        process.exit(1);
      }
      writeEditorConfig(validEditor.id);
      const configs = findViteConfigsRecursive();
      for (const cfg of configs) {
        enableViteLens(cfg, validEditor.id);
      }
      console.log(`${c.brightGreen}✔ Default editor set to ${validEditor.icon} ${validEditor.name}!${c.reset}`);
      break;
    }

    case 'status':
    case 'check': {
      printCliStatus(targetArg);
      break;
    }

    case 'dev':
    case 'serve': {
      runDevServer(args.slice(1));
      break;
    }

    case 'version':
    case '--version':
    case '-v': {
      console.log(`v${VERSION}`);
      break;
    }

    case 'help':
    case '--help':
    case '-h': {
      printHelp();
      break;
    }

    default: {
      console.error(`${c.brightRed}Unknown command: ${command}${c.reset}`);
      console.log(`Run ${c.cyan}npx vite-lens --help${c.reset} for available commands.`);
      process.exit(1);
    }
  }
}

// Auto-run if executed as script
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    restoreTerminal();
    console.error(err);
    process.exit(1);
  });
}


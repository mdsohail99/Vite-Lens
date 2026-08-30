#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const CONFIG_CANDIDATES = [
  'vite.config.ts',
  'vite.config.js',
  'vite.config.mjs',
  'vite.config.mts',
];

function findViteConfig(cwd = process.cwd()): string | null {
  for (const name of CONFIG_CANDIDATES) {
    const fullPath = path.join(cwd, name);
    if (fs.existsSync(fullPath)) {
      return fullPath;
    }
  }
  return null;
}

function enableViteLens(configPath: string) {
  const code = fs.readFileSync(configPath, 'utf8');

  if (code.includes('viteLens(') || code.includes('from "vite-lens"') || code.includes("from 'vite-lens'")) {
    console.log(`ℹ  vite-lens is already enabled in ${path.basename(configPath)}`);
    return;
  }

  let newCode = code;

  // 1. Add import at top
  const importStatement = "import { viteLens } from 'vite-lens';\n";
  newCode = importStatement + newCode;

  // 2. Insert into plugins array
  // Match `plugins: [`
  const pluginsRegex = /plugins\s*:\s*\[/;
  if (pluginsRegex.test(newCode)) {
    newCode = newCode.replace(pluginsRegex, 'plugins: [\n    viteLens(),');
    fs.writeFileSync(configPath, newCode, 'utf8');
    console.log(`✔ Successfully enabled vite-lens in ${path.basename(configPath)}!`);
  } else {
    console.warn(`⚠ Could not automatically locate 'plugins: [' in ${path.basename(configPath)}.`);
    console.log(`Please manually add 'viteLens()' to your plugins array.`);
  }
}

function disableViteLens(configPath: string) {
  let code = fs.readFileSync(configPath, 'utf8');

  const hadImport = code.includes('vite-lens');
  const hadPlugin = code.includes('viteLens()');

  if (!hadImport && !hadPlugin) {
    console.log(`ℹ  vite-lens is not present in ${path.basename(configPath)}`);
    return;
  }

  // Remove import statements
  code = code.replace(/import\s*\{\s*viteLens\s*\}\s*from\s*['"]vite-lens['"];?\r?\n?/g, '');
  code = code.replace(/import\s+viteLens\s+from\s*['"]vite-lens['"];?\r?\n?/g, '');

  // Remove plugin call
  code = code.replace(/\s*viteLens\(\),?/g, '');

  fs.writeFileSync(configPath, code, 'utf8');
  console.log(`✔ Successfully disabled & removed vite-lens from ${path.basename(configPath)}!`);
}

function checkStatus(configPath: string | null) {
  if (!configPath) {
    console.log(`❌ No vite.config found in ${process.cwd()}`);
    return;
  }
  const code = fs.readFileSync(configPath, 'utf8');
  const isEnabled = code.includes('viteLens') || code.includes('vite-lens');

  console.log(`Configuration: ${path.basename(configPath)}`);
  console.log(`Status: ${isEnabled ? '🟢 ENABLED' : '⚪ DISABLED'}`);
}

async function runDevServer() {
  try {
    const { createServer } = await import('vite');
    const { viteLens } = await import('./plugin.js');

    const server = await createServer({
      configFile: findViteConfig() || undefined,
      plugins: [viteLens()],
    });

    await server.listen();
    server.printUrls();
    console.log('\n🔍 [vite-lens] Injected inspector in-memory on localhost.\n');
  } catch (err) {
    console.error('Failed to start Vite dev server with vite-lens:', err);
    process.exit(1);
  }
}

function printHelp() {
  console.log(`
🔍 vite-lens CLI

Usage:
  npx vite-lens enable   Auto-inject viteLens() into your vite.config.ts
  npx vite-lens disable  Auto-remove viteLens() from your vite.config.ts
  npx vite-lens status   Check if viteLens is active in the current project
  npx vite-lens dev      Run Vite dev server with vite-lens injected in-memory (0 config changes)
  npx vite-lens help     Show this help message
`);
}

// ── Main dispatcher ────────────────────────────────────────────────────────
const command = process.argv[2] || 'help';

switch (command) {
  case 'enable':
  case 'on': {
    const config = findViteConfig();
    if (!config) {
      console.error('❌ Could not find a vite.config.(ts|js|mjs) in the current directory.');
      process.exit(1);
    }
    enableViteLens(config);
    break;
  }
  case 'disable':
  case 'off':
  case 'remove': {
    const config = findViteConfig();
    if (!config) {
      console.error('❌ Could not find a vite.config.(ts|js|mjs) in the current directory.');
      process.exit(1);
    }
    disableViteLens(config);
    break;
  }
  case 'status': {
    checkStatus(findViteConfig());
    break;
  }
  case 'dev': {
    runDevServer();
    break;
  }
  case 'help':
  case '--help':
  case '-h':
  default:
    printHelp();
    break;
}

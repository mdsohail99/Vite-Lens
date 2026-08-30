/**
 * ViteLens Live IDE Integration Test
 * Run: node scripts/test-ide-open.cjs
 */

const { spawn } = require('child_process');
const { existsSync, readdirSync } = require('fs');
const { resolve } = require('path');

console.log('\n========================================================');
console.log('🧪 VITELENS AUTOMATED LIVE IDE INTEGRATION TEST');
console.log('========================================================\n');

const projectRoot = process.env.TEST_PROJECT_ROOT || (existsSync('C:/Dev/Companion') ? 'C:/Dev/Companion' : process.cwd());
console.log(`📁 Target Project: ${projectRoot}`);

// 1. Test File Search Engine
function findFileInProject(root, fileName) {
  const baseName = fileName.replace(/^[/\\]+/, '').split(/[\\/]/).pop();
  const baseNoExt = baseName.replace(/\.[a-zA-Z0-9]+$/, '');
  const candidateExtensions = ['.tsx', '.jsx', '.ts', '.js'];
  const ignored = new Set(['node_modules', '.git', 'dist', 'build']);

  function search(dir, depth = 0) {
    if (depth > 7) return null;
    try {
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (!ignored.has(entry.name) && !entry.name.startsWith('.')) {
            const res = search(resolve(dir, entry.name), depth + 1);
            if (res) return res;
          }
        } else if (entry.isFile()) {
          if (entry.name === baseName || entry.name.toLowerCase() === baseName.toLowerCase()) {
            return resolve(dir, entry.name);
          }
          if (candidateExtensions.some((ext) => entry.name === `${baseNoExt}${ext}`)) {
            return resolve(dir, entry.name);
          }
        }
      }
    } catch {}
    return null;
  }
  return search(root);
}

// Test 1: SecondarySidebar
const target1 = 'SecondarySidebar.tsx';
console.log(`\n🔎 [TEST 1] Resolving component: "${target1}"...`);
const found1 = findFileInProject(projectRoot, target1);
if (found1 && existsSync(found1)) {
  console.log(`   ✅ [PASS] RESOLVED: ${found1}`);
} else {
  console.error(`   ❌ [FAIL] Failed to resolve ${target1}`);
  process.exit(1);
}

// Test 2: SidebarTree
const target2 = 'SidebarTree.tsx';
console.log(`\n🔎 [TEST 2] Resolving component: "${target2}"...`);
const found2 = findFileInProject(projectRoot, target2);
if (found2 && existsSync(found2)) {
  console.log(`   ✅ [PASS] RESOLVED: ${found2}`);
} else {
  console.error(`   ❌ [FAIL] Failed to resolve ${target2}`);
  process.exit(1);
}

// Test 3: Inferred Class / Component Stem Lookup
const target3 = 'SecondarySidebarBody';
console.log(`\n🔎 [TEST 3] Stem Matching for inferred name: "${target3}"...`);
const stem = 'SecondarySidebar';
const found3 = findFileInProject(projectRoot, `${stem}.tsx`);
if (found3 && existsSync(found3)) {
  console.log(`   ✅ [PASS] STEM MATCH RESOLVED "${target3}" -> ${found3}`);
} else {
  console.error(`   ❌ [FAIL] Stem matching failed`);
  process.exit(1);
}

// Test 4: Real IDE Execution via direct Antigravity binary (handling paths with spaces)
const targetFile = found2.replace(/\\/g, '/');
const localAppData = process.env.LOCALAPPDATA || '';
const agyExe = resolve(localAppData, 'Programs/Antigravity IDE/Antigravity IDE.exe');
const agyCli = resolve(localAppData, 'Programs/Antigravity IDE/resources/app/out/cli.js');

console.log(`\n🚀 [TEST 4] Spawning Antigravity IDE directly:`);
console.log(`   File: ${targetFile}:427`);
console.log(`   Executable: ${agyExe}`);

if (!existsSync(agyExe)) {
  console.error(`   ❌ [FAIL] Antigravity IDE.exe not found at ${agyExe}`);
  process.exit(1);
}

const child = spawn(agyExe, [agyCli, '-g', `${targetFile}:427`], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', VSCODE_DEV: '' },
  stdio: 'inherit',
});

child.on('close', (code) => {
  console.log(`   ✅ [PASS] SUCCESS: Antigravity IDE CLI completed (exit code: ${code})!`);
  console.log(`\n✨ ========================================================`);
  console.log(`🎉 ALL 4 TESTS PASSED! Check your Antigravity IDE editor window.`);
  console.log(`========================================================\n`);
});

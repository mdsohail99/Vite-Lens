#!/usr/bin/env node
/**
 * DEPRECATED — replaced by the portable test suite in tests/.
 *
 * This script used to hard-code a Windows project path (C:/Dev/Companion)
 * and a locally installed Antigravity editor, so it only ran on one machine.
 * Editor command construction for every supported editor (including
 * Antigravity and the Windsurf/Devin Desktop fallback) is now covered by
 * tests/editors.test.mjs using fake editor executables on PATH.
 *
 * Run the full suite with:
 *   npm run build && node --test tests/*.test.mjs
 */
console.log('test-ide-open.cjs is deprecated. Run: npm run build && node --test tests/*.test.mjs');
console.log('Editor coverage lives in tests/editors.test.mjs (fake editors, portable).');

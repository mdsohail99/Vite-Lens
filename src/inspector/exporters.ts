/**
 * Test code & AI prompt exporters for ViteLens.
 */

import { SourceInfo } from './sourceLocator';

export interface RecordedStep {
  step: number;
  timestamp: number;
  method: string;
  path: string;
  text?: string;
  source?: SourceInfo | null;
  rect: { top: number; left: number; width: number; height: number };
}

/**
 * Converts a kebab-case or dot-separated class/ID name into clean PascalCase component name.
 * e.g. "main-session-launcher" -> "MainSessionLauncher", "workspace-panel" -> "WorkspacePanel"
 */
function inferComponentName(path: string): string {
  const leaf = path.split(' > ').pop() || path;
  // Extract main class or id or tag
  const match = leaf.match(/(?:[#.]|\b)([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    const raw = match[1];
    if (['div', 'span', 'button', 'a', 'p', 'h1', 'h2', 'h3', 'section', 'header'].includes(raw.toLowerCase())) {
      return raw.toUpperCase();
    }
    return raw
      .split(/[-_]/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join('');
  }
  return 'UIElement';
}

/**
 * Cleans minified or meaningless component names like "fn", "d", "j", "Anonymous".
 */
function cleanComponentName(source?: SourceInfo | null, path = ''): string {
  if (source?.componentName && source.componentName.length > 2 && source.componentName !== 'Anonymous' && source.componentName !== 'fn') {
    return `<${source.componentName} />`;
  }
  if (source?.fileName) {
    const file = source.fileName.split(/[\\/]/).pop()?.replace(/\.[jt]sx?$/, '') || '';
    if (file) return `<${file} />`;
  }
  return `<${inferComponentName(path)} />`;
}

function escapeStr(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * Derives a clean Playwright locator string from a DOM path / tag / text.
 */
export function getPlaywrightLocator(path: string, text?: string): string {
  if (text && text.length > 0 && text.length < 40) {
    const escaped = escapeStr(text);
    if (path.includes('button')) {
      return `page.getByRole('button', { name: '${escaped}' })`;
    }
    if (path.includes('a[') || path.startsWith('a')) {
      return `page.getByRole('link', { name: '${escaped}' })`;
    }
    if (path.includes('h1') || path.includes('h2') || path.includes('h3')) {
      return `page.getByRole('heading', { name: '${escaped}' })`;
    }
  }

  if (text && text.length < 30) {
    const leaf = path.split(' > ').pop() || path;
    return `page.locator('${escapeStr(leaf)}').filter({ hasText: '${escapeStr(text)}' })`;
  }

  return `page.locator('${escapeStr(path)}')`;
}

/**
 * Exports recorded steps as a ready-to-run Playwright TypeScript test file.
 */
export function exportToPlaywright(steps: RecordedStep[]): string {
  const codeLines: string[] = [
    "import { test, expect } from '@playwright/test';",
    '',
    "test('recorded user journey (via ViteLens)', async ({ page }) => {",
    `  await page.goto('${typeof window !== 'undefined' ? window.location.href : 'http://localhost:5173'}');`,
    '',
  ];

  steps.forEach((s) => {
    const loc = getPlaywrightLocator(s.path, s.text);
    const compName = cleanComponentName(s.source, s.path);
    codeLines.push(`  // Step ${s.step}: [${s.method.toUpperCase()}] on ${compName}`);
    codeLines.push(`  await ${loc}.scrollIntoViewIfNeeded();`);
    codeLines.push(`  await expect(${loc}).toBeVisible();`);
    if (s.method === 'click') {
      codeLines.push(`  await ${loc}.click();`);
    }
    codeLines.push('');
  });

  codeLines.push('});');
  return codeLines.join('\n');
}

/**
 * Exports recorded steps as a Cypress test file.
 */
export function exportToCypress(steps: RecordedStep[]): string {
  const codeLines: string[] = [
    "describe('Recorded UI Journey (via ViteLens)', () => {",
    "  it('replays user interactions', () => {",
    `    cy.visit('${typeof window !== 'undefined' ? window.location.href : 'http://localhost:5173'}');`,
    '',
  ];

  steps.forEach((s) => {
    codeLines.push(`    // Step ${s.step}: ${cleanComponentName(s.source, s.path)}`);
    if (s.text && s.text.length < 40) {
      codeLines.push(`    cy.contains('${s.text.replace(/'/g, "\\'")}').should('be.visible');`);
    } else {
      codeLines.push(`    cy.get('${s.path.replace(/'/g, "\\'")}').should('be.visible');`);
    }
    if (s.method === 'click') {
      codeLines.push(`    cy.get('${s.path.replace(/'/g, "\\'")}').click();`);
    }
    codeLines.push('');
  });

  codeLines.push('  });');
  codeLines.push('});');
  return codeLines.join('\n');
}

/**
 * Exports selected elements or recorded steps as a clean, human-readable Markdown prompt for AI assistants.
 */
export function exportToAIPrompt(
  elements: Array<{ path: string; text?: string; source?: SourceInfo | null; rect?: DOMRect }>
): string {
  if (elements.length === 1) {
    const el = elements[0];
    const compName = cleanComponentName(el.source, el.path);
    const sourceLoc = el.source?.fullPath || el.source?.fileName
      ? `${el.source.fileName}:${el.source.lineNumber || 1}`
      : 'Inferred from DOM';

    const cleanText = el.text ? el.text.replace(/\s+/g, ' ').trim() : '';

    return [
      `## 🎯 UI Component Target: \`${compName}\``,
      '',
      `- **Component**: \`${compName}\``,
      sourceLoc !== 'Inferred from DOM' ? `- **Source Location**: \`${sourceLoc}\`` : '',
      `- **DOM Selector**: \`${el.path}\``,
      cleanText ? `- **Visible Text**: "${cleanText}"` : '',
      '',
      '---',
      '### 📝 Instructions for AI:',
      'Please modify this component to: [describe your change here]',
    ]
      .filter(Boolean)
      .join('\n');
  }

  // Multi-element format
  const lines: string[] = [
    '## 🎯 UI Components Target (Captured via ViteLens)',
    '',
    '| # | Component | DOM Path | Visible Text | Source File |',
    '|---|---|---|---|---|',
  ];

  elements.forEach((el, i) => {
    const compName = cleanComponentName(el.source, el.path);
    const src = el.source?.fileName ? `${el.source.fileName}:${el.source.lineNumber || 1}` : '—';
    const cleanText = el.text ? `"${el.text.replace(/\s+/g, ' ').trim().substring(0, 35)}"` : '—';
    lines.push(`| ${i + 1} | \`${compName}\` | \`${el.path}\` | ${cleanText} | \`${src}\` |`);
  });

  lines.push('');
  lines.push('---');
  lines.push('### 📝 Instructions for AI:');
  lines.push('Please modify the components listed above to: [describe your changes here]');
  return lines.join('\n');
}

/**
 * Exports recorded steps as structured JSON.
 */
export function exportToJSON(steps: RecordedStep[]): string {
  return JSON.stringify(
    {
      generator: 'ViteLens Dev Inspector',
      url: typeof window !== 'undefined' ? window.location.href : '',
      timestamp: new Date().toISOString(),
      totalSteps: steps.length,
      steps,
    },
    null,
    2
  );
}

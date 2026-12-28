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
  /** Typed/selected value for fill/select/check steps (masked for passwords). */
  value?: string;
  masked?: boolean;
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
  if (source?.componentName && source.componentName.length > 2 && source.componentName !== 'Anonymous' && source.componentName !== 'fn' && source.componentName !== 'Root') {
    return `<${source.componentName} />`;
  }
  if (source?.fileName) {
    const file = source.fileName.split(/[\\/]/).pop()?.replace(/\.[jt]sx?$/, '') || '';
    if (file) return `<${file} />`;
  }
  return `<${inferComponentName(path)} />`;
}

/** Strip legacy invalid segments like button["Click me"] -> button. */
export function sanitizeSelector(path: string): string {
  return path.replace(/([a-zA-Z][a-zA-Z0-9-]*)\["[^"]*"\]/g, '$1');
}

function escapeStr(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * Derives a clean Playwright locator string from a DOM path / tag / text.
 */
export function getPlaywrightLocator(path: string, text?: string, method?: string): string {
  const ph = path.match(/\[placeholder='((?:\\.|[^'])*)'\]/);
  if (method === 'fill' && ph) {
    return `page.getByPlaceholder('${escapeStr(ph[1].replace(/\\'/g, "'"))}')`;
  }
  const leaf = sanitizeSelector(path).split(' > ').pop() || sanitizeSelector(path);
  const leafTag = leaf.match(/^([a-z][a-z0-9-]*)/i)?.[1]?.toLowerCase() || '';
  if (text && text.length > 0 && text.length < 40) {
    const escaped = escapeStr(text);
    if (leafTag === 'button') {
      return `page.getByRole('button', { name: '${escaped}' })`;
    }
    if (leafTag === 'a') {
      return `page.getByRole('link', { name: '${escaped}' })`;
    }
    if (leafTag === 'h1' || leafTag === 'h2' || leafTag === 'h3') {
      return `page.getByRole('heading', { name: '${escaped}' })`;
    }
  }

  if (text && text.length < 30) {
    return `page.locator('${escapeStr(leaf)}').filter({ hasText: '${escapeStr(text)}' })`;
  }

  return `page.locator('${escapeStr(sanitizeSelector(path))}')`;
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
    const loc = getPlaywrightLocator(s.path, s.text, s.method);
    const compName = cleanComponentName(s.source, s.path);
    codeLines.push(`  // Step ${s.step}: [${s.method.toUpperCase()}] on ${compName}`);
    codeLines.push(`  await ${loc}.scrollIntoViewIfNeeded();`);
    codeLines.push(`  await expect(${loc}).toBeVisible();`);
    if (s.method === 'click') {
      codeLines.push(`  await ${loc}.click();`);
    } else if (s.method === 'fill') {
      codeLines.push(`  await ${loc}.fill('${escapeStr(s.value ?? '')}');`);
    } else if (s.method === 'select') {
      codeLines.push(`  await ${loc}.selectOption('${escapeStr(s.value ?? '')}');`);
    } else if (s.method === 'check') {
      codeLines.push(`  await ${loc}.${s.value === 'false' ? 'uncheck' : 'check'}();`);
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
    codeLines.push(`    // Step ${s.step}: [${s.method.toUpperCase()}] ${cleanComponentName(s.source, s.path)}`);
    const selector = escapeStr(sanitizeSelector(s.path));
    const leafTag = (sanitizeSelector(s.path).split(' > ').pop() || '').match(/^[a-z]+/)?.[0];
    const isTextClick = s.method === 'click' && s.text && s.text.length < 40 && (leafTag === 'button' || leafTag === 'a');
    if (isTextClick) {
      // Valid Cypress: cy.contains('button', 'Click me') — never cy.get('button["Click me"]')
      codeLines.push(`    cy.contains('${leafTag}', '${escapeStr(s.text!)}').should('be.visible').click();`);
    } else if (s.method === 'fill') {
      codeLines.push(`    cy.get('${selector}').should('be.visible').clear().type('${escapeStr(s.value ?? '')}');`);
    } else if (s.method === 'select') {
      codeLines.push(`    cy.get('${selector}').should('be.visible').select('${escapeStr(s.value ?? '')}');`);
    } else if (s.method === 'check') {
      codeLines.push(`    cy.get('${selector}').${s.value === 'false' ? 'uncheck' : 'check'}();`);
    } else if (s.method === 'click') {
      codeLines.push(`    cy.get('${selector}').should('be.visible').click();`);
    } else {
      codeLines.push(`    cy.get('${selector}').should('be.visible');`);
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
  elements: Array<{ path: string; text?: string; value?: string; method?: string; source?: SourceInfo | null; rect?: DOMRect }>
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
      `- **DOM Selector**: \`${sanitizeSelector(el.path)}\``,
      cleanText ? `- **Visible Text**: "${cleanText}"` : '',
      elements[0].value !== undefined ? `- **Entered Value**: "${elements[0].value}"` : '',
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
    '| # | Component | DOM Path | Visible Text | Entered Value | Source File |',
    '|---|---|---|---|---|---|',
  ];

  elements.forEach((el, i) => {
    const compName = cleanComponentName(el.source, el.path);
    const src = el.source?.fileName ? `${el.source.fileName}:${el.source.lineNumber || 1}` : '—';
    const cleanText = el.text ? `"${el.text.replace(/\s+/g, ' ').trim().substring(0, 35)}"` : '—';
    lines.push(`| ${i + 1} | \`${compName}\` | \`${sanitizeSelector(el.path)}\` | ${cleanText} | ${el.value !== undefined ? `"${el.value}"` : '—'} | \`${src}\` |`);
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

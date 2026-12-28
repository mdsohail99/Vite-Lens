/**
 * ViteLens In-Browser SourceMap & Resource Scanner
 * Extracts real local filesystem paths directly from browser runtime resources,
 * Performance API, and source maps without requiring any backend server plugins.
 */

import { normalizeSourcePath, isAbsolutePath } from './sourceLocator';

// In-memory index of component names to full local disk paths
const componentIndex = new Map<string, string>();
// Index of source file paths to their original text (from sourcemap sourcesContent)
const sourceContentIndex = new Map<string, string>();
const scannedUrls = new Set<string>();
const scriptContentCache = new Map<string, string>();
let detectedProjectRoot: string | null = null;
let isInitialized = false;

/**
 * Normalizes a component name for fuzzy lookup.
 */
function normalizeKey(name: string): string {
  return name
    .replace(/^[<>/]+|[<>/]+$/g, '')
    .replace(/\.[a-zA-Z0-9]+$/, '')
    .toLowerCase()
    .trim();
}

/**
 * Parses a SourceMap JSON object and indexes all files in its `sources` array.
 */
function indexSourceMapJson(mapJson: any, scriptUrl: string) {
  if (!mapJson || !Array.isArray(mapJson.sources)) return;

  const sources: string[] = mapJson.sources;
  const contents: string[] = mapJson.sourcesContent || [];
  const sourceRoot: string = mapJson.sourceRoot || '';

  for (let i = 0; i < sources.length; i++) {
    const rawSource = sources[i];
    if (!rawSource || typeof rawSource !== 'string') continue;
    // Skip internal bundler virtual modules (e.g. webpack/bootstrap, vite/client)
    if (rawSource.startsWith('vite/') || rawSource.includes('node_modules')) continue;

    let fullSource = sourceRoot ? `${sourceRoot.replace(/\/+$/, '')}/${rawSource.replace(/^\/+/, '')}` : rawSource;
    let cleanPath = normalizeSourcePath(fullSource);

    // If the path is relative (e.g. ../src/App.tsx), resolve against script directory if available
    if (!isAbsolutePath(cleanPath) && scriptUrl) {
      try {
        const u = new URL(scriptUrl, window.location.href);
        const dir = u.pathname.substring(0, u.pathname.lastIndexOf('/'));
        cleanPath = normalizeSourcePath(`${dir}/${cleanPath}`);
      } catch {}
    }

    // Keep original source text so we can locate exact line numbers later
    const content = contents[i];
    if (typeof content === 'string' && content && !sourceContentIndex.has(cleanPath)) {
      sourceContentIndex.set(cleanPath, content);
    }

    // Extract common workspace root candidate if path is absolute
    if (isAbsolutePath(cleanPath)) {
      const match = cleanPath.match(/^([a-zA-Z]:[\\/][^\\/]+[\\/][^\\/]+)/);
      if (match && !detectedProjectRoot) {
        detectedProjectRoot = match[1].replace(/\\/g, '/');
      }
    }

    // Extract filename and component name
    const fileName = cleanPath.split(/[\\/]/).pop() || cleanPath;
    const baseName = fileName.replace(/\.[a-zA-Z0-9]+$/, '');

    if (baseName) {
      const key = normalizeKey(baseName);
      if (!componentIndex.has(key) || isAbsolutePath(cleanPath)) {
        componentIndex.set(key, cleanPath);
      }
      // Also index with extension
      componentIndex.set(fileName.toLowerCase(), cleanPath);
    }
  }
}

/**
 * Fetches and parses an external or inline source map from a script URL.
 */
async function processScriptUrl(scriptUrl: string) {
  if (scannedUrls.has(scriptUrl)) return;
  scannedUrls.add(scriptUrl);

  try {
    const urlObj = new URL(scriptUrl, window.location.href);
    // Only inspect same-origin / localhost assets
    if (urlObj.origin !== window.location.origin && !urlObj.hostname.includes('localhost') && !urlObj.hostname.includes('127.0.0.1')) {
      return;
    }

    // Index the script URL pathname itself if it points to a source file or component
    const rawPath = urlObj.pathname;
    if (rawPath && !rawPath.includes('node_modules') && !rawPath.includes('/@vite/') && !rawPath.includes('/@react-refresh')) {
      const cleanScriptPath = normalizeSourcePath(rawPath);
      const fileName = cleanScriptPath.split(/[\\/]/).pop() || '';
      const baseName = fileName.replace(/\.[a-zA-Z0-9]+$/, '');
      if (baseName && !['index', 'main', 'client', 'bundle', 'vendor'].includes(baseName.toLowerCase())) {
        const key = normalizeKey(baseName);
        if (!componentIndex.has(key) || isAbsolutePath(cleanScriptPath)) {
          componentIndex.set(key, cleanScriptPath);
        }
        componentIndex.set(fileName.toLowerCase(), cleanScriptPath);
      }
    }

    // 1. Try direct .map fetch (e.g. bundle.js -> bundle.js.map)
    const directMapUrl = `${scriptUrl}.map`;
    try {
      const mapRes = await fetch(directMapUrl, { cache: 'force-cache' });
      if (mapRes.ok && mapRes.headers.get('content-type')?.includes('json')) {
        const mapJson = await mapRes.json();
        indexSourceMapJson(mapJson, scriptUrl);
        return;
      }
    } catch {}

    // 2. Fetch the script body to inspect sourceMappingURL comment or inline base64 map
    const res = await fetch(scriptUrl, { cache: 'force-cache' });
    if (!res.ok) return;
    const code = await res.text();
    scriptContentCache.set(scriptUrl, code);

    // Also scan imports in Vite ES modules (e.g. from "/src/components/SidebarTree.tsx")
    const importMatches = code.matchAll(/(?:from|import)\s*\(?['"]([^'"]+\.[jt]sx?)['"]\)?/g);
    for (const match of importMatches) {
      const importPath = match[1];
      if (importPath && !importPath.includes('node_modules')) {
        const cleanImp = normalizeSourcePath(importPath);
        const impFile = cleanImp.split(/[\\/]/).pop() || '';
        const impBase = impFile.replace(/\.[a-zA-Z0-9]+$/, '');
        if (impBase) {
          const key = normalizeKey(impBase);
          if (!componentIndex.has(key)) {
            componentIndex.set(key, cleanImp);
          }
          componentIndex.set(impFile.toLowerCase(), cleanImp);
        }
      }
    }

    // Check for inline base64 sourcemap
    const inlineMatch = code.match(/\/\/#\s*sourceMappingURL=data:application\/json;(?:charset=utf-8;)?base64,([A-Za-z0-9+/=]+)/);
    if (inlineMatch && inlineMatch[1]) {
      try {
        const jsonStr = atob(inlineMatch[1]);
        const mapJson = JSON.parse(jsonStr);
        indexSourceMapJson(mapJson, scriptUrl);
        return;
      } catch {}
    }

    // Check for external sourcemap comment
    const commentMatch = code.match(/\/\/#\s*sourceMappingURL=([^\s]+)/);
    if (commentMatch && commentMatch[1]) {
      const mapRelUrl = commentMatch[1].trim();
      if (!mapRelUrl.startsWith('data:')) {
        const resolvedMapUrl = new URL(mapRelUrl, scriptUrl).href;
        const mapRes = await fetch(resolvedMapUrl, { cache: 'force-cache' });
        if (mapRes.ok) {
          const mapJson = await mapRes.json();
          indexSourceMapJson(mapJson, scriptUrl);
        }
      }
    }
  } catch {
    // Fail-safe: ignore network errors for unmappable scripts
  }
}

/**
 * Scans all currently loaded scripts and resources.
 */
export function scanPageResources() {
  // 1. Scan document <script> elements
  const scriptTags = Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]'));
  for (const s of scriptTags) {
    if (s.src) processScriptUrl(s.src);
  }

  // 2. Scan Performance API resources
  if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    for (const r of resources) {
      if (
        r.name &&
        (r.initiatorType === 'script' ||
          r.initiatorType === 'fetch' ||
          r.name.endsWith('.js') ||
          r.name.endsWith('.mjs') ||
          r.name.endsWith('.ts') ||
          r.name.endsWith('.tsx') ||
          r.name.includes('/@fs/'))
      ) {
        processScriptUrl(r.name);
      }
    }
  }
}

/**
 * Initializes the in-browser SourceMap scanner with runtime observers.
 */
export function initSourceMapScanner() {
  if (isInitialized) return;
  isInitialized = true;

  // Run initial scan
  scanPageResources();

  // Run follow-up scans on load and after dynamic imports
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', scanPageResources, { once: true });
    window.addEventListener('load', scanPageResources, { once: true });
  }

  // Observe dynamically appended scripts
  try {
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of Array.from(m.addedNodes)) {
          if (node instanceof HTMLScriptElement && node.src) {
            processScriptUrl(node.src);
          }
        }
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  } catch {}
}

// Cache of loaded script bodies for in-memory AST / class text search
function isValidSourcePath(path: string): boolean {
  if (!path) return false;
  const lower = path.toLowerCase();
  if (lower.includes('/dist/') || lower.includes('/build/') || lower.includes('/assets/')) return false;
  if (lower.endsWith('.bundle.js') || lower.endsWith('-bundle.js') || lower.endsWith('/bundle.js')) return false;
  if (lower.endsWith('.min.js') || lower.endsWith('/vendor.js') || lower.endsWith('/client.js') || lower.endsWith('/main.js')) return false;
  return /\.(?:[jt]sx?|vue|svelte|astro)$/i.test(path);
}

function getComponentStem(name: string): string {
  const clean = name.replace(/^[<>/]+|[<>/]+$/g, '');
  // Convert kebab-case / snake_case to PascalCase
  const pascal = clean.replace(/(^|[-_])([a-z0-9])/g, (_, __, c) => c.toUpperCase());
  // Strip common structural suffixes
  const stripped = pascal.replace(/(?:Body|Header|Footer|Wrapper|Container|Item|List|View|Row|Col|Tree|Card|Panel|Button|Modal|Content|Root)$/, '');
  return stripped.length >= 3 ? stripped : pascal;
}

/**
 * Looks up the real filesystem path for a component name from the in-memory index.
 */
export function lookupComponentDiskPath(componentName: string): string | null {
  if (!componentName) return null;

  // Re-scan if empty
  if (componentIndex.size === 0) {
    scanPageResources();
  }

  const key = normalizeKey(componentName);
  const stem = getComponentStem(componentName);
  const stemKey = normalizeKey(stem);

  // 1. Direct exact match
  const direct = componentIndex.get(key) || componentIndex.get(componentName.toLowerCase());
  if (direct && isValidSourcePath(direct)) return direct;

  // 2. Direct stem match (e.g. SecondarySidebarBody -> SecondarySidebar)
  const stemDirect = componentIndex.get(stemKey) || componentIndex.get(stem.toLowerCase());
  if (stemDirect && isValidSourcePath(stemDirect)) return stemDirect;

  // 3. Stem / Prefix match across indexed keys
  for (const [indexedKey, path] of componentIndex.entries()) {
    if (indexedKey.length > 3 && isValidSourcePath(path)) {
      if (stemKey.startsWith(indexedKey) || indexedKey.startsWith(stemKey) || key.startsWith(indexedKey) || indexedKey.startsWith(key)) {
        return path;
      }
    }
  }

  // 4. Search loaded bundle text for any referenced source component paths
  const cleanTarget = componentName.replace(/^[<>/]+|[<>/]+$/g, '');
  const kebabTarget = cleanTarget.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  for (const [, code] of scriptContentCache.entries()) {
    if (code.includes(cleanTarget) || code.includes(kebabTarget) || code.includes(stem)) {
      // Look for embedded source file references like "/SecondarySidebar.tsx"
      const srcMatch = code.match(new RegExp(`([a-zA-Z0-9_\\-\\/]+\\b${stem}\\.[jt]sx?)`, 'i'));
      if (srcMatch && srcMatch[1]) {
        return normalizeSourcePath(srcMatch[1]);
      }
    }
  }

  // 5. If not found in index, return null so parent component is used
  return null;
}

/**
 * Returns the detected workspace project root, if any.
 */
export function getDetectedProjectRoot(): string | null {
  return detectedProjectRoot;
}

/**
 * Returns all indexed component mappings (for debugging/diagnostics).
 */
export function getAllIndexedComponents(): Record<string, string> {
  const res: Record<string, string> = {};
  componentIndex.forEach((v, k) => {
    res[k] = v;
  });
  return res;
}

/**
 * Finds the line number of a JSX element inside the original source file,
 * using the element's visible text (from sourcemap sourcesContent).
 * Returns null when the file text or text anchor is unavailable.
 */
export function findLineInSource(
  filePath: string,
  text?: string
): number | null {
  // Re-scan if empty
  if (sourceContentIndex.size === 0) {
    scanPageResources();
  }

  const content =
    sourceContentIndex.get(normalizeSourcePath(filePath)) ||
    // Fall back to matching by basename (sourcemap paths can differ in prefix)
    [...sourceContentIndex.entries()].find(
      ([k]) => k.split(/[\\/]/).pop() === filePath.split(/[\\/]/).pop()
    )?.[1];
  if (!content) return null;

  if (!text || !text.trim()) return null;
  const needle = text.trim();
  const lines = content.split('\n');

  // Prefer JSX text context first, then exact match, then truncated match for longer strings
  for (const matcher of [
    (l: string) => l.includes(`>${needle}`),
    (l: string) => needle.length >= 4 && l.includes(needle),
    (l: string) => needle.length > 4 && l.includes(needle.substring(0, needle.length - 2)),
  ]) {
    for (let i = 0; i < lines.length; i++) {
      if (matcher(lines[i])) return i + 1;
    }
  }
  return null;
}

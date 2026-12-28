/**
 * Source locator & Multi-IDE launcher for ViteLens.
 *
 * Supports Antigravity IDE, Cursor, Windsurf, VS Code, JetBrains Suite (WebStorm,
 * IntelliJ, PhpStorm, PyCharm, Rider, GoLand, RubyMine), Zed, and Sublime Text.
 */

export interface SourceInfo {
  fileName?: string;
  lineNumber?: number;
  columnNumber?: number;
  componentName?: string;
  displayString?: string;
  fullPath?: string;
  inferred?: boolean;
}

export type SupportedIDE =
  | 'auto'
  | 'antigravity'
  | 'cursor'
  | 'windsurf'
  | 'vscode'
  | 'vscode-insiders'
  | 'vscodium'
  | 'webstorm'
  | 'intellij'
  | 'phpstorm'
  | 'pycharm'
  | 'rider'
  | 'goland'
  | 'rubymine'
  | 'zed'
  | 'sublime';

export const IDE_LIST: Array<{ id: SupportedIDE; name: string }> = [
  { id: 'auto', name: 'Auto-detect' },
  { id: 'antigravity', name: 'Antigravity IDE' },
  { id: 'cursor', name: 'Cursor' },
  { id: 'windsurf', name: 'Windsurf' },
  { id: 'vscode', name: 'VS Code' },
  { id: 'vscode-insiders', name: 'VS Code Insiders' },
  { id: 'vscodium', name: 'VSCodium' },
  { id: 'webstorm', name: 'WebStorm' },
  { id: 'intellij', name: 'IntelliJ IDEA' },
  { id: 'phpstorm', name: 'PhpStorm' },
  { id: 'pycharm', name: 'PyCharm' },
  { id: 'rider', name: 'Rider' },
  { id: 'goland', name: 'GoLand' },
  { id: 'rubymine', name: 'RubyMine' },
  { id: 'zed', name: 'Zed' },
  { id: 'sublime', name: 'Sublime Text' },
];

export function normalizeSourcePath(rawPath: string): string {
  let p = rawPath.replace(/\\/g, '/');
  // Strip Vite /@fs/ prefix
  if (p.startsWith('/@fs/')) {
    p = p.slice(5);
  } else if (p.startsWith('@fs/')) {
    p = p.slice(4);
  }
  // Strip file:// prefix
  if (p.startsWith('file:///')) {
    p = p.slice(8);
  } else if (p.startsWith('file://')) {
    p = p.slice(7);
  }
  // Strip webpack or vite bundle prefixes
  if (p.startsWith('webpack://')) {
    p = p.slice(10);
  }
  // Strip leading slash on Windows (e.g. /C:/Dev/... -> C:/Dev/...)
  if (/^\/[a-zA-Z]:\//.test(p)) {
    p = p.slice(1);
  }
  return p;
}

export function isAbsolutePath(p: string): boolean {
  if (!p) return false;
  const clean = normalizeSourcePath(p);
  // Windows absolute path: C:/folder/... or D:/folder/... or \\server\share\...
  if (/^[a-zA-Z]:[\\/]/.test(clean) || clean.startsWith('\\\\')) {
    // Must contain at least one folder beyond root drive (e.g. C:/Dev/...)
    return clean.split(/[\\/]/).filter(Boolean).length >= 2;
  }
  // Unix absolute path: /Users/..., /home/..., /var/..., etc. (must have at least 2 segments)
  if (clean.startsWith('/')) {
    const segments = clean.split('/').filter(Boolean);
    return segments.length >= 2 && ['Users', 'home', 'var', 'opt', 'usr', 'app', 'workspace', 'tmp'].includes(segments[0]);
  }
  return false;
}

function isCleanComponentName(name?: string): boolean {
  if (!name) return false;
  if (name.length <= 2) return false;
  if (['Anonymous', 'fn', 'element', 'Component', 'div', 'span', 'Root', 'StrictMode', 'Suspense', 'Fragment'].includes(name)) return false;
  return true;
}

function inferNameFromElement(el: HTMLElement): string | undefined {
  const classList = Array.from(el.classList).filter((c) => !c.startsWith('css-') && c.length > 2);
  for (const c of classList) {
    if (!['div', 'span', 'flex', 'grid', 'relative', 'absolute', 'fixed', 'hidden', 'block'].includes(c)) {
      return c
        .split(/[-_]/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join('');
    }
  }
  if (el.id && el.id.length > 2) {
    return el.id
      .split(/[-_]/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join('');
  }
  const parent = el.parentElement;
  if (parent && parent !== document.body && parent.id !== 'root' && parent.id !== 'app' && parent.id !== '__next') {
    return inferNameFromElement(parent);
  }
  return undefined;
}

/**
 * Traverses React Fiber internals (like LocatorJS) to find `_debugSource` and component name.
 */
function walkFiberForSource(fiber: any): SourceInfo | null {
  let curr = fiber;
  let componentName: string | undefined;
  let source: { fileName?: string; lineNumber?: number; columnNumber?: number } | undefined;

  let depth = 0;
  while (curr && depth < 60) {
    // 1. Extract component name from type, elementType, or render/type wrappers
    if (!componentName) {
      const type = curr.type || curr.elementType;
      const rawName =
        (typeof type === 'function' ? type.displayName || type.name : null) ||
        (typeof type === 'object' && type !== null
          ? type.displayName ||
            type.name ||
            type.render?.displayName ||
            type.render?.name ||
            type.type?.displayName ||
            type.type?.name
          : null);
      if (isCleanComponentName(rawName)) {
        componentName = rawName;
      }
    }

    // 2. Extract _debugSource (React 17/18/19)
    if (!source) {
      if (curr._debugSource) {
        source = curr._debugSource;
      } else if (curr._debugOwner?._debugSource) {
        source = curr._debugOwner._debugSource;
      } else if (Array.isArray(curr._debugInfo)) {
        for (const info of curr._debugInfo) {
          if (info?.fileName) {
            source = {
              fileName: info.fileName,
              lineNumber: info.lineNumber || 1,
              columnNumber: info.columnNumber || 1,
            };
            break;
          }
        }
      }
    }

    // If both found and source has fileName, we're done
    if (componentName && source?.fileName) {
      break;
    }

    // Walk up the component hierarchy (return chain keeps owning component)
    curr = curr.return || curr._debugOwner;
    depth++;
  }

  if (source || componentName) {
    const rawFile = source?.fileName;
    const cleanFile = rawFile ? normalizeSourcePath(rawFile) : undefined;
    const lineNumber = source?.lineNumber || 1;
    const columnNumber = source?.columnNumber || 1;

    let displayString = componentName ? `<${componentName} />` : '';
    if (cleanFile) {
      const shortFile = cleanFile.split(/[\\/]/).slice(-2).join('/');
      displayString = componentName
        ? `<${componentName} /> (${shortFile}:${lineNumber})`
        : `${shortFile}:${lineNumber}`;
    }

    return {
      fileName: cleanFile,
      lineNumber,
      columnNumber,
      componentName,
      displayString: displayString || undefined,
      fullPath: cleanFile ? `${cleanFile}:${lineNumber}:${columnNumber}` : undefined,
    };
  }

  return null;
}


/**
 * Nearest real React function/class component that rendered this element.
 * Walks the fiber `return` chain (not _debugOwner, which jumps to the
 * component that created the element and can skip the owning component).
 */
export function getReactComponentName(el: HTMLElement): string | undefined {
  try {
    let domNode: HTMLElement | null = el;
    let fiber: any = null;
    while (domNode && domNode !== document.body && !fiber) {
      const fiberKey = Object.keys(domNode).find(
        (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
      );
      if (fiberKey) fiber = (domNode as unknown as Record<string, any>)[fiberKey];
      if (!fiber) domNode = domNode.parentElement;
    }
    let curr = fiber;
    let depth = 0;
    while (curr && depth < 80) {
      const type = curr.type || curr.elementType;
      const rawName =
        (typeof type === 'function' ? type.displayName || type.name : null) ||
        (typeof type === 'object' && type !== null
          ? type.displayName || type.name || type.render?.displayName || type.render?.name || type.type?.displayName || type.type?.name
          : null);
      if (isCleanComponentName(rawName)) return rawName;
      curr = curr.return;
      depth++;
    }
  } catch {}
  return undefined;
}

function componentNameFromFile(fileName: string): string | undefined {
  const base = fileName.split(/[\\/]/).pop()?.replace(/\.[a-zA-Z0-9]+$/, '');
  if (!base || ['index', 'main', 'app', 'page', 'layout', 'root'].includes(base.toLowerCase())) return undefined;
  if (!/^[A-Z][A-Za-z0-9]*$/.test(base)) return undefined;
  return base;
}

/**
 * Extracts source code location from element attributes or React Fiber.
 */
export function getElementSourceInfo(el: HTMLElement): SourceInfo | null {
  // 1. Direct data attributes (ViteLens, Babel JSX Source, and custom component source attributes)
  const directLoc =
    el.getAttribute('data-lens-source') ||
    el.getAttribute('data-source-loc') ||
    el.getAttribute('data-component-path') ||
    el.getAttribute('data-component-file') ||
    el.getAttribute('data-loc') ||
    el.getAttribute('data-source') ||
    (el.closest('[data-lens-source]') as HTMLElement)?.getAttribute('data-lens-source') ||
    (el.closest('[data-source-loc]') as HTMLElement)?.getAttribute('data-source-loc') ||
    (el.closest('[data-component-path]') as HTMLElement)?.getAttribute('data-component-path') ||
    (el.closest('[data-loc]') as HTMLElement)?.getAttribute('data-loc');

  if (directLoc) {
    const match = directLoc.match(/^(.*?)(?::(\d+))?(?::(\d+))?$/);
    if (match) {
      const [, rawFileName, line, col] = match;
      const fileName = normalizeSourcePath(rawFileName);
      const rawComp = getReactComponentName(el) || componentNameFromFile(fileName) || el.dataset.component || inferNameFromElement(el);
      const componentName = isCleanComponentName(rawComp) ? rawComp : undefined;
      const shortFile = fileName.split(/[\\/]/).slice(-2).join('/');
      const lineNum = line ? parseInt(line, 10) : 1;
      const colNum = col ? parseInt(col, 10) : 1;
      return {
        fileName,
        lineNumber: lineNum,
        columnNumber: colNum,
        componentName,
        displayString: componentName
          ? `<${componentName} /> (${shortFile}:${lineNum})`
          : `${shortFile}:${lineNum}`,
        fullPath: `${fileName}:${lineNum}:${colNum}`,
      };
    }
  }

  // 2. React DevTools Global Hook renderers (LocatorJS architecture)
  try {
    const hook = (window as any).__REACT_DEVTOOLS_GLOBAL_HOOK__;
    if (hook?.renderers) {
      const renderersValues = hook.renderers.values();
      for (const renderer of Array.from(renderersValues) as any[]) {
        if (renderer.findFiberByHostInstance) {
          const fiber = renderer.findFiberByHostInstance(el);
          if (fiber) {
            const found = walkFiberForSource(fiber);
            if (found) return found;
          }
        }
      }
    }
  } catch {
    // Fail-safe
  }

  // 3. Direct React Fiber property on DOM node (walk up DOM if clicking internal svg/span/div)
  try {
    let domNode: HTMLElement | null = el;
    let domDepth = 0;
    while (domNode && domNode !== document.body && domDepth < 10) {
      const keys = Object.keys(domNode);
      const fiberKey = keys.find(
        (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
      );
      if (fiberKey) {
        const fiber = (domNode as unknown as Record<string, any>)[fiberKey];
        if (fiber) {
          const found = walkFiberForSource(fiber);
          if (found) return found;
        }
      }
      domNode = domNode.parentElement;
      domDepth++;
    }
  } catch {
    // Fail-safe
  }

  // 4. Vue 3 & Vue 2 component instances
  try {
    const vueComp =
      (el as any).__vueParentComponent ||
      (el as any)._vnode?.component ||
      (el as any).__vue__;

    if (vueComp) {
      const type = vueComp.type || vueComp.$options;
      const rawFile = type?.__file || type?.__source?.fileName;
      const componentName =
        type?.name || type?.__name || vueComp.name || inferNameFromElement(el);
      const cleanFile = rawFile ? normalizeSourcePath(rawFile) : undefined;
      const shortFile = cleanFile ? cleanFile.split(/[\\/]/).slice(-2).join('/') : undefined;

      return {
        fileName: cleanFile,
        lineNumber: 1,
        columnNumber: 1,
        componentName,
        displayString: componentName
          ? `<${componentName} />${shortFile ? ` (${shortFile}:1)` : ''}`
          : shortFile,
        fullPath: cleanFile ? `${cleanFile}:1:1` : undefined,
      };
    }
  } catch {
    // Fail-safe
  }

  // 5. Svelte component instances
  try {
    const svelteMeta = (el as any).__svelte_meta?.loc;
    if (svelteMeta?.file) {
      const cleanFile = normalizeSourcePath(svelteMeta.file);
      const line = svelteMeta.line ? parseInt(svelteMeta.line, 10) : 1;
      const col = svelteMeta.char ? parseInt(svelteMeta.char, 10) : 1;
      const shortFile = cleanFile.split(/[\\/]/).slice(-2).join('/');
      const compName = cleanFile.split(/[\\/]/).pop()?.replace(/\.svelte$/, '');

      return {
        fileName: cleanFile,
        lineNumber: line,
        columnNumber: col,
        componentName: compName,
        displayString: compName
          ? `<${compName} /> (${shortFile}:${line})`
          : `${shortFile}:${line}`,
        fullPath: `${cleanFile}:${line}:${col}`,
      };
    }
  } catch {
    // Fail-safe
  }

  // 6. Inferred component name fallback
  const inferred = inferNameFromElement(el);
  if (inferred) {
    return {
      componentName: inferred,
      displayString: `<${inferred} />`,
      inferred: true,
    };
  }

  return null;
}

export interface BreadcrumbItem {
  id: string;
  name: string;
  isComponent: boolean;
  element?: HTMLElement | null;
  fileName?: string;
  lineNumber?: number;
  columnNumber?: number;
  inferred?: boolean;
}

/**
 * Traverses React Fiber, Vue, or DOM ancestry to build an ordered component breadcrumb trail.
 * Returns: [<App />, <SecondarySidebar />, <SidebarTree />, div.tree-project-header]
 */
export function getComponentHierarchy(el: HTMLElement): BreadcrumbItem[] {
  if (!el || typeof document === 'undefined') return [];

  const items: BreadcrumbItem[] = [];
  const seenComponents = new Set<string>();

  // 1. Leaf DOM element description
  const tagName = el.tagName.toLowerCase();
  const classList = Array.from(el.classList).filter((c) => !c.startsWith('css-') && c.length > 2);
  const leafName = el.id ? `${tagName}#${el.id}` : classList.length > 0 ? `${tagName}.${classList[0]}` : tagName;
  const leafItem: BreadcrumbItem = {
    id: `leaf-${Date.now()}`,
    name: leafName,
    isComponent: false,
    element: el,
  };

  // 2. React Fiber Ancestor Extraction
  try {
    let domNode: HTMLElement | null = el;
    let fiber: any = null;

    while (domNode && domNode !== document.body && !fiber) {
      const keys = Object.keys(domNode);
      const fiberKey = keys.find(
        (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
      );
      if (fiberKey) {
        fiber = (domNode as unknown as Record<string, any>)[fiberKey];
      }
      if (!fiber) domNode = domNode.parentElement;
    }

    if (fiber) {
      let curr = fiber;
      let depth = 0;

      while (curr && depth < 60) {
        const type = curr.type || curr.elementType;
        const rawName =
          (typeof type === 'function' ? type.displayName || type.name : null) ||
          (typeof type === 'object' && type !== null
            ? type.displayName ||
              type.name ||
              type.render?.displayName ||
              type.render?.name ||
              type.type?.displayName ||
              type.type?.name
            : null);

        if (isCleanComponentName(rawName) && !seenComponents.has(rawName)) {
          seenComponents.add(rawName);

          let src = curr._debugSource;
          if (!src && curr._debugOwner?._debugSource) {
            src = curr._debugOwner._debugSource;
          }

          const rawFile = src?.fileName;
          const cleanFile = rawFile ? normalizeSourcePath(rawFile) : undefined;
          const hostNode = curr.stateNode instanceof HTMLElement ? curr.stateNode : domNode;

          items.unshift({
            id: `comp-${rawName}-${depth}`,
            name: rawName,
            isComponent: true,
            element: hostNode,
            fileName: cleanFile,
            lineNumber: src?.lineNumber,
            columnNumber: src?.columnNumber,
          });
        }

        curr = curr.return || curr._debugOwner;
        depth++;
      }
    }
  } catch {}

  // 3. Fallback: if no Fiber components found, build DOM ancestor breadcrumb
  if (items.length === 0) {
    let p: HTMLElement | null = el.parentElement;
    let pDepth = 0;
    while (p && p !== document.body && pDepth < 4) {
      const pTag = p.tagName.toLowerCase();
      const pClasses = Array.from(p.classList).filter((c) => !c.startsWith('css-') && c.length > 2);
      const pName = p.id ? `${pTag}#${p.id}` : pClasses.length > 0 ? `${pTag}.${pClasses[0]}` : pTag;
      if (['header', 'main', 'nav', 'aside', 'section', 'footer', 'form'].includes(pTag) || p.id || pClasses.length > 0) {
        items.unshift({
          id: `dom-${pDepth}`,
          name: pName,
          isComponent: false,
          element: p,
        });
      }
      p = p.parentElement;
      pDepth++;
    }
  }

  items.push(leafItem);
  return items;
}

/**
 * Derives a browser URL protocol for any supported IDE.
 */
export function getIDEProtocolUrl(
  file: string,
  line = 1,
  col = 1,
  ide: SupportedIDE = 'auto'
): string {
  const cleanPath = normalizeSourcePath(file);

  switch (ide) {
    case 'antigravity':
      return `antigravity-ide://file/${cleanPath}:${line}:${col}`;
    case 'cursor':
      return `cursor://file/${cleanPath}:${line}:${col}`;
    case 'windsurf':
      return `windsurf://file/${cleanPath}:${line}:${col}`;
    case 'vscode-insiders':
      return `vscode-insiders://file/${cleanPath}:${line}:${col}`;
    case 'vscodium':
      return `vscodium://file/${cleanPath}:${line}:${col}`;
    case 'webstorm':
      return `webstorm://open?file=${encodeURIComponent(cleanPath)}&line=${line}&column=${col}`;
    case 'intellij':
      return `idea://open?file=${encodeURIComponent(cleanPath)}&line=${line}&column=${col}`;
    case 'phpstorm':
      return `phpstorm://open?file=${encodeURIComponent(cleanPath)}&line=${line}&column=${col}`;
    case 'pycharm':
      return `pycharm://open?file=${encodeURIComponent(cleanPath)}&line=${line}&column=${col}`;
    case 'rider':
      return `rider://open?file=${encodeURIComponent(cleanPath)}&line=${line}&column=${col}`;
    case 'goland':
      return `goland://open?file=${encodeURIComponent(cleanPath)}&line=${line}&column=${col}`;
    case 'rubymine':
      return `rubymine://open?file=${encodeURIComponent(cleanPath)}&line=${line}&column=${col}`;
    case 'zed':
      return `zed://file/${cleanPath}:${line}:${col}`;
    case 'sublime':
      return `subl://open?url=file://${encodeURIComponent(cleanPath)}&line=${line}&column=${col}`;
    case 'vscode':
    case 'auto':
    default:
      return `vscode://file/${cleanPath}:${line}:${col}`;
  }
}

/**
 * Triggers a custom browser protocol (LocatorJS standard uses window.open with _self).
 */
function triggerProtocol(url: string) {
  try {
    const a = document.createElement('a');
    a.setAttribute('data-vite-lens', '');
    a.href = url;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 300);
  } catch {
    try {
      window.open(url, '_self');
    } catch {
      window.location.href = url;
    }
  }
}

declare const __VITE_LENS_PROJECT_ROOT__: string | undefined;

/**
 * Resolves the user-configured project root from storage with multi-layer fallback.
 */
export function getEffectiveProjectRoot(): string | null {
  try {
    const saved = localStorage.getItem('vite_lens_project_root');
    if (saved && saved.trim()) return saved.trim();
  } catch {}

  try {
    const session = sessionStorage.getItem('vite_lens_project_root');
    if (session && session.trim()) return session.trim();
  } catch {}

  try {
    if (typeof __VITE_LENS_PROJECT_ROOT__ !== 'undefined' && __VITE_LENS_PROJECT_ROOT__) {
      return __VITE_LENS_PROJECT_ROOT__;
    }
  } catch {}

  if (typeof window !== 'undefined' && (window as any).__VITE_LENS_PROJECT_ROOT__) {
    return (window as any).__VITE_LENS_PROJECT_ROOT__;
  }

  return null;
}

import { lookupComponentDiskPath, getDetectedProjectRoot } from './sourceMapScanner';

/**
 * Opens a source file in the user's preferred editor.
 */
export function openInEditor(
  source: SourceInfo,
  preferredIDE: SupportedIDE = 'auto'
): { success: boolean; message: string } {
  const rawFile = source.fileName;
  const line = source.lineNumber || 1;
  const col = source.columnNumber || 1;
  const component = source.componentName || '';
  const isInferred = Boolean(source.inferred);
  const ideName = IDE_LIST.find((i) => i.id === preferredIDE)?.name || 'IDE';

  // 1. If we have a verified absolute disk path from runtime/dev server
  const file = rawFile ? normalizeSourcePath(rawFile) : undefined;

  // Send over Vite HMR WebSocket fast path if available
  try {
    if (typeof import.meta !== 'undefined' && (import.meta as any)?.hot) {
      (import.meta as any).hot.send('vite-lens:open', {
        file: file || component,
        line,
        col,
        ide: preferredIDE,
      });
    }
  } catch {}

  if (file && isAbsolutePath(file)) {
    const directProtocolUrl = getIDEProtocolUrl(file, line, col, preferredIDE);
    // Dev-server endpoint first: it launches the editor directly. Firing the
    // vscode:// protocol link as well double-opens the editor and, in
    // Chrome, the external-protocol handoff steals page input (hover and
    // further Alt+Clicks stop working). Protocol is fallback only, for
    // pages without the Vite plugin endpoint (extension/runtime use).
    fetch(
      `/__vite_lens__/open-in-editor?file=${encodeURIComponent(file)}&line=${line}&col=${col}&component=${encodeURIComponent(component)}&ide=${preferredIDE}`
    )
      .then((r) => {
        // Only fall back when the Vite plugin endpoint is absent (404),
        // never when it explicitly rejected the request (e.g. 403).
        if (r.status === 404) triggerProtocol(directProtocolUrl);
      })
      .catch(() => triggerProtocol(directProtocolUrl));

    const short = file.split(/[\\/]/).pop() || file;
    return {
      success: true,
      message: `Opening ${short}:${line} in ${ideName}...`,
    };
  }

  // If file is relative and projectRoot is known:
  if (file) {
    const projectRoot = getEffectiveProjectRoot() || getDetectedProjectRoot();
    if (projectRoot) {
      const cleanRoot = normalizeSourcePath(projectRoot).replace(/\/+$/, '');
      const cleanRel = file.replace(/^\/+/, '');
      const combinedPath = `${cleanRoot}/${cleanRel}`;
      const directProtocolUrl = getIDEProtocolUrl(combinedPath, line, col, preferredIDE);
      triggerProtocol(directProtocolUrl);

      const short = cleanRel.split(/[\\/]/).pop() || cleanRel;
      return {
        success: true,
        message: `Opening ${short}:${line} in ${ideName}...`,
      };
    }
  }

  // 2. In-Browser SourceMap / Resource Resolution: Look up component in indexed source maps & loaded scripts
  const targetLookup = component || file || '';
  const resolvedDiskPath = targetLookup ? lookupComponentDiskPath(targetLookup) : null;
  if (resolvedDiskPath) {
    if (isAbsolutePath(resolvedDiskPath)) {
      const directProtocolUrl = getIDEProtocolUrl(resolvedDiskPath, line, col, preferredIDE);
      triggerProtocol(directProtocolUrl);

      const short = resolvedDiskPath.split(/[\\/]/).pop() || resolvedDiskPath;
      return {
        success: true,
        message: `Opening ${short}:${line} in ${ideName}...`,
      };
    } else {
      // Relative path found in sourcemaps or module graph (e.g. apps/web/src/components/Sidebar.tsx or src/components/Header.tsx)
      const projectRoot = getEffectiveProjectRoot() || getDetectedProjectRoot();
      const cleanRel = resolvedDiskPath.replace(/^\/+/, '');
      const short = cleanRel.split(/[\\/]/).pop() || cleanRel;
      const cleanComp = short.replace(/\.[a-zA-Z0-9]+$/, '');

      // Notify backend dev server to recursively locate file in subfolders
      fetch(
        `/__vite_lens__/open-in-editor?file=${encodeURIComponent(cleanRel)}&component=${encodeURIComponent(cleanComp)}&line=${line}&col=${col}&ide=${preferredIDE}`
      ).catch(() => {});

      // Copy component name to clipboard for immediate Ctrl+P quick open
      navigator.clipboard.writeText(cleanComp).catch(() => {});

      // If project root is available, build absolute path and launch protocol
      if (projectRoot) {
        const cleanRoot = normalizeSourcePath(projectRoot).replace(/\/+$/, '');
        let combinedPath: string;
        if (cleanRel.includes('/')) {
          combinedPath = `${cleanRoot}/${cleanRel}`;
        } else {
          combinedPath = `${cleanRoot}/src/components/${cleanRel}`;
        }
        const directProtocolUrl = getIDEProtocolUrl(combinedPath, line, col, preferredIDE);
        triggerProtocol(directProtocolUrl);

        return {
          success: true,
          message: `Opening ${short}:${line} in ${ideName}...`,
        };
      }

      return {
        success: true,
        message: `Copied "${cleanComp}" (Press Ctrl+P in ${ideName})`,
      };
    }
  }

  // 3. If we have a verified component name (not an inferred CSS class):
  const compName = (component || file || '').replace(/^[<>/]+|[<>/]+$/g, '').replace(/\.[a-zA-Z0-9]+$/, '');
  if (compName && !source.inferred) {
    const diskPath = lookupComponentDiskPath(compName);
    if (diskPath) {
      const directProtocolUrl = getIDEProtocolUrl(diskPath, line, col, preferredIDE);
      triggerProtocol(directProtocolUrl);
      const short = diskPath.split(/[\\/]/).pop() || diskPath;
      return {
        success: true,
        message: `Opening ${short}:${line} in ${ideName}...`,
      };
    }
  }

  // 4. Inferred from CSS class or tag name (e.g. tree-session, flex, btn) — DO NOT open fake .tsx!
  // Instead, copy selector to clipboard so user can search with Ctrl+Shift+F in IDE.
  const targetToCopy = component
    ? component.replace(/^[<>/]+|[<>/]+$/g, '')
    : file || 'element';
  navigator.clipboard.writeText(targetToCopy).catch(() => {});

  return {
    success: true,
    message: `Copied "${targetToCopy}" (Press Ctrl+Shift+F in ${ideName})`,
  };
}

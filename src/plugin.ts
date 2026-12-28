import type { Plugin, HtmlTagDescriptor } from 'vite';
import { readFileSync, existsSync, readdirSync, statSync, realpathSync } from 'fs';
import { resolve, dirname, normalize, relative, isAbsolute, sep, delimiter } from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));

export type SupportedIDE =
  | 'auto'
  | 'antigravity'
  | 'cursor'
  | 'windsurf'
  | 'devin'
  | 'devin-desktop'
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

export interface ViteLensOptions {
  allowedHosts?: string[];
  editor?: SupportedIDE;
  disabled?: boolean;
}

const DEFAULT_SAFE_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]'];

function findFileInProject(root: string, fileName: string): string | null {
  // Prevent path traversal attacks
  const cleanTarget = fileName.replace(/^[/\\]+/, '').replace(/\.\.[/\\]/g, '');
  const direct = resolve(root, cleanTarget);
  try {
    if (existsSync(direct) && statSync(direct).isFile()) return direct;
  } catch {}

  const baseName = cleanTarget.split(/[\\/]/).pop() || cleanTarget;
  const baseNoExt = baseName.replace(/\.[a-zA-Z0-9]+$/, '');
  const candidateExtensions = ['.tsx', '.jsx', '.ts', '.js', '.vue', '.svelte'];

  const ignoredDirs = new Set([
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
  ]);

  function search(dir: string, depth = 0): string | null {
    if (depth > 7) return null;
    try {
      const entries = readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory()) {
          if (!ignoredDirs.has(entry.name) && !entry.name.startsWith('.')) {
            const res = search(resolve(dir, entry.name), depth + 1);
            if (res) return res;
          }
        } else if (entry.isFile()) {
          if (entry.name === baseName || entry.name.toLowerCase() === baseName.toLowerCase()) {
            return resolve(dir, entry.name);
          }
          if (
            candidateExtensions.some(
              (ext) =>
                entry.name === `${baseNoExt}${ext}` ||
                entry.name.toLowerCase() === `${baseNoExt.toLowerCase()}${ext}`
            )
          ) {
            return resolve(dir, entry.name);
          }
        }
      }
    } catch {}
    return null;
  }

  return search(root);
}

/**
 * Safely launches editor using child_process.spawn with argument arrays.
 * Shell injection is impossible because shell: false and arguments are passed as discrete strings.
 */
function launchInEditor(filePath: string, line = 1, col = 1, preferredEditor: SupportedIDE = 'auto') {
  // Strict sanitization
  const safePath = normalize(filePath.replace(/["'`$\\]/g, (c) => (c === '\\' ? '/' : '')));
  const safeLine = Math.max(1, Number.isInteger(line) ? line : 1);
  const safeCol = Math.max(1, Number.isInteger(col) ? col : 1);
  const target = `${safePath}:${safeLine}:${safeCol}`;

  let bin = 'code';
  let args: string[] = ['-g', target];

  switch (preferredEditor) {
    case 'antigravity': {
      const localAppData = process.env.LOCALAPPDATA || '';
      const agyExe = resolve(localAppData, 'Programs/Antigravity IDE/Antigravity IDE.exe');
      const agyCli = resolve(localAppData, 'Programs/Antigravity IDE/resources/app/out/cli.js');
      if (existsSync(agyExe) && existsSync(agyCli)) {
        spawn(agyExe, [agyCli, '-g', target], {
          env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', VSCODE_DEV: '' },
          windowsHide: true,
          stdio: 'ignore',
        });
        return;
      }
      bin = 'antigravity-ide';
      args = ['-g', target];
      break;
    }
    case 'cursor':
      bin = 'cursor';
      args = ['-g', target];
      break;
    case 'windsurf':
    case 'devin':
    case 'devin-desktop':
      // Windsurf was renamed Devin Desktop; try the requested name first,
      // then fall back to the other binary (see fallbackBins below).
      bin = preferredEditor === 'windsurf' ? 'windsurf' : 'devin-desktop';
      args = ['-g', target];
      break;
    case 'vscode-insiders':
      bin = 'code-insiders';
      args = ['-g', target];
      break;
    case 'vscodium':
      bin = 'codium';
      args = ['-g', target];
      break;
    case 'webstorm':
      bin = 'webstorm';
      args = ['--line', String(safeLine), '--column', String(safeCol), safePath];
      break;
    case 'intellij':
      bin = 'idea';
      args = ['--line', String(safeLine), '--column', String(safeCol), safePath];
      break;
    case 'phpstorm':
      bin = 'phpstorm';
      args = ['--line', String(safeLine), '--column', String(safeCol), safePath];
      break;
    case 'pycharm':
      bin = 'pycharm';
      args = ['--line', String(safeLine), '--column', String(safeCol), safePath];
      break;
    case 'rider':
      bin = 'rider';
      args = ['--line', String(safeLine), '--column', String(safeCol), safePath];
      break;
    case 'goland':
      bin = 'goland';
      args = ['--line', String(safeLine), '--column', String(safeCol), safePath];
      break;
    case 'rubymine':
      bin = 'rubymine';
      args = ['--line', String(safeLine), '--column', String(safeCol), safePath];
      break;
    case 'zed':
      bin = 'zed';
      args = [target];
      break;
    case 'sublime':
      bin = 'subl';
      args = [target];
      break;
    case 'vscode':
    case 'auto':
    default:
      bin = 'code';
      args = ['-g', target];
      break;
  }

  // Windows binary resolution: try with .cmd on Windows
  const isWin = process.platform === 'win32';
  const binName = (b: string) =>
    isWin && b !== 'webstorm' && b !== 'idea' ? `${b}.cmd` : b;

  const findOnPath = (cmd: string): string | null => {
    const pathEnv = process.env.PATH || '';
    for (const dir of pathEnv.split(delimiter)) {
      if (!dir) continue;
      const candidate = resolve(dir, cmd);
      if (existsSync(candidate)) return candidate;
    }
    return null;
  };

  // Fallback chain if the primary binary is not installed.
  // Windsurf <-> Devin Desktop (renamed product, both names in the wild).
  const fallbackBins: string[] =
    preferredEditor === 'windsurf'
      ? ['devin-desktop']
      : preferredEditor === 'devin' || preferredEditor === 'devin-desktop'
        ? ['windsurf']
        : preferredEditor === 'auto'
          ? ['cursor']
          : [];

  const winArg = (a: string) => `"${a.replace(/["\r\n]/g, '')}"`;

  const tryLaunch = (bins: string[]) => {
    if (bins.length === 0) return;
    const cmd = binName(bins[0]);
    try {
      let child;
      if (isWin && cmd.toLowerCase().endsWith('.cmd')) {
        // Node >=18.20/20.12/22+ throws EINVAL when spawning .cmd with shell:false (CVE-2024-27980).
        // Verify it exists on PATH first so missing binaries advance to fallbackBins.
        const fullCmd = findOnPath(cmd);
        if (!fullCmd) {
          tryLaunch(bins.slice(1));
          return;
        }
        const comSpec = process.env.ComSpec || 'cmd.exe';
        child = spawn(
          comSpec,
          ['/d', '/s', '/c', `"${winArg(fullCmd)} ${args.map(winArg).join(' ')}"`],
          {
            shell: false,
            windowsHide: true,
            windowsVerbatimArguments: true,
            stdio: 'ignore',
          }
        );
      } else {
        child = spawn(cmd, args, {
          shell: false,
          windowsHide: true,
          stdio: 'ignore',
        });
      }
      child.on('error', () => tryLaunch(bins.slice(1)));
    } catch {
      tryLaunch(bins.slice(1));
    }
  };
  tryLaunch([bin, ...fallbackBins]);
}


const KNOWN_EDITORS: SupportedIDE[] = [
  'auto', 'antigravity', 'cursor', 'windsurf', 'devin', 'devin-desktop',
  'vscode', 'vscode-insiders', 'vscodium', 'webstorm', 'intellij',
  'phpstorm', 'pycharm', 'rider', 'goland', 'rubymine', 'zed', 'sublime',
];

function sanitizeEditor(value: unknown, fallback: SupportedIDE): SupportedIDE {
  return typeof value === 'string' && (KNOWN_EDITORS as string[]).includes(value)
    ? (value as SupportedIDE)
    : fallback;
}

function hostnameOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value.includes('://') ? value : `http://${value}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Endpoint guard: the Host header must be a safe (localhost) host, and when
 * the browser sends Origin/Referer those must be safe too. This stops other
 * websites / local pages from driving the editor endpoints (DNS-rebinding
 * and cross-origin drive-by protection).
 */
function isSafeRequest(
  req: { headers: Record<string, string | string[] | undefined> },
  safeHosts: string[]
): boolean {
  const isSafeHost = (h: string | null) =>
    h !== null &&
    (safeHosts.includes(h) || h.endsWith('.local') || h.endsWith('.localhost'));
  const host = hostnameOf(req.headers.host as string | undefined);
  if (!isSafeHost(host)) return false;
  for (const header of ['origin', 'referer'] as const) {
    const value = req.headers[header] as string | undefined;
    if (value && !isSafeHost(hostnameOf(value))) return false;
  }
  return true;
}

function isInsideRoot(root: string, target: string): boolean {
  const safeReal = (p: string) => {
    const abs = resolve(p);
    try {
      return existsSync(abs) ? realpathSync(abs) : abs;
    } catch {
      return abs;
    }
  };
  const rel = relative(safeReal(root), safeReal(target));
  return rel === '' || (!rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel));
}

/**
 * Resolve a requested file to an absolute path INSIDE the project root.
 * Explicit absolute or traversal paths outside the root are rejected (null).
 */
function resolveInsideRoot(root: string, targetFile: string): string | null {
  const isAbsTarget = isAbsolute(targetFile) || /^[a-zA-Z]:[\\/]/.test(targetFile);
  const candidate = isAbsTarget ? normalize(targetFile) : resolve(root, targetFile);
  if (isInsideRoot(root, candidate)) {
    if (existsSync(candidate)) return candidate;
  } else {
    return null;
  }
  const found = findFileInProject(root, targetFile);
  if (found && isInsideRoot(root, found)) return found;
  return null;
}


function bootstrapScript(safeHosts: string[]): string {
  return [
    '(function(){',
    `var safe=${JSON.stringify(safeHosts)};`,
    'var h=location.hostname;',
    "if(safe.indexOf(h)===-1&&!h.endsWith('.local')&&!h.endsWith('.localhost'))return;",
    'if(document.querySelector(\'script[src="/__vite_lens__/inspector.js"]\'))return;',
    "var s=document.createElement('script');",
    "s.src='/__vite_lens__/inspector.js';",
    's.defer=true;',
    'document.head.appendChild(s);',
    '})();',
  ].join('');
}

export function viteLens(options: ViteLensOptions = {}): Plugin {
  const { allowedHosts = [], disabled = false, editor = 'auto' } = options;
  const safeHosts = [...DEFAULT_SAFE_HOSTS, ...allowedHosts];

  const inspectorBundlePath = resolve(__dirname, 'inspector.iife.js');
  let inspectorCode: string | null = null;

  if (existsSync(inspectorBundlePath)) {
    inspectorCode = readFileSync(inspectorBundlePath, 'utf-8');
  }

  return {
    name: 'vite-lens',
    enforce: 'pre',
    // Dev only: never run during `vite build`, so nothing (bootstrap script,
    // source labels, local paths, sourcemaps) can leak into production.
    apply: 'serve',

    config(userConfig, env) {
      if (disabled || env.command !== 'serve') return {};
      const projectRoot = (userConfig.root || process.cwd()).replace(/\\/g, '/');
      return {
        define: {
          '__VITE_LENS_PROJECT_ROOT__': JSON.stringify(projectRoot),
          'window.__VITE_LENS_PROJECT_ROOT__': JSON.stringify(projectRoot),
        },
      };
    },

    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/__vite_lens__/inspector.js') {
          if (!inspectorCode && existsSync(inspectorBundlePath)) {
            inspectorCode = readFileSync(inspectorBundlePath, 'utf-8');
          }
          if (!inspectorCode) {
            res.writeHead(404);
            res.end('// vite-lens: bundle not found');
            return;
          }
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-store');
          res.end(inspectorCode);
          return;
        }

        if (req.url?.startsWith('/__vite_lens__/open-in-editor')) {
          res.setHeader('Content-Type', 'application/json');
          if (!isSafeRequest(req, safeHosts)) {
            res.writeHead(403);
            res.end(JSON.stringify({ success: false, error: 'Forbidden host/origin' }));
            return;
          }
          const urlObj = new URL(req.url, 'http://localhost');
          const file = urlObj.searchParams.get('file');
          const component = urlObj.searchParams.get('component');
          const line = parseInt(urlObj.searchParams.get('line') || '1', 10);
          const col = parseInt(urlObj.searchParams.get('col') || '1', 10);
          const reqEditor = sanitizeEditor(urlObj.searchParams.get('ide'), editor);

          const targetFile = file || (component ? `${component}.tsx` : null);
          const absolutePath = targetFile
            ? resolveInsideRoot(server.config.root, targetFile)
            : null;

          if (!absolutePath) {
            res.writeHead(403);
            res.end(
              JSON.stringify({
                success: false,
                error: 'File is outside the project root or not found',
              })
            );
            return;
          }

          launchInEditor(absolutePath, line, col, reqEditor);
          res.end(JSON.stringify({ success: true, file: absolutePath, line, col, ide: reqEditor }));
          return;
        }

        if (req.url?.startsWith('/__vite_lens__/select-directory')) {
          if (!isSafeRequest(req, safeHosts)) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Forbidden host/origin' }));
            return;
          }
          const isWin = process.platform === 'win32';
          const isMac = process.platform === 'darwin';

          const sendResponse = (dirPath: string | null) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: Boolean(dirPath), path: dirPath, serverRoot: server.config.root }));
          };

          if (isWin) {
            import('child_process').then(({ exec }) => {
              exec(
                'powershell.exe -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = \'Select Project Root Folder for ViteLens\'; if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.SelectedPath }"',
                (err, stdout) => {
                  const picked = stdout?.trim();
                  sendResponse(picked || null);
                }
              );
            });
            return;
          } else if (isMac) {
            import('child_process').then(({ exec }) => {
              exec(
                'osascript -e \'POSIX path of (choose folder with prompt "Select Project Root Folder for ViteLens")\'',
                (err, stdout) => {
                  const picked = stdout?.trim();
                  sendResponse(picked || null);
                }
              );
            });
            return;
          } else {
            sendResponse(server.config.root);
            return;
          }
        }

        next();
      });

      // Register zero-latency Vite HMR WebSocket channel
      if (server.hot) {
        server.hot.on('vite-lens:open', (data: any) => {
          if (data && typeof data.file === 'string') {
            const absolutePath = resolveInsideRoot(server.config.root, data.file);
            if (!absolutePath) return;
            launchInEditor(
              absolutePath,
              data.line || 1,
              data.col || 1,
              sanitizeEditor(data.ide, editor)
            );
          }
        });
      }
    },

    // Hook-level order 'pre' runs before other pre plugins (e.g.
    // @vitejs/plugin-react, whose refresh wrapper prepends lines), so
    // line numbers are taken from the original source regardless of the
    // order plugins are listed in vite.config.
    transform: {
      order: 'pre',
      handler(code, id) {
        if (disabled) return;
        if (
          !id.match(/\.(?:[jt]sx|vue|svelte|astro)(?:\?|$)/) ||
          id.includes('node_modules') ||
          id.includes('?vue&type=style')
        ) {
          return;
        }

        const cleanId = id.replace(/\\/g, '/').split('?')[0];
        const isAstro = cleanId.endsWith('.astro');

        // Astro frontmatter (--- ... ---) is server code, not markup:
        // never label tags inside it.
        let markupStart = 0;
        if (isAstro && code.startsWith('---')) {
          const close = code.indexOf('\n---', 3);
          if (close !== -1) markupStart = code.indexOf('\n', close + 1) + 1;
        }

        const lineOffsets: number[] = [0];
        for (let i = 0; i < code.length; i++) {
          if (code[i] === '\n') lineOffsets.push(i + 1);
        }
        function getLineCol(offset: number): { line: number; col: number } {
          let low = 0;
          let high = lineOffsets.length - 1;
          while (low <= high) {
            const mid = (low + high) >> 1;
            if (lineOffsets[mid] <= offset) low = mid + 1;
            else high = mid - 1;
          }
          return { line: high + 1, col: offset - lineOffsets[high] + 1 };
        }

        // Opening tags only. The lookbehind (not consuming a prefix char)
        // means adjacent tags (<main><h1>) are all matched, and generics
        // (useState<string>) are not, because they follow an identifier.
        // The lookahead requires '>', '/>', or whitespace + an attribute /
        // spread, so comparisons (a < b > c) and self-closing tags
        // (<br/>, <App/>, <input ... />) are handled correctly.
        const tagRe =
          /(?<![/-])<([A-Za-z][\w$-]*(?:\.[A-Za-z][\w$-]*)?)(?=>|\/>|\s+\/>|\s+(?:[A-Za-z_:{@#]|\.\.\.))/g;
        const HTML_TAGS = new Set(
          ('a abbr address area article aside audio b base bdi bdo blockquote body br button ' +
            'canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt ' +
            'em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr ' +
            'html i iframe img input ins kbd label legend li link main map mark menu meta meter nav ' +
            'noscript object ol optgroup option output p picture portal pre progress q rp rt ruby s ' +
            'samp search section select slot small source span strong sub summary sup table tbody td ' +
            'template textarea tfoot th thead time title tr track u ul var video wbr svg path circle ' +
            'rect line polyline polygon ellipse g defs use symbol text').split(' ')
        );

        // Single-pass comment ranges so URLs ("https://...") and globs
        // ("image/*") inside quoted strings never hide real JSX tags.
        const commentRanges: Array<[number, number]> = [];
        let quote: string | null = null;
        for (let i = markupStart; i < code.length; i++) {
          const ch = code[i];
          const next = code[i + 1];
          if (quote) {
            if (ch === '\\') { i++; continue; }
            if (ch === quote || ch === '\n') quote = null;
            continue;
          }
          if (ch === '/' && next === '/') {
            const end = code.indexOf('\n', i + 2);
            const stop = end === -1 ? code.length : end;
            commentRanges.push([i, stop]);
            i = stop;
            continue;
          }
          if (ch === '/' && next === '*') {
            const end = code.indexOf('*/', i + 2);
            const stop = end === -1 ? code.length : end + 2;
            commentRanges.push([i, stop]);
            i = stop - 1;
            continue;
          }
          if (ch === '"' || (ch === "'" && !(/\w/.test(code[i - 1] || '') && /\w/.test(next || '')))) {
            quote = ch;
          }
        }
        const isInComment = (offset: number): boolean => {
          let low = 0;
          let high = commentRanges.length - 1;
          while (low <= high) {
            const mid = (low + high) >> 1;
            const [s, e] = commentRanges[mid];
            if (offset < s) high = mid - 1;
            else if (offset >= e) low = mid + 1;
            else return true;
          }
          return false;
        };

        const tagged = code.replace(tagRe, (match, tag: string, offset: number) => {
          if (offset < markupStart) return match;
          if (
            tag === 'Fragment' ||
            tag === 'React.Fragment' ||
            tag.startsWith('_') ||
            tag === 'template' ||
            tag === 'script' ||
            tag === 'style'
          ) {
            return match;
          }
          // Generics (useState<string>(...)) follow an identifier directly.
          // Real markup can too (text<br />, Hello<App/>), so allow known
          // HTML tags and self-closing tags there, block the rest.
          const prevChar = offset > 0 ? code[offset - 1] : '';
          if (/[\w$-]/.test(prevChar)) {
            const afterTag = code.slice(offset + match.length);
            const selfClosing = /^\s[^>]*\/>/.test(afterTag) || afterTag.startsWith('/>');
            if (!HTML_TAGS.has(tag) && !selfClosing) return match;
            // <Tag>( right after an identifier is a generic call, not JSX.
            if (afterTag.startsWith('>(')) return match;
          }
          if (isInComment(offset)) return match;
          // Already labelled (re-transform / compiled output): leave as-is.
          const tagEnd = code.indexOf('>', offset);
          if (tagEnd !== -1 && code.slice(offset, tagEnd).includes('data-lens-source')) {
            return match;
          }
          const { line, col } = getLineCol(offset);
          return `<${tag} data-lens-source="${cleanId}:${line}:${col}"`;
        });

        if (!isAstro || !tagged.includes('</body>')) {
          return { code: tagged, map: null };
        }

        // Astro does not run transformIndexHtml for pages, so inject the
        // inspector bootstrap only into document/layout files that have </body>.
        const bootstrap = `<script is:inline data-vite-lens-bootstrap>${bootstrapScript(safeHosts)}</script>`;
        return { code: tagged.replace('</body>', `${bootstrap}</body>`), map: null };
      },
    },

    transformIndexHtml(): HtmlTagDescriptor[] {
      if (disabled) return [];
      return [
        {
          tag: 'script',
          attrs: { type: 'text/javascript', 'data-vite-lens-bootstrap': '' },
          children: bootstrapScript(safeHosts),
          injectTo: 'body',
        },
      ];
    },
  };
}

function serverRootClean(id: string): string {
  const parts = id.split(/[\\/]src[\\/]/);
  return parts.length > 1 ? parts[0] : '';
}

export default viteLens;

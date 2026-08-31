import type { Plugin, HtmlTagDescriptor } from 'vite';
import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { resolve, dirname, normalize } from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));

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

export interface ViteLensOptions {
  allowedHosts?: string[];
  editor?: SupportedIDE;
  disabled?: boolean;
}

const DEFAULT_SAFE_HOSTS = ['localhost', '127.0.0.1', '::1'];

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
      bin = 'windsurf';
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
  const child = spawn(isWin && bin !== 'webstorm' && bin !== 'idea' ? `${bin}.cmd` : bin, args, {
    shell: false,
    windowsHide: true,
    stdio: 'ignore',
  });

  child.on('error', () => {
    // If specific bin fails in auto mode, try fallback
    if (preferredEditor === 'auto') {
      const fallback = spawn(isWin ? 'cursor.cmd' : 'cursor', ['-g', target], {
        shell: false,
        windowsHide: true,
        stdio: 'ignore',
      });
      fallback.on('error', () => {
        spawn(isWin ? 'code.cmd' : 'code', ['-g', target], {
          shell: false,
          windowsHide: true,
          stdio: 'ignore',
        });
      });
    }
  });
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

    config(userConfig) {
      if (disabled) return {};
      const projectRoot = (userConfig.root || process.cwd()).replace(/\\/g, '/');
      return {
        define: {
          '__VITE_LENS_PROJECT_ROOT__': JSON.stringify(projectRoot),
          'window.__VITE_LENS_PROJECT_ROOT__': JSON.stringify(projectRoot),
        },
        build: {
          sourcemap: userConfig.build?.sourcemap ?? true,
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
          const urlObj = new URL(req.url, 'http://localhost');
          const file = urlObj.searchParams.get('file');
          const component = urlObj.searchParams.get('component');
          const line = parseInt(urlObj.searchParams.get('line') || '1', 10);
          const col = parseInt(urlObj.searchParams.get('col') || '1', 10);
          const reqEditor = (urlObj.searchParams.get('ide') as SupportedIDE) || editor;

          const targetFile = file || (component ? `${component}.tsx` : null);

          if (targetFile) {
            let absolutePath =
              targetFile.startsWith('/') || targetFile.includes(':')
                ? targetFile
                : resolve(server.config.root, targetFile);

            if (!existsSync(absolutePath)) {
              const found = findFileInProject(server.config.root, targetFile);
              if (found) absolutePath = found;
            }

            launchInEditor(absolutePath, line, col, reqEditor);
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: true, file: absolutePath, line, col, ide: reqEditor }));
            return;
          }
        }

        if (req.url?.startsWith('/__vite_lens__/select-directory')) {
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
          if (data && data.file) {
            let absolutePath =
              data.file.startsWith('/') || data.file.includes(':')
                ? data.file
                : resolve(server.config.root, data.file);

            if (!existsSync(absolutePath)) {
              const found = findFileInProject(server.config.root, data.file);
              if (found) absolutePath = found;
            }

            launchInEditor(absolutePath, data.line || 1, data.col || 1, data.ide || editor);
          }
        });
      }
    },

    transform(code, id) {
      if (disabled) return;
      if (!id.match(/\.(?:[jt]sx|vue|svelte|astro)$/) || id.includes('node_modules') || id.includes('?vue&type=style')) {
        return;
      }

      const cleanId = id.replace(/\\/g, '/').split('?')[0];

      // Fast binary search line offsets for exact line and column calculation
      const lineOffsets: number[] = [0];
      for (let i = 0; i < code.length; i++) {
        if (code[i] === '\n') {
          lineOffsets.push(i + 1);
        }
      }

      function getLineCol(offset: number): { line: number; col: number } {
        let low = 0;
        let high = lineOffsets.length - 1;
        while (low <= high) {
          const mid = (low + high) >> 1;
          if (lineOffsets[mid] <= offset) {
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }
        const line = high + 1;
        const col = offset - lineOffsets[high] + 1;
        return { line, col };
      }

      const tagged = code.replace(
        /(^|[^/\\a-zA-Z0-9_$-])<([a-zA-Z0-9_$-]+)(\s+|>)/g,
        (match, prefix, tag, rest, offset) => {
          if (
            prefix === '/' ||
            prefix === '\\' ||
            tag.startsWith('Fragment') ||
            tag.startsWith('React.Fragment') ||
            tag.startsWith('_') ||
            tag === 'template' ||
            tag === 'script' ||
            tag === 'style'
          ) {
            return match;
          }

          // Check if on a line with single-line comment before tag
          const lineStart = code.lastIndexOf('\n', offset);
          const currentLine = code.slice(lineStart === -1 ? 0 : lineStart, offset);
          if (currentLine.includes('//')) {
            return match;
          }

          const { line, col } = getLineCol(offset + prefix.length);
          return `${prefix}<${tag} data-lens-source="${cleanId}:${line}:${col}"${rest}`;
        }
      );

      return {
        code: tagged,
        map: null,
      };
    },

    transformIndexHtml(): HtmlTagDescriptor[] {
      if (disabled) return [];

      const safeHostsJson = JSON.stringify(safeHosts);
      const bootstrap = [
        '(function(){',
        `var safe=${safeHostsJson};`,
        'var h=location.hostname;',
        "if(safe.indexOf(h)===-1&&!h.endsWith('.local')&&!h.endsWith('.localhost'))return;",
        "var s=document.createElement('script');",
        "s.src='/__vite_lens__/inspector.js';",
        's.defer=true;',
        'document.head.appendChild(s);',
        '})();',
      ].join('');

      return [
        {
          tag: 'script',
          attrs: { type: 'text/javascript', 'data-vite-lens-bootstrap': '' },
          children: bootstrap,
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

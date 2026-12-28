/**
 * ViteLens — Portable Dev Inspector, Click-to-IDE & UI Journey Recorder.
 * Clean, Sharp Solid Design (Zero Blur / Zero Glow) with Full Interactivity.
 */

import React, { useEffect, useState, useRef } from 'react';
import {
  isRecordableElement,
  getAllNavigableElements,
  getElementsInReadingOrder,
  getParentContainer,
  getElementsInContainer,
  getElementBelow,
  getElementAbove,
  LENS_ATTR,
} from './geometry';
import { getElementPath } from './pathBuilder';
import {
  getElementSourceInfo,
  openInEditor,
  getEffectiveProjectRoot,
  getComponentHierarchy,
  SourceInfo,
  SupportedIDE,
  IDE_LIST,
} from './sourceLocator';
import { ComponentBreadcrumb, BreadcrumbItem } from './ComponentBreadcrumb';
import { initSourceMapScanner, lookupComponentDiskPath, findLineInSource } from './sourceMapScanner';
import {
  RecordedStep,
  exportToPlaywright,
  exportToCypress,
  exportToAIPrompt,
  exportToJSON,
} from './exporters';

interface Highlight {
  el: HTMLElement;
  path: string;
  rect: DOMRect;
  source?: SourceInfo | null;
  text?: string;
}

export type ThemeMode = 'system' | 'light' | 'dark';

/**
 * Resolves the best copyable path for a selected element: a real source file
 * path when known, otherwise falling back to the DOM selector.
 */
function getCopyTarget(i: Highlight): string {
  if (i.source?.fullPath) return i.source.fullPath;
  if (i.source?.fileName) return `${i.source.fileName}:${i.source.lineNumber || 1}`;
  // Only trust component names from a real source (fiber/Vue/Svelte);
  // class-inferred names like "MinW0" are noise — keep the DOM selector instead.
  const comp = i.source?.componentName;
  if (comp && !i.source?.inferred) {
    const resolved = lookupComponentDiskPath(comp);
    if (resolved) {
      // React 19 fibers carry no _debugSource, so derive the line from the
      // element's visible text inside the original file (sourcemap content).
      const line = findLineInSource(resolved, i.text);
      return `${resolved}:${line || 1}`;
    }
  }
  // No resolvable file: the DOM selector is the only honest output.
  return i.path;
}

// ── Micro SVG Icons (Zero Emoji / Precision Vector) ─────────────────────────
const IconLens = ({ size = 22, color = '#60a5fa' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="64" cy="64" r="34" stroke={color} strokeWidth="6.5" />
    <line x1="64" y1="20" x2="64" y2="28" stroke={color} strokeWidth="4" strokeLinecap="round" />
    <line x1="64" y1="100" x2="64" y2="108" stroke={color} strokeWidth="4" strokeLinecap="round" />
    <line x1="20" y1="64" x2="28" y2="64" stroke={color} strokeWidth="4" strokeLinecap="round" />
    <line x1="100" y1="64" x2="108" y2="64" stroke={color} strokeWidth="4" strokeLinecap="round" />
    <circle cx="64" cy="64" r="11" fill={color} />
  </svg>
);

const IconPlaywright = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="5 3 19 12 5 21 5 3" />
  </svg>
);

const IconCypress = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v10M8 10l4-3 4 3" />
  </svg>
);

const IconSparkles = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
  </svg>
);

const IconCode = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="16 18 22 12 16 6" />
    <polyline points="8 6 2 12 8 18" />
  </svg>
);

const IconJSON = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M7 4a3 3 0 0 0-3 3v2a2 2 0 0 1-2 2 2 2 0 0 1 2 2v2a3 3 0 0 0 3 3M17 4a3 3 0 0 1 3 3v2a2 2 0 0 0 2 2 2 2 0 0 0-2 2v2a3 3 0 0 1-3 3" />
  </svg>
);

const IconTrash = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

const IconCopy = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const IconClose = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const IconFolder = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
  </svg>
);

const IconMonitor = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
    <line x1="8" y1="21" x2="16" y2="21" />
    <line x1="12" y1="17" x2="12" y2="21" />
  </svg>
);

const IconSun = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="5" />
    <line x1="12" y1="1" x2="12" y2="3" />
    <line x1="12" y1="21" x2="12" y2="23" />
    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
    <line x1="1" y1="12" x2="3" y2="12" />
    <line x1="21" y1="12" x2="23" y2="12" />
    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
  </svg>
);

const IconMoon = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
);

function detectWebpageIsDark(): boolean {
  try {
    // 1. Primary: OS / System-level theme preference (1:1 parity with popup)
    if (window.matchMedia) {
      const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
      if (mqDark.matches) return true;
      const mqLight = window.matchMedia('(prefers-color-scheme: light)');
      if (mqLight.matches) return false;
    }

    // 2. Explicit DOM attributes
    const html = document.documentElement;
    const body = document.body;
    if (
      html.classList.contains('dark') ||
      body?.classList.contains('dark') ||
      html.getAttribute('data-theme') === 'dark' ||
      body?.getAttribute('data-theme') === 'dark' ||
      html.getAttribute('data-mode') === 'dark'
    ) {
      return true;
    }
    if (
      html.classList.contains('light') ||
      body?.classList.contains('light') ||
      html.getAttribute('data-theme') === 'light' ||
      body?.getAttribute('data-theme') === 'light' ||
      html.getAttribute('data-mode') === 'light'
    ) {
      return false;
    }
  } catch {
    // Fail-safe
  }
  return true;
}

export default function ViteLens() {
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [hoveredEl, setHoveredEl] = useState<HTMLElement | null>(null);
  const [multiSelect, setMultiSelect] = useState<Highlight[]>([]);
  const [keyboardSelected, setKeyboardSelected] = useState<Highlight | null>(null);
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    text: string;
    source?: SourceInfo | null;
    breadcrumbItems?: BreadcrumbItem[];
  } | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [navigationHistory, setNavigationHistory] = useState<RecordedStep[]>([]);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  // IDE preference with localStorage persistence
  const [preferredIDE, setPreferredIDE] = useState<SupportedIDE>(() => {
    return (localStorage.getItem('vite_lens_ide') as SupportedIDE) || 'auto';
  });

  // Theme support: 'system' | 'light' | 'dark'
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    return (localStorage.getItem('vite_lens_theme') as ThemeMode) || 'system';
  });
  const [pageAutoIsDark, setPageAutoIsDark] = useState<boolean>(() => {
    return detectWebpageIsDark();
  });

  const isDark = themeMode === 'system' ? pageAutoIsDark : themeMode === 'dark';

  // Listen for webpage theme changes, OS changes, storage, and extension messages
  useEffect(() => {
    const updateAutoTheme = () => {
      setPageAutoIsDark(detectWebpageIsDark());
    };

    updateAutoTheme();

    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', updateAutoTheme);
    }

    const observer = new MutationObserver(() => {
      updateAutoTheme();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'data-mode', 'data-color-mode', 'style'],
    });
    if (document.body) {
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ['class', 'data-theme', 'data-mode', 'style'],
      });
    }

    const storageHandler = () => {
      const saved = (localStorage.getItem('vite_lens_theme') as ThemeMode) || 'system';
      setThemeMode(saved);
      if (saved === 'system') updateAutoTheme();
    };
    window.addEventListener('storage', storageHandler);

    const messageHandler = (e: MessageEvent) => {
      if (e.data && e.data.type === 'VITE_LENS_SET_THEME' && e.data.theme) {
        setThemeMode(e.data.theme as ThemeMode);
        localStorage.setItem('vite_lens_theme', e.data.theme);
        if (e.data.theme === 'system') updateAutoTheme();
      }
    };
    window.addEventListener('message', messageHandler);

    return () => {
      observer.disconnect();
      window.removeEventListener('storage', storageHandler);
      window.removeEventListener('message', messageHandler);
    };
  }, []);

  const changeTheme = (newMode: ThemeMode) => {
    setThemeMode(newMode);
    localStorage.setItem('vite_lens_theme', newMode);
    if (newMode === 'system') {
      setPageAutoIsDark(detectWebpageIsDark());
    }
    window.postMessage({ type: 'VITE_LENS_THEME_CHANGED_FROM_PAGE', theme: newMode }, '*');
  };

  const lastSelectedAtRef = useRef<number>(0);
  const multiSelectRef = useRef<Highlight[]>([]);
  const keyboardSelectedRef = useRef<HTMLElement | null>(null);
  const hoveredElRef = useRef<HTMLElement | null>(null);
  const isRecordingRef = useRef<boolean>(false);
  const navigationHistoryRef = useRef<RecordedStep[]>([]);

  const [isInspectorEnabled, setIsInspectorEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vite_lens_inspector_enabled');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const isInspectorEnabledRef = useRef(isInspectorEnabled);
  isInspectorEnabledRef.current = isInspectorEnabled;

  const toggleInspector = (explicitState?: boolean) => {
    const next = explicitState !== undefined ? explicitState : !isInspectorEnabledRef.current;
    setIsInspectorEnabled(next);
    isInspectorEnabledRef.current = next;
    try {
      localStorage.setItem('vite_lens_inspector_enabled', String(next));
    } catch {}
    if (!next) {
      hoveredElRef.current = null;
      setHighlights([]);
      setTooltip(null);
      flashToast('Inspector Paused (Selecting boxes hidden)');
    } else {
      flashToast('Inspector Active (Hover boxes enabled)');
    }
  };

  // AssistiveTouch single unified position
  const [floatingPos, setFloatingPos] = useState<{ x: number; y: number }>(() => {
    try {
      const saved = localStorage.getItem('vite_lens_pos_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          return { x: parsed.x, y: parsed.y };
        }
      }
    } catch {}
    // Default bottom-right so the bubble/panel never covers top-left app
    // content (nav, headings, primary controls). Expanding clamps the
    // panel inside the viewport, growing up-left from the bubble.
    return {
      x: Math.max(12, (typeof window !== 'undefined' ? window.innerWidth : 1024) - 74),
      y: Math.max(12, (typeof window !== 'undefined' ? window.innerHeight : 768) - 74),
    };
  });
  const floatingPosRef = useRef<{ x: number; y: number }>(floatingPos);

  const [projectRoot, setProjectRoot] = useState<string>(() => {
    return getEffectiveProjectRoot() || '';
  });

  const saveProjectRoot = (val: string) => {
    const clean = val.trim();
    setProjectRoot(val);
    try {
      localStorage.setItem('vite_lens_project_root', clean);
      sessionStorage.setItem('vite_lens_project_root', clean);
    } catch {}
    if (typeof window !== 'undefined') {
      (window as any).__VITE_LENS_PROJECT_ROOT__ = clean;
    }
    const chromeApi = typeof window !== 'undefined' ? (window as any).chrome : null;
    if (chromeApi?.storage?.local) {
      try {
        chromeApi.storage.local.set({ vite_lens_project_root: clean });
      } catch {}
    }
  };

  useEffect(() => {
    const chromeApi = typeof window !== 'undefined' ? (window as any).chrome : null;
    if (chromeApi?.storage?.local) {
      try {
        chromeApi.storage.local.get(['vite_lens_project_root'], (items: Record<string, any>) => {
          if (items?.vite_lens_project_root) {
            setProjectRoot(items.vite_lens_project_root);
            try {
              localStorage.setItem('vite_lens_project_root', items.vite_lens_project_root);
            } catch {}
          }
        });
      } catch {}
    }
  }, []);

  const [isRecorderCollapsed, setIsRecorderCollapsed] = useState(true);
  const [isHoveredBubble, setIsHoveredBubble] = useState(false);

  const isDraggingRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const dragStartPosRef = useRef({ x: 0, y: 0 });
  const floatingContainerRef = useRef<HTMLDivElement | null>(null);

  const clampToBounds = (
    pos: { x: number; y: number },
    size: { width: number; height: number } = { width: 280, height: 340 }
  ) => {
    const pad = 12;
    const maxX = Math.max(pad, window.innerWidth - size.width - pad);
    const maxY = Math.max(pad, window.innerHeight - size.height - pad);
    return {
      x: Math.min(Math.max(pad, pos.x), maxX),
      y: Math.min(Math.max(pad, pos.y), maxY),
    };
  };

  const flashToast = (msg: string) => {
    setCopiedMsg(msg);
    setTimeout(() => setCopiedMsg(null), 2500);
  };

  // Initialize in-browser source map scanner
  useEffect(() => {
    initSourceMapScanner();
  }, []);

  // ── Global Event Handlers ──────────────────────────────────────────────────
  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (e.buttons > 0) return;
      if (!isInspectorEnabledRef.current) {
        if (hoveredElRef.current) {
          hoveredElRef.current = null;
          setHighlights([]);
          setTooltip(null);
        }
        return;
      }
      const el = e.target as HTMLElement;
      if (el.closest(`[${LENS_ATTR}]`)) return;

      const meaningful = isRecordableElement(el) ? el : (el.closest('button, a, input, select, textarea, [role="button"]') as HTMLElement) || el;
      if (!meaningful || meaningful === hoveredElRef.current) return;

      hoveredElRef.current = meaningful;
      setHoveredEl(meaningful);

      const rect = meaningful.getBoundingClientRect();
      const path = getElementPath(meaningful);
      const source = getElementSourceInfo(meaningful);
      const breadcrumbItems = getComponentHierarchy(meaningful);
      const text = meaningful.textContent?.trim().substring(0, 40) || undefined;

      setHighlights([{ el: meaningful, path, rect, source, text }]);

      const tooltipX = Math.min(Math.max(12, rect.left), window.innerWidth - 440);
      const tooltipY = rect.bottom + 8 < window.innerHeight - 100 ? rect.bottom + 8 : Math.max(12, rect.top - 60);

      setTooltip({
        x: tooltipX,
        y: tooltipY,
        text: path.split(' > ').pop() || path,
        source,
        breadcrumbItems,
      });
    };

    const handleLeave = () => {
      hoveredElRef.current = null;
      setHighlights([]);
      setTooltip(null);
    };

    const handleClick = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest(`[${LENS_ATTR}]`)) return;

      // ── Ctrl + Click / Cmd + Click: Multi-select ──────────────────────────
      if (e.ctrlKey || e.metaKey || (e.shiftKey && e.altKey)) {
        e.preventDefault();
        e.stopPropagation();

        const rect = el.getBoundingClientRect();
        const path = getElementPath(el);
        const source = getElementSourceInfo(el);
        const text = el.textContent?.trim().substring(0, 30) || undefined;

        const isSelected = multiSelectRef.current.some((h) => h.el === el);
        let newSel: Highlight[];
        if (isSelected) {
          newSel = multiSelectRef.current.filter((h) => h.el !== el);
        } else {
          newSel = [...multiSelectRef.current, { el, rect, path, source, text }];
        }
        multiSelectRef.current = newSel;
        setMultiSelect(newSel);
        lastSelectedAtRef.current = Date.now();
        flashToast(`${newSel.length} element${newSel.length === 1 ? '' : 's'} selected`);
        return;
      }

      // ── Alt + Click: Instant Click-to-IDE ─────────────────────────────────
      if (e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        const source = getElementSourceInfo(el);
        if (source) {
          const res = openInEditor(source, preferredIDE);
          flashToast(res.message);
        } else {
          const inferred = el.dataset.component || el.className?.toString().split(' ')[0] || el.tagName.toLowerCase();
          navigator.clipboard.writeText(inferred);
          flashToast(`Copied "${inferred}" to clipboard`);
        }
        return;
      }

      // ── Record mouse clicks when Recording is active ──────────────────────
      if (isRecordingRef.current) {
        const rect = el.getBoundingClientRect();
        const path = getElementPath(el);
        const source = getElementSourceInfo(el);
        const text = el.textContent?.trim().substring(0, 30) || undefined;

        const record: RecordedStep = {
          step: navigationHistoryRef.current.length + 1,
          timestamp: Date.now(),
          method: 'click',
          path,
          text,
          source,
          rect: {
            top: Math.round(rect.top),
            left: Math.round(rect.left),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          },
        };
        navigationHistoryRef.current = [...navigationHistoryRef.current, record];
        setNavigationHistory([...navigationHistoryRef.current]);
        flashToast(`Step #${record.step}: Clicked ${text ? `"${text}"` : path.split(' > ').pop()}`);
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      // Alt + X: Toggle inspector hover boxes on/off
      if (e.altKey && (e.key === 'x' || e.key === 'X')) {
        e.preventDefault();
        toggleInspector();
        return;
      }

      if (e.key === 'Escape') {
        multiSelectRef.current = [];
        setMultiSelect([]);
        keyboardSelectedRef.current = null;
        setKeyboardSelected(null);
        setHoveredEl(null);
        setHighlights([]);
        setTooltip(null);
        return;
      }

      // Shift + Arrows / Shift + Tab navigation
      if (e.shiftKey && !e.altKey && (e.key.startsWith('Arrow') || e.key === 'Tab')) {
        e.preventDefault();
        const current = keyboardSelectedRef.current || hoveredElRef.current;
        let next: HTMLElement | null = null;

        if (e.key === 'Tab') {
          const all = getElementsInReadingOrder();
          if (all.length > 0) {
            const idx = current ? all.indexOf(current) : -1;
            next = all[(idx + 1) % all.length];
          }
        } else if (current) {
          const container = getParentContainer(current);
          const siblings = container ? getElementsInContainer(container) : getAllNavigableElements();

          if (e.key === 'ArrowDown') next = getElementBelow(current);
          else if (e.key === 'ArrowUp') next = getElementAbove(current);
          else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            const idx = siblings.indexOf(current);
            if (idx !== -1) {
              const delta = e.key === 'ArrowRight' ? 1 : -1;
              next = siblings[(idx + delta + siblings.length) % siblings.length];
            }
          }
        }

        if (next) {
          keyboardSelectedRef.current = next;
          const rect = next.getBoundingClientRect();
          const path = getElementPath(next);
          const source = getElementSourceInfo(next);
          const text = next.textContent?.trim().substring(0, 30) || undefined;

          setKeyboardSelected({ el: next, path, rect, source, text });
          next.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

          if (isRecordingRef.current) {
            const record: RecordedStep = {
              step: navigationHistoryRef.current.length + 1,
              timestamp: Date.now(),
              method: e.key,
              path,
              text,
              source,
              rect: {
                top: Math.round(rect.top),
                left: Math.round(rect.left),
                width: Math.round(rect.width),
                height: Math.round(rect.height),
              },
            };
            navigationHistoryRef.current = [...navigationHistoryRef.current, record];
            setNavigationHistory([...navigationHistoryRef.current]);
          }
        }
      }
    };


    // ── Record typed/selected values when Recording is active ─────────────
    let fillTimer: ReturnType<typeof setTimeout> | null = null;
    const recordValueStep = (el: HTMLElement) => {
      if (!isRecordingRef.current) return;
      if (el.closest(`[${LENS_ATTR}]`)) return;
      const field = el as HTMLInputElement;
      const tag = el.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
      const type = (field.type || '').toLowerCase();
      let method = 'fill';
      let value = field.value ?? '';
      let masked = false;
      if (tag === 'SELECT') method = 'select';
      else if (type === 'checkbox' || type === 'radio') { method = 'check'; value = String(field.checked); }
      else if (type === 'password') { masked = true; value = '••••••••'; }
      const rect = el.getBoundingClientRect();
      const path = getElementPath(el);
      const source = getElementSourceInfo(el);
      const text =
        el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.getAttribute('name') || undefined;
      const history = navigationHistoryRef.current;
      // Blur/change re-fires with the same value after other steps: skip dupes.
      for (let i = history.length - 1; i >= 0; i--) {
        const prev = history[i];
        if (prev.path !== path) continue;
        if (prev.method === method) {
          if (prev.value === value) return;
          break;
        }
        if (prev.method === 'click') break;
      }
      const last = history[history.length - 1];
      if (last && last.method === method && last.path === path) {
        // Same field still being typed in: update the step, don't spam steps.
        last.value = value;
        last.masked = masked || undefined;
        last.timestamp = Date.now();
        navigationHistoryRef.current = [...history];
      } else {
        navigationHistoryRef.current = [
          ...history,
          {
            step: history.length + 1,
            timestamp: Date.now(),
            method,
            path,
            text,
            value,
            masked: masked || undefined,
            source,
            rect: {
              top: Math.round(rect.top),
              left: Math.round(rect.left),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            },
          },
        ];
      }
      setNavigationHistory([...navigationHistoryRef.current]);
    };
    const handleInput = (e: Event) => {
      const el = e.target as HTMLElement;
      if (fillTimer) clearTimeout(fillTimer);
      // Debounce typing; the final value lands as one fill step.
      fillTimer = setTimeout(() => recordValueStep(el), 500);
    };
    const handleChange = (e: Event) => {
      if (fillTimer) clearTimeout(fillTimer);
      recordValueStep(e.target as HTMLElement);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('mouseout', handleLeave, { passive: true });
    window.addEventListener('click', handleClick, { capture: true });
    window.addEventListener('keydown', handleKey);
    window.addEventListener('input', handleInput, { capture: true });
    window.addEventListener('change', handleChange, { capture: true });

    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseout', handleLeave);
      window.removeEventListener('click', handleClick, { capture: true });
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('input', handleInput, { capture: true });
      window.removeEventListener('change', handleChange, { capture: true });
      if (fillTimer) clearTimeout(fillTimer);
    };
  }, [preferredIDE]);

  // ── Drag Controller for AssistiveTouch Bubble & Modal ─────────────────────
  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const dx = Math.abs(e.clientX - dragStartPosRef.current.x);
      const dy = Math.abs(e.clientY - dragStartPosRef.current.y);
      if (dx > 3 || dy > 3) {
        hasDraggedRef.current = true;
      }

      const currentSize = isRecorderCollapsed ? { width: 50, height: 50 } : { width: 290, height: 360 };
      const newPos = clampToBounds(
        {
          x: e.clientX - dragOffsetRef.current.x,
          y: e.clientY - dragOffsetRef.current.y,
        },
        currentSize
      );
      floatingPosRef.current = newPos;
      setFloatingPos(newPos);
    };

    const handleUp = () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        try {
          localStorage.setItem('vite_lens_pos_v2', JSON.stringify(floatingPosRef.current));
        } catch {}
      }
    };


    window.addEventListener('mousemove', handleMove, { passive: true });
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [isRecorderCollapsed]);

  // ── Recorder Toggle & Actions ─────────────────────────────────────────────
  const toggleRecording = () => {
    if (isRecording) {
      setIsRecording(false);
      isRecordingRef.current = false;
      flashToast(`Recording stopped (${navigationHistoryRef.current.length} steps recorded)`);
    } else {
      navigationHistoryRef.current = [];
      setNavigationHistory([]);
      setIsRecording(true);
      isRecordingRef.current = true;
      flashToast('Recording active — Click elements on page');
    }
  };

  const handleExportPlaywright = () => {
    if (navigationHistory.length === 0) return;
    const code = exportToPlaywright(navigationHistory);
    navigator.clipboard.writeText(code);
    flashToast('Copied Playwright Test to clipboard');
  };

  const handleExportCypress = () => {
    if (navigationHistory.length === 0) return;
    const code = exportToCypress(navigationHistory);
    navigator.clipboard.writeText(code);
    flashToast('Copied Cypress Test to clipboard');
  };

  const handleExportAIPrompt = () => {
    const data = multiSelect.length > 0 ? multiSelect : navigationHistory;
    if (data.length === 0) return;
    const md = exportToAIPrompt(data as any);
    navigator.clipboard.writeText(md);
    flashToast('Copied AI Prompt Context');
  };

  const handleExportJSON = () => {
    if (navigationHistory.length === 0) return;
    const json = exportToJSON(navigationHistory);
    navigator.clipboard.writeText(json);
    flashToast('Copied JSON Data');
  };

  const startDragging = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isDraggingRef.current = true;
    hasDraggedRef.current = false;
    dragOffsetRef.current = {
      x: e.clientX - floatingPos.x,
      y: e.clientY - floatingPos.y,
    };
    dragStartPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, select, option, input, textarea, a')) {
      return;
    }
    startDragging(e);
  };

  const toggleRecorderPanel = () => {
    setIsRecorderCollapsed((prev) => {
      const willCollapse = !prev;
      if (!willCollapse) {
        // Expanding: ensure modal fits within screen boundaries
        const clamped = clampToBounds(floatingPosRef.current, { width: 290, height: 360 });
        floatingPosRef.current = clamped;
        setFloatingPos(clamped);
      }
      return willCollapse;
    });
  };

  // ── Crisp Solid Theme Tokens (Zero Glow / Zero Blur) ───────────────────────
  const theme = {
    baseBg: isDark ? '#0d1322' : '#f8fafc',
    cardBg: isDark ? '#111622' : '#ffffff',
    elevatedBg: isDark ? '#141c2e' : '#f1f5f9',
    hoverBg: isDark ? '#1a253c' : '#e2e8f0',
    inputBg: isDark ? '#0a0f1d' : '#f8fafc',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.1)',
    cardShadow: isDark ? '0 10px 30px rgba(0, 0, 0, 0.6)' : '0 8px 24px rgba(0, 0, 0, 0.08)',
    text: isDark ? '#f8fafc' : '#0f172a',
    muted: '#64748b',
    subtleBg: isDark ? '#141c2e' : 'rgba(0, 0, 0, 0.04)',
    borderSubtle: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)',
    highlightBorder: isDark ? '#60a5fa' : '#2563eb',
    highlightBg: isDark ? 'rgba(96, 165, 250, 0.08)' : 'rgba(37, 99, 235, 0.06)',
    bubbleBgIdle: isDark ? '#0d1322' : '#ffffff',
    bubbleBgHover: isDark ? '#141c2e' : '#f8fafc',
    bubbleBorder: isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.12)',
    bubbleIconColor: isDark ? '#60a5fa' : '#1e293b',
    accentText: isDark ? '#60a5fa' : '#2563eb',
  };

  return (
    <div style={{ pointerEvents: 'none' }}>
      {/* ── Hover Overlays ── */}
      {highlights.map((h, i) => (
        <div
          key={i}
          style={{
            position: 'fixed',
            left: h.rect.left,
            top: h.rect.top,
            width: h.rect.width,
            height: h.rect.height,
            border: `1.5px solid ${theme.highlightBorder}`,
            borderRadius: 3,
            background: theme.highlightBg,
            pointerEvents: 'none',
            zIndex: 9999,
            transition: 'all 60ms ease-out',
          }}
        />
      ))}

      {/* ── Multi-Select Overlays (Ctrl + Click) ── */}
      {multiSelect.map((h, i) => (
        <div
          key={`multi-${i}`}
          style={{
            position: 'fixed',
            left: h.rect.left,
            top: h.rect.top,
            width: h.rect.width,
            height: h.rect.height,
            border: '2px solid #a855f7',
            borderRadius: 3,
            background: isDark ? 'rgba(168, 85, 247, 0.15)' : 'rgba(168, 85, 247, 0.12)',
            pointerEvents: 'none',
            zIndex: 9998,
          }}
        />
      ))}

      {/* ── Keyboard Selection (Shift + Arrows) ── */}
      {keyboardSelected && (
        <div
          style={{
            position: 'fixed',
            left: keyboardSelected.rect.left,
            top: keyboardSelected.rect.top,
            width: keyboardSelected.rect.width,
            height: keyboardSelected.rect.height,
            border: '2px solid #f59e0b',
            borderRadius: 3,
            background: isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(245, 158, 11, 0.1)',
            pointerEvents: 'none',
            zIndex: 9997,
          }}
        />
      )}

      {/* ── Single Unified Inspector Badge (Clean, Zero Duplication) ── */}
      {tooltip && (
        <div
          style={{
            position: 'fixed',
            left: tooltip.x,
            top: tooltip.y,
            zIndex: 10000,
            pointerEvents: 'none',
            maxWidth: 440,
            background: isDark ? '#111622' : '#ffffff',
            color: theme.text,
            borderRadius: 7,
            padding: '7px 11px',
            boxShadow: isDark
              ? '0 10px 25px -5px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.1)'
              : '0 8px 20px -4px rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.08)',
            border: `1px solid ${theme.cardBorder}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
            userSelect: 'none',
          }}
        >
          {/* 1. Primary Header: Component Tag or Element Selector */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span
              style={{
                fontWeight: 600,
                fontSize: 12.5,
                color: isDark ? '#f8fafc' : '#0f172a',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              }}
            >
              {tooltip.source?.componentName ? `<${tooltip.source.componentName} />` : tooltip.text}
            </span>

            {/* Subtle Alt+Click Hint Badge */}
            <span
              style={{
                fontSize: 10,
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: 4,
                background: isDark ? '#1e293b' : '#f1f5f9',
                color: isDark ? '#94a3b8' : '#64748b',
                border: `1px solid ${theme.borderSubtle}`,
                whiteSpace: 'nowrap',
              }}
            >
              Alt + Click
            </span>
          </div>

          {/* 2. File Location (Only shown when a real file path is known — No Duplicate Component Name!) */}
          {tooltip.source?.fileName && (
            <div
              style={{
                fontSize: 11,
                color: isDark ? '#94a3b8' : '#64748b',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              }}
            >
              <IconFolder />
              <span>
                {tooltip.source.fileName.split(/[\\/]/).slice(-2).join('/')}:{tooltip.source.lineNumber || 1}
              </span>
            </div>
          )}

          {/* 3. DOM Selector (Only shown if different from the header) */}
          {tooltip.source?.componentName && tooltip.text && (
            <div
              style={{
                fontSize: 10.5,
                color: isDark ? '#64748b' : '#94a3b8',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {tooltip.text}
            </div>
          )}
        </div>
      )}

      {/* ── Toast Notification Banner ── */}
      {copiedMsg && (
        <div
          style={{
            position: 'fixed',
            top: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            background: theme.cardBg,
            color: theme.text,
            padding: '8px 16px',
            borderRadius: 8,
            fontSize: 12.5,
            fontWeight: 600,
            boxShadow: theme.cardShadow,
            border: `1px solid ${theme.cardBorder}`,
            zIndex: 10005,
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          }}
        >
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: theme.accentText }} />
          <span>{copiedMsg}</span>
        </div>
      )}

      {/* ── Multi-Select Floating Action Bar (Fully Interactive) ── */}
      {multiSelect.length > 0 && (
        <div
          {...{ [LENS_ATTR]: '' }}
          style={{
            position: 'fixed',
            right: 24,
            bottom: 24,
            background: theme.cardBg,
            color: theme.text,
            borderRadius: 10,
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            zIndex: 10002,
            boxShadow: theme.cardShadow,
            border: `1px solid ${theme.cardBorder}`,
            pointerEvents: 'auto',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 700, color: '#c084fc', marginRight: 4 }}>
            {multiSelect.length} Selected
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              const paths = multiSelect.map((i) => getCopyTarget(i)).join('\n');
              navigator.clipboard.writeText(paths);
              flashToast('Copied full source paths');
            }}
            style={btnStyle(isDark ? '#141c2e' : '#f1f5f9', theme.accentText, theme.borderSubtle)}
          >
            <IconCopy />
            <span>Copy Paths</span>
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              const json = JSON.stringify(
                multiSelect.map((i) => {
                  const resolved = getCopyTarget(i);
                  const isFile = resolved !== i.path;
                  const comp = i.source?.componentName;
                  return {
                    component: isFile && comp && !i.source?.inferred ? `<${comp} />` : undefined,
                    sourceLocation: isFile ? resolved : undefined,
                    domSelector: i.path,
                    text: i.text ? i.text.trim() : undefined,
                  };
                }),
                null,
                2
              );
              navigator.clipboard.writeText(json);
              flashToast('Copied JSON data');
            }}
            style={btnStyle(isDark ? '#141c2e' : '#f1f5f9', isDark ? '#10b981' : '#059669', theme.borderSubtle)}
          >
            <IconJSON />
            <span>Export JSON</span>
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleExportAIPrompt();
            }}
            style={btnStyle(isDark ? '#141c2e' : '#f1f5f9', isDark ? '#c084fc' : '#9333ea', theme.borderSubtle)}
          >
            <IconSparkles />
            <span>AI Prompt</span>
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              multiSelectRef.current = [];
              setMultiSelect([]);
              flashToast('Selection cleared');
            }}
            style={btnStyle(isDark ? '#141c2e' : '#f1f5f9', isDark ? '#fca5a5' : '#dc2626', theme.borderSubtle)}
          >
            <IconClose />
            <span>Clear</span>
          </button>
        </div>
      )}

      {/* ── Draggable AssistiveTouch Navigation Recorder ── */}
      <div
        {...{ [LENS_ATTR]: '' }}
        style={{
          position: 'fixed',
          left: floatingPos.x,
          top: floatingPos.y,
          zIndex: 10003,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'auto',
          userSelect: 'none',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
        onMouseEnter={() => setIsHoveredBubble(true)}
        onMouseLeave={() => setIsHoveredBubble(false)}
        ref={floatingContainerRef}
      >
        {isRecorderCollapsed ? (
          <div
            aria-label="Open ViteLens"
            onMouseDown={startDragging}
            onClick={(e) => {
              e.stopPropagation();
              if (!hasDraggedRef.current) toggleRecorderPanel();
              hasDraggedRef.current = false;
            }}
            style={{
              width: 50,
              height: 50,
              borderRadius: '9999px',
              border: isRecording ? '1.5px solid #ef4444' : `1px solid ${theme.bubbleBorder}`,
              background: isHoveredBubble ? theme.bubbleBgHover : theme.bubbleBgIdle,
              boxShadow: theme.cardShadow,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'grab',
              opacity: isHoveredBubble || isRecording ? 1.0 : 0.65,
              transform: isHoveredBubble ? 'scale(1.06)' : 'scale(1.0)',
              transition: 'transform 0.18s ease, opacity 0.18s ease, background 0.18s ease',
            }}
          >
            {isRecording ? (
              <div style={{ width: 14, height: 14, borderRadius: '50%', background: '#ef4444' }} />
            ) : (
              <IconLens size={22} color={theme.bubbleIconColor} />
            )}
          </div>
        ) : (
          <div
            style={{
              minWidth: 275,
              maxWidth: 305,
              background: theme.cardBg,
              color: theme.text,
              borderRadius: 14,
              padding: '13px 14px',
              boxShadow: theme.cardShadow,
              border: `1px solid ${theme.cardBorder}`,
              transition: 'background 0.2s ease, border 0.2s ease',
            }}
          >
            {/* Header with Title and Theme Switcher (Drag Handle) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 11,
                cursor: 'grab',
                userSelect: 'none',
              }}
              onMouseDown={handleHeaderMouseDown}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: isRecording ? '#ef4444' : '#10b981',
                  }}
                />
                <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '-0.2px' }}>ViteLens DevTools</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {/* 3-Way Theme Switcher in Header (Auto / Light / Dark) */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: theme.inputBg,
                    border: `1px solid ${theme.borderSubtle}`,
                    borderRadius: 6,
                    padding: 2,
                    gap: 2,
                  }}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      changeTheme('system');
                    }}
                    title="Auto / System theme"
                    style={{
                      background: themeMode === 'system' ? (isDark ? theme.elevatedBg : '#ffffff') : 'transparent',
                      color: themeMode === 'system' ? theme.accentText : theme.muted,
                      border: 'none',
                      borderRadius: 4,
                      width: 18,
                      height: 18,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <IconMonitor />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      changeTheme('light');
                    }}
                    title="Light theme"
                    style={{
                      background: themeMode === 'light' ? (isDark ? theme.elevatedBg : '#ffffff') : 'transparent',
                      color: themeMode === 'light' ? '#f59e0b' : theme.muted,
                      border: 'none',
                      borderRadius: 4,
                      width: 18,
                      height: 18,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <IconSun />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      changeTheme('dark');
                    }}
                    title="Dark theme"
                    style={{
                      background: themeMode === 'dark' ? (isDark ? theme.elevatedBg : '#ffffff') : 'transparent',
                      color: themeMode === 'dark' ? '#60a5fa' : theme.muted,
                      border: 'none',
                      borderRadius: 4,
                      width: 18,
                      height: 18,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <IconMoon />
                  </button>
                </div>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleRecorderPanel();
                  }}
                  style={{
                    background: theme.inputBg,
                    color: theme.muted,
                    border: `1px solid ${theme.borderSubtle}`,
                    borderRadius: 6,
                    width: 22,
                    height: 22,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <IconClose />
                </button>
              </div>
            </div>

            {/* Element Inspector Toggle Switch (Disables only hover/selecting boxes; recorder stays functional) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 10px',
                background: theme.inputBg,
                borderRadius: 8,
                marginBottom: 9,
                border: `1px solid ${theme.borderSubtle}`,
              }}
            >
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: theme.text, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: isInspectorEnabled ? '#10b981' : '#94a3b8',
                    }}
                  />
                  <span>Inspect Boxes</span>
                </div>
                <div style={{ fontSize: 9.5, color: theme.muted, marginTop: 1 }}>
                  {isInspectorEnabled ? 'Hover boxes on (Alt+X to pause)' : 'Paused — clean browsing mode'}
                </div>
              </div>
              <button
                role="switch"
                aria-checked={isInspectorEnabled}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleInspector();
                }}
                title={isInspectorEnabled ? 'Click to Pause hover boxes (Alt+X)' : 'Click to Enable hover boxes (Alt+X)'}
                style={{
                  position: 'relative',
                  width: 38,
                  height: 22,
                  borderRadius: 11,
                  background: isInspectorEnabled ? '#10b981' : (isDark ? '#334155' : '#cbd5e1'),
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  outline: 'none',
                  flexShrink: 0,
                  transition: 'background 0.22s ease',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: 2.5,
                    left: 3,
                    width: 17,
                    height: 17,
                    borderRadius: '50%',
                    background: '#ffffff',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                    transform: isInspectorEnabled ? 'translateX(15px)' : 'translateX(0px)',
                    transition: 'transform 0.22s cubic-bezier(0.4, 0, 0.2, 1)',
                  }}
                />
              </button>
            </div>

            {/* Record Button */}
            <button
              onClick={toggleRecording}
              style={{
                background: isRecording ? '#dc2626' : isDark ? '#059669' : '#10b981',
                border: 'none',
                color: '#fff',
                padding: '8px 12px',
                borderRadius: 7,
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: 700,
                width: '100%',
                marginBottom: 9,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
              }}
            >
              {isRecording ? (
                <>
                  <div style={{ width: 8, height: 8, background: '#fff', borderRadius: 2 }} />
                  <span>Stop Recording</span>
                </>
              ) : (
                <>
                  <div style={{ width: 8, height: 8, background: '#fff', borderRadius: '50%' }} />
                  <span>Record User Flow</span>
                </>
              )}
            </button>

            <div style={{ fontSize: 10.5, color: theme.muted, textAlign: 'center', marginBottom: 8 }}>
              {isRecording
                ? 'Recording active — Click elements on page'
                : navigationHistory.length > 0
                ? `${navigationHistory.length} step${navigationHistory.length !== 1 ? 's' : ''} recorded`
                : 'Ctrl+Click = Multi-Select · Alt+Click = IDE · Alt+X = Toggle'}
            </div>

            {/* Live Step History List Container */}
            {navigationHistory.length > 0 && (
              <div
                style={{
                  maxHeight: 110,
                  overflowY: 'auto',
                  background: theme.inputBg,
                  borderRadius: 6,
                  padding: '6px 8px',
                  marginBottom: 8,
                  fontSize: 11,
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  border: `1px solid ${theme.borderSubtle}`,
                }}
              >
                {navigationHistory.map((s, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      marginBottom: idx === navigationHistory.length - 1 ? 0 : 4,
                      color: theme.text,
                    }}
                  >
                    <span style={{ color: theme.accentText, fontWeight: 700 }}>#{s.step}</span>
                    <span style={{ color: s.method === 'click' ? '#10b981' : '#f59e0b', fontSize: 10 }}>
                      [{s.method.toUpperCase()}]
                    </span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.text ? `"${s.text}"` : s.path.split(' > ').pop()}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Export Buttons */}
            {navigationHistory.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    onClick={handleExportPlaywright}
                    style={{ ...btnStyle(isDark ? '#141c2e' : '#f1f5f9', theme.accentText, theme.borderSubtle), flex: 1, padding: '6px' }}
                  >
                    <IconPlaywright />
                    <span>Playwright</span>
                  </button>
                  <button
                    onClick={handleExportCypress}
                    style={{ ...btnStyle(isDark ? '#141c2e' : '#f1f5f9', isDark ? '#10b981' : '#059669', theme.borderSubtle), flex: 1, padding: '6px' }}
                  >
                    <IconCypress />
                    <span>Cypress</span>
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    onClick={handleExportAIPrompt}
                    style={{ ...btnStyle(isDark ? '#141c2e' : '#f1f5f9', isDark ? '#c084fc' : '#9333ea', theme.borderSubtle), flex: 1, padding: '6px' }}
                  >
                    <IconSparkles />
                    <span>AI Prompt</span>
                  </button>
                  <button
                    onClick={handleExportJSON}
                    style={{ ...btnStyle(theme.inputBg, theme.text, theme.borderSubtle), flex: 1, padding: '6px' }}
                  >
                    <IconJSON />
                    <span>JSON</span>
                  </button>
                </div>
                <button
                  onClick={() => {
                    navigationHistoryRef.current = [];
                    setNavigationHistory([]);
                    flashToast('History cleared');
                  }}
                  style={{
                    ...btnStyle(isDark ? '#141c2e' : '#f1f5f9', isDark ? '#fca5a5' : '#dc2626', theme.borderSubtle),
                    width: '100%',
                    padding: '6px',
                  }}
                >
                  <IconTrash />
                  <span>Clear History</span>
                </button>
              </div>
            )}

            {/* ── IDE Preference Selector (Fully Interactive & Persisted) ── */}
            <div
              style={{
                marginTop: 10,
                paddingTop: 8,
                borderTop: `1px solid ${theme.borderSubtle}`,
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  color: theme.muted,
                  marginBottom: 5,
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                <span>Editor (Alt+Click)</span>
                <span style={{ color: theme.accentText }}>
                  {IDE_LIST.find((i) => i.id === preferredIDE)?.name || 'Auto'}
                </span>
              </div>
              <select
                value={preferredIDE}
                onChange={(e) => {
                  const newIde = e.target.value as SupportedIDE;
                  setPreferredIDE(newIde);
                  localStorage.setItem('vite_lens_ide', newIde);
                  flashToast(`IDE set to ${IDE_LIST.find((i) => i.id === newIde)?.name || newIde}`);
                }}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                style={{
                  width: '100%',
                  background: theme.inputBg,
                  color: theme.text,
                  border: `1px solid ${theme.borderSubtle}`,
                  borderRadius: 6,
                  padding: '6px 8px',
                  fontSize: 11.5,
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                {IDE_LIST.map((ide) => (
                  <option key={ide.id} value={ide.id} style={{ background: isDark ? '#111622' : '#ffffff', color: isDark ? '#f8fafc' : '#0f172a' }}>
                    {ide.name}
                  </option>
                ))}
              </select>

              {/* Workspace Path (For 1-Click Alt+Click IDE Jumps) */}
              <div style={{ marginTop: 8 }}>
                <div
                  style={{
                    fontSize: 10,
                    color: theme.muted,
                    marginBottom: 4,
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>Workspace Path (Alt + Click IDE)</span>
                  <span style={{ color: projectRoot ? '#10b981' : '#f59e0b', fontSize: 9.5 }}>
                    {projectRoot ? '● Connected' : '○ Not Set'}
                  </span>
                </div>
                <input
                  type="text"
                  placeholder="e.g. C:/Projects/my-app"
                  value={projectRoot}
                  onChange={(e) => saveProjectRoot(e.target.value)}
                  onBlur={() => {
                    if (projectRoot.trim()) {
                      flashToast(`Saved Workspace Path: ${projectRoot.trim()}`);
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  style={{
                    width: '100%',
                    background: theme.inputBg,
                    color: theme.text,
                    border: `1px solid ${theme.borderSubtle}`,
                    borderRadius: 6,
                    padding: '6px 8px',
                    fontSize: 11.5,
                    outline: 'none',
                    boxSizing: 'border-box',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  }}
                />
                <div style={{ fontSize: 9.5, color: theme.muted, marginTop: 3 }}>
                  Disk path for 1-click Alt + Click IDE jumps
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const btnStyle = (bg: string, color = '#fff', border = 'transparent'): React.CSSProperties => ({
  background: bg,
  border: `1px solid ${border}`,
  color: color,
  padding: '6px 10px',
  borderRadius: 6,
  cursor: 'pointer',
  fontSize: 11,
  fontWeight: 600,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  transition: 'all 0.15s ease',
});

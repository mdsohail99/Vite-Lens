/**
 * vite-lens Client Runtime
 *
 * Import this in any project entry file (main.tsx, index.tsx, App.tsx, layout.tsx):
 *   import 'vite-lens/runtime';
 *
 * Or use programmatic mounting:
 *   import { mountViteLens, unmountViteLens, ViteLens } from 'vite-lens/runtime';
 */
import React from 'react';
import { createRoot, Root } from 'react-dom/client';
import ViteLens from './inspector/ViteLens';

let reactRootInstance: Root | null = null;
let containerElement: HTMLElement | null = null;
let docObserver: MutationObserver | null = null;
let bodyObserver: MutationObserver | null = null;
let persistenceInterval: ReturnType<typeof setInterval> | null = null;
let isNavigationListening = false;

function ensureAttached(): void {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const parent = document.body || document.documentElement;
    if (!parent) return;

    let el = document.getElementById('vite-lens-root');
    if (!el) {
      el = containerElement || document.createElement('div');
      el.id = 'vite-lens-root';
      el.style.cssText =
        'position: fixed; top: 0; left: 0; width: 0; height: 0; z-index: 2147483647; pointer-events: none;';
      containerElement = el;
    } else {
      containerElement = el;
    }

    if (!parent.contains(el)) {
      parent.appendChild(el);
    }

    if (!reactRootInstance && el) {
      reactRootInstance = createRoot(el);
      reactRootInstance.render(React.createElement(ViteLens));
      if (typeof console !== 'undefined' && console.log) {
        console.log('✨ [ViteLens] Inspector runtime mounted successfully!');
      }
    }

    // Ensure body observer is active once document.body is available
    if (document.body && !bodyObserver && typeof MutationObserver !== 'undefined') {
      bodyObserver = new MutationObserver(() => {
        const p = document.body || document.documentElement;
        const currentEl = document.getElementById('vite-lens-root');
        if (p && (!currentEl || !p.contains(currentEl))) {
          ensureAttached();
        }
      });
      bodyObserver.observe(document.body, { childList: true });
    }
  } catch (err) {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[ViteLens] Mount error:', err);
    }
  }
}

export function mountViteLens(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const w = window as any;
  if (w.__VITE_LENS_INITIALIZED__ || w.__VITE_LENS_ROOT_MOUNTED) return;
  w.__VITE_LENS_INITIALIZED__ = true;
  w.__VITE_LENS_ROOT_MOUNTED = true;

  // Immediate check / attachment
  ensureAttached();

  // DOM ready checks
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureAttached, { once: true });
    window.addEventListener('load', ensureAttached, { once: true });
  }

  // Self-healing MutationObserver on documentElement & body
  if (typeof MutationObserver !== 'undefined') {
    if (!docObserver && document.documentElement) {
      docObserver = new MutationObserver(() => {
        const p = document.body || document.documentElement;
        const el = document.getElementById('vite-lens-root');
        if (p && (!el || !p.contains(el))) {
          ensureAttached();
        }
      });
      docObserver.observe(document.documentElement, { childList: true });
    }

    if (!bodyObserver && document.body) {
      bodyObserver = new MutationObserver(() => {
        const p = document.body || document.documentElement;
        const el = document.getElementById('vite-lens-root');
        if (p && (!el || !p.contains(el))) {
          ensureAttached();
        }
      });
      bodyObserver.observe(document.body, { childList: true });
    }
  }

  // SPA navigation listeners (popstate, hashchange)
  if (!isNavigationListening) {
    window.addEventListener('popstate', ensureAttached);
    window.addEventListener('hashchange', ensureAttached);
    isNavigationListening = true;
  }

  // Periodic persistence check (protects against aggressive SPA root resets / replaceChildren)
  if (!persistenceInterval) {
    persistenceInterval = setInterval(() => {
      ensureAttached();
    }, 1000);

    // Stop interval after 15s to conserve CPU once host app hydration is complete
    setTimeout(() => {
      if (persistenceInterval) {
        clearInterval(persistenceInterval);
        persistenceInterval = null;
      }
    }, 15000);
  }
}

export function unmountViteLens(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const w = window as any;
  w.__VITE_LENS_INITIALIZED__ = false;
  w.__VITE_LENS_ROOT_MOUNTED = false;

  if (persistenceInterval) {
    clearInterval(persistenceInterval);
    persistenceInterval = null;
  }

  if (docObserver) {
    docObserver.disconnect();
    docObserver = null;
  }

  if (bodyObserver) {
    bodyObserver.disconnect();
    bodyObserver = null;
  }

  if (isNavigationListening) {
    window.removeEventListener('popstate', ensureAttached);
    window.removeEventListener('hashchange', ensureAttached);
    isNavigationListening = false;
  }

  if (reactRootInstance) {
    try {
      reactRootInstance.unmount();
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[ViteLens] Error during unmount:', err);
      }
    }
    reactRootInstance = null;
  }

  const el = containerElement || document.getElementById('vite-lens-root');
  if (el && el.parentNode) {
    el.parentNode.removeChild(el);
  }
  containerElement = null;
}

// Auto-mount immediately in browser environments
mountViteLens();

// Programmatic window attachment
if (typeof window !== 'undefined') {
  (window as any).ViteLens = ViteLens;
  (window as any).mountViteLens = mountViteLens;
  (window as any).unmountViteLens = unmountViteLens;
}

export { ViteLens };
export default ViteLens;


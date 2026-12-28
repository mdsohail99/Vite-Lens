/**
 * ViteLens Chrome/Edge Extension — Content Script
 *
 * Supports Dual-Mode:
 *  - Localhost Only (localhost, 127.0.0.1, ::1, *.local)
 *  - All Websites (any public or staging domain)
 *  - Real-Time Two-Way Theme Synchronization
 */

(function () {
  // Prevent duplicate listeners when both static localhost and dynamic all-sites scripts run.
  if (window.__VITE_LENS_CONTENT_SCRIPT_LOADED) return;
  window.__VITE_LENS_CONTENT_SCRIPT_LOADED = true;

  const SCRIPT_ID = 'vite-lens-extension-script';

  function isLocalhost(host) {
    if (!host) host = window.location.hostname;
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.endsWith('.localhost')
    );
  }

  function injectInspector() {
    if (document.getElementById(SCRIPT_ID)) return;

    const s = document.createElement('script');
    s.id = SCRIPT_ID;
    s.src = chrome.runtime.getURL('inspector.iife.js');
    s.defer = true;
    (document.head || document.documentElement).appendChild(s);

    // Forward current theme once injected
    chrome.storage.local.get({ theme: 'system' }, function (res) {
      setTimeout(function () {
        window.postMessage({ type: 'VITE_LENS_SET_THEME', theme: res.theme || 'system' }, '*');
      }, 100);
    });
  }

  function removeInspector() {
    const existing = document.getElementById(SCRIPT_ID);
    if (existing) existing.remove();

    const root = document.getElementById('vite-lens-root');
    if (root) root.remove();

    try {
      delete window.__VITE_LENS_MOUNTED;
    } catch (e) {
      // Ignore
    }
  }

  function checkAndApplyState() {
    chrome.storage.local.get(
      { localhostEnabled: true, allWebsitesEnabled: false, theme: 'system' },
      function (res) {
        const onLocal = isLocalhost();
        const shouldRun = onLocal
          ? res.localhostEnabled || res.allWebsitesEnabled
          : res.allWebsitesEnabled;

        if (shouldRun) {
          injectInspector();
          window.postMessage({ type: 'VITE_LENS_SET_THEME', theme: res.theme || 'system' }, '*');
        } else {
          removeInspector();
        }
      }
    );
  }

  // Initial check
  checkAndApplyState();

  // Listen for extension messages
  chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
    if (request.action === 'stateChanged') {
      checkAndApplyState();
      sendResponse({ status: 'ok' });
    } else if (request.action === 'themeChanged') {
      window.postMessage({ type: 'VITE_LENS_SET_THEME', theme: request.theme }, '*');
      sendResponse({ status: 'ok' });
    }
  });

  // Listen for storage changes from background / other tabs
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === 'local' && changes.theme) {
      window.postMessage({ type: 'VITE_LENS_SET_THEME', theme: changes.theme.newValue }, '*');
    }
  });

  // Listen for theme changes from in-page inspector UI
  window.addEventListener('message', function (e) {
    if (e.data && e.data.type === 'VITE_LENS_THEME_CHANGED_FROM_PAGE') {
      chrome.storage.local.set({ theme: e.data.theme });
    }
  });
})();

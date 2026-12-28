const allWebsitesToggle = document.getElementById('allWebsitesToggle');
const localhostToggle = document.getElementById('localhostToggle');
const localhostCard = document.getElementById('localhostCard');
const localBadge = document.getElementById('localBadge');
const localDesc = document.getElementById('localDesc');

const themeSystemBtn = document.getElementById('themeSystemBtn');
const themeLightBtn = document.getElementById('themeLightBtn');
const themeDarkBtn = document.getElementById('themeDarkBtn');

function applyTheme(theme) {
  themeSystemBtn.classList.toggle('active', theme === 'system');
  themeLightBtn.classList.toggle('active', theme === 'light');
  themeDarkBtn.classList.toggle('active', theme === 'dark');

  if (theme === 'system') {
    const isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  } else {
    document.documentElement.setAttribute('data-theme', theme);
  }
}

function updateUI(allEnabled, localEnabled) {
  allWebsitesToggle.checked = allEnabled;

  if (allEnabled) {
    localhostToggle.checked = true;
    localhostToggle.disabled = true;
    localhostCard.classList.add('disabled');
    localBadge.style.display = 'inline-block';
    localBadge.textContent = 'INCLUDED IN ALL';
    localDesc.textContent = 'Automatically enabled via All Websites';
  } else {
    localhostToggle.disabled = false;
    localhostToggle.checked = localEnabled;
    localhostCard.classList.remove('disabled');
    localBadge.style.display = 'none';
    localDesc.textContent = 'Active on localhost, 127.0.0.1, & local dev ports';
  }
}

function broadcastStateChange() {
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, { action: 'stateChanged' }, () => {
          if (chrome.runtime.lastError) {
            // Ignore non-matching tabs
          }
        });
      }
    });
  });
}

function broadcastThemeChange(theme) {
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, { action: 'themeChanged', theme: theme }, () => {
          if (chrome.runtime.lastError) {
            // Ignore non-matching tabs
          }
        });
      }
    });
  });
}

// Load saved preferences
chrome.storage.local.get(
  { localhostEnabled: true, allWebsitesEnabled: false, theme: 'system' },
  async (res) => {
    updateUI(res.allWebsitesEnabled, res.localhostEnabled);
    applyTheme(res.theme || 'system');
    // Reconcile: if all-websites was left on, keep dynamic script registered
    // when permission is granted, or reset UI/storage if user revoked it.
    if (res.allWebsitesEnabled) {
      const granted = await chrome.permissions.contains({
        origins: ['<all_urls>'],
      });
      if (granted) {
        await registerAllSitesScript();
      } else {
        await unregisterAllSitesScript();
        chrome.storage.local.set({ allWebsitesEnabled: false }, () => {
          updateUI(false, res.localhostEnabled);
        });
      }
    }
  }
);

// All-websites mode uses an OPTIONAL host permission: the extension only
// has localhost access by default, and <all_urls> is requested here, in the
// popup click, only when the user turns this toggle on. The content script
// for non-localhost sites is registered dynamically once granted, and both
// the registration and the permission are removed when toggled off.
const ALL_SITES_SCRIPT_ID = 'vite-lens-all-sites';

async function registerAllSitesScript() {
  const existing = await chrome.scripting.getRegisteredContentScripts({
    ids: [ALL_SITES_SCRIPT_ID],
  });
  if (existing.length === 0) {
    await chrome.scripting.registerContentScripts([
      {
        id: ALL_SITES_SCRIPT_ID,
        matches: ['<all_urls>'],
        js: ['content.js'],
        runAt: 'document_idle',
        persistAcrossSessions: true,
      },
    ]);
  }
}

async function unregisterAllSitesScript() {
  try {
    await chrome.scripting.unregisterContentScripts({
      ids: [ALL_SITES_SCRIPT_ID],
    });
  } catch (e) {
    // Not registered (e.g. permission was never granted) — nothing to undo.
  }
}

// Toggle All Websites
allWebsitesToggle.addEventListener('change', async () => {
  const allEnabled = allWebsitesToggle.checked;
  if (allEnabled) {
    const granted = await chrome.permissions.request({
      origins: ['<all_urls>'],
    });
    if (!granted) {
      // User declined the permission prompt: revert the toggle, stay local.
      chrome.storage.local.get({ localhostEnabled: true }, (res) => {
        updateUI(false, res.localhostEnabled);
      });
      return;
    }
    await registerAllSitesScript();
  } else {
    await unregisterAllSitesScript();
    await chrome.permissions.remove({ origins: ['<all_urls>'] });
  }
  chrome.storage.local.get({ localhostEnabled: true }, (res) => {
    chrome.storage.local.set(
      { allWebsitesEnabled: allEnabled, localhostEnabled: res.localhostEnabled },
      () => {
        updateUI(allEnabled, res.localhostEnabled);
        broadcastStateChange();
      }
    );
  });
});

// Toggle Localhost Only
localhostToggle.addEventListener('change', () => {
  if (allWebsitesToggle.checked) return;
  const localEnabled = localhostToggle.checked;
  chrome.storage.local.set({ localhostEnabled: localEnabled }, () => {
    updateUI(false, localEnabled);
    broadcastStateChange();
  });
});

// Theme Buttons with real-time tab broadcast
themeSystemBtn.addEventListener('click', () => {
  chrome.storage.local.set({ theme: 'system' }, () => {
    applyTheme('system');
    broadcastThemeChange('system');
  });
});
themeLightBtn.addEventListener('click', () => {
  chrome.storage.local.set({ theme: 'light' }, () => {
    applyTheme('light');
    broadcastThemeChange('light');
  });
});
themeDarkBtn.addEventListener('click', () => {
  chrome.storage.local.set({ theme: 'dark' }, () => {
    applyTheme('dark');
    broadcastThemeChange('dark');
  });
});

// Listen for storage changes from in-page inspector
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.theme) {
    applyTheme(changes.theme.newValue || 'system');
  }
});

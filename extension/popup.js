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
  (res) => {
    updateUI(res.allWebsitesEnabled, res.localhostEnabled);
    applyTheme(res.theme || 'system');
  }
);

// Toggle All Websites
allWebsitesToggle.addEventListener('change', () => {
  const allEnabled = allWebsitesToggle.checked;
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

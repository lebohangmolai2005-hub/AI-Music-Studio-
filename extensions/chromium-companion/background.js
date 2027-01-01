// AI Music Hub — Chromium (Chrome & Edge) Manifest V3 Service Worker

const DEFAULT_SETTINGS = {
  serverUrl: '',
  pairingToken: '',
  browserName: 'chrome',
};

async function getSettings() {
  const data = await chrome.storage.local.get(['serverUrl', 'pairingToken', 'browserName']);
  return {
    serverUrl: (data.serverUrl || '').replace(/\/+$/, ''),
    pairingToken: data.pairingToken || '',
    browserName: data.browserName || (navigator.userAgent.includes('Edg/') ? 'edge' : 'chrome'),
  };
}

async function bridgeRequest(path, options = {}) {
  const settings = await getSettings();
  if (!settings.serverUrl || !settings.pairingToken) {
    throw new Error('Configure your AI Music Hub URL and pairing token in Settings.');
  }
  const res = await fetch(`${settings.serverUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.pairingToken}`,
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return body;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'amh-send-assistant',
    title: 'Send music link to AI Music Hub Assistant',
    contexts: ['page', 'link'],
  });
  chrome.contextMenus.create({
    id: 'amh-save-metadata',
    title: 'Save music link metadata to AI Music Hub',
    contexts: ['page', 'link'],
  });
  chrome.alarms.create('amh-poll-status', { periodInMinutes: 1 });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const url = info.linkUrl || info.pageUrl || tab?.url || '';
  if (!url) return;
  const title = tab?.title || url;
  const action = info.menuItemId === 'amh-save-metadata' ? 'save_metadata' : 'assistant';
  try {
    const settings = await getSettings();
    await bridgeRequest('/api/bridge/links', {
      method: 'POST',
      body: JSON.stringify({
        url,
        title,
        sourceBrowser: settings.browserName,
        action,
      }),
    });
  } catch (err) {
    console.warn('AI Music Hub context menu error:', err.message);
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'amh-poll-status') return;
  try {
    const status = await bridgeRequest('/api/bridge/status');
    await chrome.storage.local.set({ lastConnection: status });
  } catch {
    await chrome.storage.local.set({ lastConnection: { connected: false } });
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'BRIDGE_FETCH') {
    bridgeRequest(message.path, message.options)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
  return false;
});

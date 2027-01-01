const connEl = document.getElementById('conn-status');
const pageTitleEl = document.getElementById('page-title');
const pageUrlEl = document.getElementById('page-url');
const feedbackEl = document.getElementById('feedback');
const settingsFeedbackEl = document.getElementById('settings-feedback');
const playlistListEl = document.getElementById('playlist-list');
const downloadListEl = document.getElementById('download-list');
const inputUrl = document.getElementById('input-url');
const inputToken = document.getElementById('input-token');

let currentTab = { title: '', url: '' };
const isEdge = navigator.userAgent.includes('Edg/');

function setFeedback(el, text, isError = false) {
  el.textContent = text;
  el.className = isError ? 'feedback error' : 'feedback';
}

function sendBridge(path, options = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type: 'BRIDGE_FETCH', path, options }, (res) => {
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      if (!res?.ok) return reject(new Error(res?.error || 'Request failed'));
      resolve(res.data);
    });
  });
}

async function refreshConnectionAndData() {
  try {
    const status = await sendBridge('/api/bridge/status');
    connEl.textContent = status.connected ? 'Connected' : 'Disconnected';
    connEl.className = status.connected ? 'status connected' : 'status';

    const [plData, dlData] = await Promise.all([
      sendBridge('/api/bridge/playlists').catch(() => ({ playlists: [] })),
      sendBridge('/api/bridge/downloads').catch(() => ({ downloads: [] })),
    ]);

    playlistListEl.innerHTML = '';
    if (!plData.playlists?.length) {
      playlistListEl.textContent = 'No playlists synced yet.';
    } else {
      for (const p of plData.playlists) {
        const div = document.createElement('div');
        div.className = 'row';
        const title = document.createElement('div');
        title.className = 'row-title';
        title.textContent = p.name;
        const meta = document.createElement('div');
        meta.className = 'row-meta';
        meta.textContent = `${p.trackCount} track(s) · Folder: ${p.folderName}`;
        div.append(title, meta);
        playlistListEl.appendChild(div);
      }
    }

    downloadListEl.innerHTML = '';
    if (!dlData.downloads?.length) {
      downloadListEl.textContent = 'No downloads queued yet.';
    } else {
      for (const d of dlData.downloads) {
        const div = document.createElement('div');
        div.className = 'row';
        const title = document.createElement('div');
        title.className = 'row-title';
        title.textContent = d.fileName;
        const meta = document.createElement('div');
        meta.className = 'row-meta';
        meta.textContent = `${d.status} · ${d.progress}% · ${String(d.format || '').toUpperCase()}`;
        div.append(title, meta);
        downloadListEl.appendChild(div);
      }
    }
  } catch (err) {
    connEl.textContent = 'Disconnected';
    connEl.className = 'status';
    playlistListEl.textContent = err.message;
    downloadListEl.textContent = err.message;
  }
}

async function sendCurrentLink(action) {
  if (!currentTab.url) {
    setFeedback(feedbackEl, 'No active tab URL detected.', true);
    return;
  }
  setFeedback(feedbackEl, 'Sending...');
  try {
    await sendBridge('/api/bridge/links', {
      method: 'POST',
      body: JSON.stringify({
        url: currentTab.url,
        title: currentTab.title || currentTab.url,
        sourceBrowser: isEdge ? 'edge' : 'chrome',
        action,
      }),
    });
    const labels = {
      assistant: 'Sent link to AI Music Hub Assistant.',
      download: 'Sent link to authorised download review queue.',
      save_metadata: 'Saved music link metadata.',
    };
    setFeedback(feedbackEl, labels[action] || 'Sent.');
  } catch (err) {
    setFeedback(feedbackEl, err.message, true);
  }
}

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

document.getElementById('btn-send-assistant').addEventListener('click', () => sendCurrentLink('assistant'));
document.getElementById('btn-send-download').addEventListener('click', () => sendCurrentLink('download'));
document.getElementById('btn-save-meta').addEventListener('click', () => sendCurrentLink('save_metadata'));

document.getElementById('btn-save-settings').addEventListener('click', async () => {
  const serverUrl = inputUrl.value.trim().replace(/\/+$/, '');
  const pairingToken = inputToken.value.trim();
  if (!serverUrl || !pairingToken) {
    setFeedback(settingsFeedbackEl, 'Enter both the server URL and pairing token.', true);
    return;
  }
  await chrome.storage.local.set({
    serverUrl,
    pairingToken,
    browserName: isEdge ? 'edge' : 'chrome',
  });
  setFeedback(settingsFeedbackEl, 'Testing connection...');
  try {
    await sendBridge('/api/bridge/status');
    setFeedback(settingsFeedbackEl, 'Connected successfully.');
    await refreshConnectionAndData();
  } catch (err) {
    setFeedback(settingsFeedbackEl, err.message, true);
  }
});

(async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  currentTab = { title: tab?.title || '', url: tab?.url || '' };
  pageTitleEl.textContent = currentTab.title || 'Active Page';
  pageUrlEl.textContent = currentTab.url || 'No URL available';

  const saved = await chrome.storage.local.get(['serverUrl', 'pairingToken']);
  inputUrl.value = saved.serverUrl || '';
  inputToken.value = saved.pairingToken || '';

  if (saved.serverUrl && saved.pairingToken) {
    await refreshConnectionAndData();
  }
})();

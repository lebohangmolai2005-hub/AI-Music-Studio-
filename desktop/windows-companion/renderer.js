const statusBadge = document.getElementById('status-badge');
const musicDirEl = document.getElementById('music-dir');
const serverUrlInput = document.getElementById('server-url');
const tokenInput = document.getElementById('pairing-token');
const folderInput = document.getElementById('folder-name');
const connMsg = document.getElementById('conn-msg');
const toolMsg = document.getElementById('tool-msg');
const filesList = document.getElementById('files-list');
const historyList = document.getElementById('history-list');

function renderList(container, items) {
  container.innerHTML = '';
  for (const text of items) {
    const div = document.createElement('div');
    div.className = 'list-item';
    div.textContent = text;
    container.appendChild(div);
  }
}

async function refresh() {
  const state = await window.amhDesktop.getState();
  musicDirEl.textContent = state.musicDir || 'Not selected yet (e.g., D:\\Music\\AI Music Hub\\)';
  serverUrlInput.value = state.serverUrl || '';
  renderList(
    historyList,
    (state.history || []).map((h) => `${new Date(h.at).toLocaleString()} · ${h.summary}`)
  );
}

document.getElementById('btn-choose-dir').addEventListener('click', async () => {
  await window.amhDesktop.chooseMusicDir();
  await refresh();
});

document.getElementById('btn-open-explorer').addEventListener('click', async () => {
  try {
    await window.amhDesktop.openExplorer('');
    toolMsg.textContent = 'Opened music folder in File Explorer.';
    await refresh();
  } catch (err) {
    toolMsg.textContent = err.message;
  }
});

document.getElementById('btn-connect').addEventListener('click', async () => {
  try {
    await window.amhDesktop.saveConnection({
      serverUrl: serverUrlInput.value,
      pairingToken: tokenInput.value,
    });
    tokenInput.value = '';
    statusBadge.textContent = 'Connected';
    statusBadge.className = 'ok';
    connMsg.textContent = 'Connected securely to AI Music Hub.';
    await refresh();
  } catch (err) {
    statusBadge.textContent = 'Disconnected';
    statusBadge.className = '';
    connMsg.textContent = err.message;
  }
});

document.getElementById('btn-sync').addEventListener('click', async () => {
  try {
    const res = await window.amhDesktop.pollCommands();
    connMsg.textContent = `Synced ${res.length} pending command(s).`;
    await refresh();
  } catch (err) {
    connMsg.textContent = err.message;
  }
});

document.getElementById('btn-create-folder').addEventListener('click', async () => {
  try {
    const created = await window.amhDesktop.createFolder(folderInput.value);
    toolMsg.textContent = `Created folder: ${created}`;
    folderInput.value = '';
    await refresh();
  } catch (err) {
    toolMsg.textContent = err.message;
  }
});

document.getElementById('btn-scan-files').addEventListener('click', async () => {
  try {
    const files = await window.amhDesktop.listFiles();
    toolMsg.textContent = `Found ${files.length} audio file(s).`;
    renderList(
      filesList,
      files.map((f) => `${f.relativePath} (${(f.size / (1024 * 1024)).toFixed(2)} MB)`)
    );
  } catch (err) {
    toolMsg.textContent = err.message;
  }
});

document.getElementById('btn-dupes').addEventListener('click', async () => {
  try {
    const dupes = await window.amhDesktop.findDuplicates();
    toolMsg.textContent = `Found ${dupes.length} duplicate group(s).`;
    renderList(
      filesList,
      dupes.map((d) => `Duplicate (${d.files.length} copies): ${d.files.map((f) => f.fileName).join(' | ')}`)
    );
    await refresh();
  } catch (err) {
    toolMsg.textContent = err.message;
  }
});

document.getElementById('btn-m3u').addEventListener('click', async () => {
  try {
    const out = await window.amhDesktop.exportM3u('AI Music Hub');
    toolMsg.textContent = `Exported M3U playlist: ${out}`;
    await refresh();
  } catch (err) {
    toolMsg.textContent = err.message;
  }
});

document.getElementById('btn-zip').addEventListener('click', async () => {
  try {
    const out = await window.amhDesktop.createZip('AI Music Hub Library');
    toolMsg.textContent = `Created ZIP archive: ${out}`;
    await refresh();
  } catch (err) {
    toolMsg.textContent = err.message;
  }
});

refresh();

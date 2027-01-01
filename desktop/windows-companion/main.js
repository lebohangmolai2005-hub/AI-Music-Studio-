const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const archiver = require('archiver');

const AUDIO_EXTS = new Set(['.mp3', '.flac', '.wav', '.m4a', '.ogg']);
const ALLOWED_AUDIO_HOSTS = ['archive.org', 'jamendo.com'];

let mainWindow;
let config = {
  musicDir: '',
  serverUrl: '',
  pairingToken: '',
  permissions: {
    allowCreateFolder: true,
    allowMoveRename: true,
    allowOpenExplorer: true,
    allowDownloads: true,
  },
  history: [],
};

function getConfigPath() {
  return path.join(app.getPath('userData'), 'companion-config.json');
}

function loadConfig() {
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf-8');
    config = { ...config, ...JSON.parse(raw) };
  } catch {
    // First launch
  }
}

function saveConfig() {
  fs.writeFileSync(getConfigPath(), JSON.stringify(config, null, 2), 'utf-8');
}

function addHistory(action, summary) {
  config.history.unshift({
    id: crypto.randomUUID(),
    action,
    summary,
    at: new Date().toISOString(),
  });
  config.history = config.history.slice(0, 120);
  saveConfig();
}

function sanitizeSegment(input) {
  return (
    String(input || 'Folder')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\.+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 72) || 'Folder'
  );
}

function resolveInsideMusicDir(relativePath = '') {
  if (!config.musicDir) throw new Error('Select a local music directory first.');
  const base = path.resolve(config.musicDir);
  const full = path.resolve(base, relativePath);
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw new Error('Access blocked: path is outside the authorised music directory.');
  }
  return full;
}

function isAllowedUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_AUDIO_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

async function listAudioFilesRecursive(dir, relPrefix = '') {
  const results = [];
  const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = relPrefix ? path.join(relPrefix, entry.name) : entry.name;
    if (entry.isDirectory()) {
      results.push(...(await listAudioFilesRecursive(full, rel)));
    } else if (AUDIO_EXTS.has(path.extname(entry.name).toLowerCase())) {
      const stat = await fsp.stat(full);
      results.push({ name: entry.name, relativePath: rel, size: stat.size });
    }
  }
  return results;
}

async function bridgeFetch(endpoint, options = {}) {
  if (!config.serverUrl || !config.pairingToken) {
    throw new Error('Connect your AI Music Hub URL and pairing token first.');
  }
  const url = `${config.serverUrl.replace(/\/+$/, '')}${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.pairingToken}`,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 700,
    backgroundColor: '#090c12',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

// IPC Handlers
ipcMain.handle('get-state', () => ({
  musicDir: config.musicDir,
  serverUrl: config.serverUrl,
  hasToken: Boolean(config.pairingToken),
  permissions: config.permissions,
  history: config.history,
}));

ipcMain.handle('choose-music-dir', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select your AI Music Hub directory',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || !result.filePaths[0]) return config.musicDir;
  config.musicDir = result.filePaths[0];
  saveConfig();
  addHistory('authorize_dir', `Authorised directory: ${config.musicDir}`);
  return config.musicDir;
});

ipcMain.handle('save-connection', async (_e, { serverUrl, pairingToken, permissions }) => {
  config.serverUrl = String(serverUrl || '').trim().replace(/\/+$/, '');
  if (pairingToken) config.pairingToken = String(pairingToken).trim();
  if (permissions) config.permissions = { ...config.permissions, ...permissions };
  saveConfig();
  const status = await bridgeFetch('/api/bridge/status');
  addHistory('connect', `Connected to ${config.serverUrl}`);
  return status;
});

ipcMain.handle('create-folder', async (_e, relFolder) => {
  if (!config.permissions.allowCreateFolder) throw new Error('Folder creation permission is disabled.');
  const parts = String(relFolder || '')
    .split(/[\\/]+/)
    .map(sanitizeSegment)
    .filter(Boolean);
  if (!parts.length) throw new Error('Enter a valid folder name.');
  const safeRel = path.join(...parts);
  const full = resolveInsideMusicDir(safeRel);
  await fsp.mkdir(full, { recursive: true });
  addHistory('create_folder', `Created folder: ${safeRel}`);
  return safeRel;
});

ipcMain.handle('open-explorer', async (_e, relFolder = '') => {
  if (!config.permissions.allowOpenExplorer) throw new Error('File Explorer permission is disabled.');
  const full = resolveInsideMusicDir(relFolder);
  if (!fs.existsSync(full)) await fsp.mkdir(full, { recursive: true });
  await shell.openPath(full);
  addHistory('open_explorer', `Opened in File Explorer: ${relFolder || 'Root'}`);
  return full;
});

ipcMain.handle('list-files', async () => {
  const root = resolveInsideMusicDir('');
  return listAudioFilesRecursive(root);
});

ipcMain.handle('move-file', async (_e, { relativePath, targetFolder }) => {
  if (!config.permissions.allowMoveRename) throw new Error('Move/rename permission is disabled.');
  const src = resolveInsideMusicDir(relativePath);
  const safeDir = path.join(...String(targetFolder).split(/[\\/]+/).map(sanitizeSegment));
  const destDir = resolveInsideMusicDir(safeDir);
  await fsp.mkdir(destDir, { recursive: true });
  const dest = path.join(destDir, path.basename(src));
  await fsp.rename(src, dest);
  addHistory('move_file', `Moved ${relativePath} -> ${path.join(safeDir, path.basename(src))}`);
  return path.join(safeDir, path.basename(src));
});

ipcMain.handle('rename-file', async (_e, { relativePath, newBaseName }) => {
  if (!config.permissions.allowMoveRename) throw new Error('Move/rename permission is disabled.');
  const src = resolveInsideMusicDir(relativePath);
  const ext = path.extname(src);
  const nextName = `${sanitizeSegment(newBaseName)}${ext}`;
  const dest = path.join(path.dirname(src), nextName);
  await fsp.rename(src, dest);
  addHistory('rename_file', `Renamed ${path.basename(src)} -> ${nextName}`);
  return path.relative(config.musicDir, dest);
});

ipcMain.handle('find-duplicates', async () => {
  const root = resolveInsideMusicDir('');
  const files = await listAudioFilesRecursive(root);
  const byHash = new Map();
  for (const file of files) {
    const buf = await fsp.readFile(path.join(root, file.relativePath));
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    const list = byHash.get(hash) || [];
    list.push(file);
    byHash.set(hash, list);
  }
  const dupes = Array.from(byHash.entries())
    .filter(([, list]) => list.length > 1)
    .map(([signature, list]) => ({ signature, files: list }));
  addHistory('find_duplicates', `Scanned ${files.length} files, found ${dupes.length} duplicate group(s).`);
  return dupes;
});

ipcMain.handle('export-m3u', async (_e, folderName = 'Playlist') => {
  const root = resolveInsideMusicDir('');
  const files = await listAudioFilesRecursive(root);
  const lines = ['#EXTM3U', `#PLAYLIST:${folderName}`];
  for (const f of files) {
    lines.push(`#EXTINF:-1,${path.parse(f.name).name}`);
    lines.push(f.relativePath);
  }
  const outName = `${sanitizeSegment(folderName)}.m3u`;
  const outPath = resolveInsideMusicDir(outName);
  await fsp.writeFile(outPath, lines.join('\n'), 'utf-8');
  addHistory('export_m3u', `Created M3U playlist: ${outName}`);
  return outName;
});

ipcMain.handle('create-zip', async (_e, folderName = 'AI-Music-Hub-Export') => {
  const root = resolveInsideMusicDir('');
  const outName = `${sanitizeSegment(folderName)}.zip`;
  const outPath = path.join(path.dirname(root), outName);
  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outPath);
    const archive = archiver('zip', { zlib: { level: 6 } });
    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);
    archive.directory(root, sanitizeSegment(folderName));
    archive.finalize();
  });
  addHistory('create_zip', `Created ZIP archive: ${outPath}`);
  return outPath;
});

ipcMain.handle('poll-commands', async () => {
  const data = await bridgeFetch('/api/bridge/commands');
  const results = [];
  for (const cmd of data.commands || []) {
    if (cmd.status !== 'pending') continue;
    try {
      if (cmd.type === 'open_folder' && config.permissions.allowOpenExplorer) {
        const target = resolveInsideMusicDir(cmd.payload?.relativePath || '');
        if (!fs.existsSync(target)) await fsp.mkdir(target, { recursive: true });
        await shell.openPath(target);
        addHistory('bridge_open', `Opened folder from AI Hub: ${cmd.payload?.relativePath || 'Root'}`);
      } else if (cmd.type === 'create_folder' && config.permissions.allowCreateFolder) {
        const target = resolveInsideMusicDir(cmd.payload?.relativePath || 'New Folder');
        await fsp.mkdir(target, { recursive: true });
        addHistory('bridge_folder', `Created folder from AI Hub: ${cmd.payload?.relativePath}`);
      } else if (
        cmd.type === 'queue_download' &&
        config.permissions.allowDownloads &&
        isAllowedUrl(cmd.payload?.url)
      ) {
        const subDir = resolveInsideMusicDir(sanitizeSegment(cmd.payload?.folder || 'Downloads'));
        await fsp.mkdir(subDir, { recursive: true });
        const dest = path.join(subDir, sanitizeSegment(cmd.payload?.fileName || 'track') + `.${cmd.payload?.format || 'mp3'}`);
        const res = await fetch(cmd.payload.url);
        if (res.ok) {
          const arrayBuf = await res.arrayBuffer();
          await fsp.writeFile(dest, Buffer.from(arrayBuf));
          addHistory('bridge_download', `Saved authorised file: ${path.relative(config.musicDir, dest)}`);
        }
      }
      await bridgeFetch(`/api/bridge/commands/${encodeURIComponent(cmd.id)}/ack`, { method: 'POST' });
      results.push({ id: cmd.id, status: 'completed' });
    } catch (err) {
      results.push({ id: cmd.id, status: 'failed', error: err.message });
    }
  }
  return results;
});

app.whenReady().then(() => {
  loadConfig();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

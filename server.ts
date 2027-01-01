import { ZipArchive } from 'archiver';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { v4 as uuid } from 'uuid';
import { runAssistantTurn } from './server/aiAgent.ts';
import {
  ALL_PERMISSIONS,
  cancelPendingFileAction,
  createPairingToken,
  createServerFolder,
  executePendingFileAction,
  findDuplicateDownloads,
  listServerFolders,
  logFileOp,
  requireBridgeAuth,
} from './server/bridge.ts';
import { Readable } from 'stream';
import {
  downloadManager,
  isAllowedAudioUrl,
  resolveSafeDownloadPath,
  sanitizeSegment,
} from './server/downloadManager.ts';
import { env, getProviderStatuses } from './server/env.ts';
import { findSimilarMusic, getTrendingMusic, searchAllSources } from './server/providers/aggregator.ts';
import { fetchReleaseDetail, searchAllReleases } from './server/providers/releases.ts';
import { generateM3U, streamPlaylistZip } from './server/smartFolder.ts';
import { store } from './server/store.ts';
import type {
  AudioFormat,
  BridgePermission,
  BridgeTokenRecord,
  MusicProject,
  Playlist,
  ReleaseType,
  SourcePlatform,
  TrackResult,
} from './server/types.ts';

dotenv.config();

const app = express();
app.use(express.json({ limit: '5mb' }));

// Health & Provider Status (never exposes secret keys)
app.get('/api/status', async (_req, res) => {
  await store.init();
  res.json({ ok: true, providers: getProviderStatuses() });
});

// Multi-source Track Search
app.get('/api/search', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim();
    if (!query) return res.status(400).json({ error: 'Query parameter "q" is required.' });
    const limit = Number(req.query.limit || 30);
    const onlyDownloadable = req.query.downloadable === 'true';
    const sourcesParam = req.query.sources
      ? String(req.query.sources).split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;
    const data = await searchAllSources({
      query,
      limit,
      onlyDownloadable,
      sources: sourcesParam as SourcePlatform[] | undefined,
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Search failed' });
  }
});

// Singles, EPs & Albums Release Search & Detail
app.get('/api/releases', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim();
    if (!query) return res.status(400).json({ error: 'Query parameter "q" is required.' });
    const type = (['all', 'single', 'ep', 'album', 'compilation'].includes(String(req.query.type))
      ? req.query.type
      : 'all') as ReleaseType | 'all';
    const onlyDownloadable = req.query.downloadable === 'true';
    const limit = Number(req.query.limit || 24);
    res.json(await searchAllReleases(query, type, onlyDownloadable, limit));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Release search failed' });
  }
});

app.get('/api/releases/:source/:id', async (req, res) => {
  try {
    const release = await fetchReleaseDetail(req.params.source, req.params.id);
    res.json({ release });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load release' });
  }
});

app.get('/api/releases/:source/:id/zip', async (req, res) => {
  try {
    const release = await fetchReleaseDetail(req.params.source, req.params.id);
    const format = (['mp3', 'flac', 'wav', 'm4a', 'ogg'].includes(String(req.query.format))
      ? req.query.format
      : 'mp3') as AudioFormat;
    const tempPlaylist: Playlist = {
      id: `release-${release.id}`,
      name: `${release.artist} - ${release.title} (${release.releaseType.toUpperCase()})`,
      description: release.licenseLabel,
      folderName: `${release.artist} - ${release.title}`,
      organiseBy: 'flat',
      tracks: release.tracks || [],
      shareId: 'release',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await streamPlaylistZip(tempPlaylist, res, format);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to export release' });
  }
});

app.get('/api/similar', async (req, res) => {
  try {
    const target = String(req.query.target || '').trim();
    if (!target) return res.status(400).json({ error: 'Query parameter "target" is required.' });
    const limit = Number(req.query.limit || 25);
    res.json(await findSimilarMusic(target, limit));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Similar search failed' });
  }
});

app.get('/api/trending', async (req, res) => {
  try {
    const region = String(req.query.region || 'South Africa');
    const limit = Number(req.query.limit || 16);
    const tracks = await getTrendingMusic(region, limit);
    res.json({ tracks });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load trending tracks' });
  }
});

// AI Music Projects & Chat
app.get('/api/projects', async (_req, res) => {
  res.json({ projects: await store.listProjects() });
});

app.post('/api/projects', async (req, res) => {
  const now = new Date().toISOString();
  const title = typeof req.body?.title === 'string' && req.body.title.trim()
    ? req.body.title.trim().slice(0, 80)
    : 'New Music Project';
  const project: MusicProject = {
    id: uuid(),
    title,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
  await store.saveProject(project);
  res.status(201).json({ project });
});

app.delete('/api/projects/:id', async (req, res) => {
  await store.deleteProject(req.params.id);
  res.json({ ok: true });
});

app.post('/api/projects/:id/chat', async (req, res) => {
  try {
    let project = await store.getProject(req.params.id);
    if (!project) {
      const now = new Date().toISOString();
      project = {
        id: req.params.id,
        title: 'New Music Project',
        messages: [],
        createdAt: now,
        updatedAt: now,
      };
    }
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) return res.status(400).json({ error: 'Prompt is required.' });
    const editMessageId = typeof req.body?.editMessageId === 'string' ? req.body.editMessageId : undefined;
    const result = await runAssistantTurn(project, prompt, editMessageId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'AI assistant error' });
  }
});

// Confirm / Cancel AI File Management Actions
app.post('/api/desktop/actions/:id/confirm', async (req, res) => {
  try {
    const result = await executePendingFileAction(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Action execution failed' });
  }
});

app.post('/api/desktop/actions/:id/cancel', async (req, res) => {
  try {
    const action = await cancelPendingFileAction(req.params.id);
    res.json({ action });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Cancel failed' });
  }
});

// File Management Overview & Folder Controls
app.get('/api/files/overview', async (_req, res) => {
  const [folders, logs, pendingActions, savedLinks, preferredDesktopDir, desktopCommands] =
    await Promise.all([
      listServerFolders(),
      store.listFileLogs(),
      store.listPendingActions(),
      store.listSavedLinks(),
      store.getPreferredDesktopDir(),
      store.listDesktopCommands(),
    ]);
  res.json({ folders, logs, pendingActions, savedLinks, preferredDesktopDir, desktopCommands });
});

app.post('/api/files/folders', async (req, res) => {
  try {
    const folderName = typeof req.body?.folderName === 'string' ? req.body.folderName.trim() : '';
    const created = await createServerFolder(folderName, 'web_app');
    res.status(201).json({ folder: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Folder creation failed' });
  }
});

app.post('/api/files/duplicates', async (_req, res) => {
  const groups = await findDuplicateDownloads();
  await logFileOp('find_duplicates', 'web_app', `Scanned library: ${groups.length} duplicate group(s)`, 'completed');
  res.json({ groups });
});

app.post('/api/files/preferred-dir', async (req, res) => {
  const dir = typeof req.body?.dir === 'string' ? req.body.dir.trim().slice(0, 200) : '';
  if (!dir) return res.status(400).json({ error: 'Directory path is required.' });
  const saved = await store.setPreferredDesktopDir(dir);
  res.json({ preferredDesktopDir: saved });
});

// Bridge Token Management (Web App)
app.get('/api/bridge/tokens', async (_req, res) => {
  const tokens = await store.listBridgeTokens();
  const safe = tokens.map(({ tokenHash: _omit, ...rest }) => rest);
  res.json({ tokens: safe, availablePermissions: ALL_PERMISSIONS });
});

app.post('/api/bridge/tokens', async (req, res) => {
  const label = typeof req.body?.label === 'string' ? req.body.label : 'Browser / Desktop Client';
  const clientType = (['chrome', 'edge', 'windows_desktop', 'android'].includes(String(req.body?.clientType))
    ? req.body.clientType
    : 'chrome') as BridgeTokenRecord['clientType'];
  const permissions = Array.isArray(req.body?.permissions)
    ? (req.body.permissions as BridgePermission[])
    : ALL_PERMISSIONS;
  const created = await createPairingToken(label, clientType, permissions);
  res.status(201).json(created);
});

app.post('/api/bridge/tokens/:id/revoke', async (req, res) => {
  const record = await store.revokeBridgeToken(req.params.id);
  if (!record) return res.status(404).json({ error: 'Token not found.' });
  res.json({ ok: true });
});

// Authenticated Bridge Endpoints (Chrome, Edge & Windows Desktop Companion)
app.get('/api/bridge/status', requireBridgeAuth(), async (req, res) => {
  const token = (req as express.Request & { bridgeToken?: BridgeTokenRecord }).bridgeToken;
  res.json({
    connected: true,
    clientType: token?.clientType,
    label: token?.label,
    permissions: token?.permissions || [],
  });
});

app.get('/api/bridge/playlists', requireBridgeAuth('read_library'), async (_req, res) => {
  const playlists = await store.listPlaylists();
  res.json({
    playlists: playlists.map((p) => ({
      id: p.id,
      name: p.name,
      folderName: p.folderName,
      trackCount: p.tracks.length,
      shareId: p.shareId,
    })),
  });
});

app.get('/api/bridge/downloads', requireBridgeAuth('read_library'), async (_req, res) => {
  const downloads = await store.listDownloads();
  res.json({
    downloads: downloads.slice(0, 30).map((d) => ({
      id: d.id,
      fileName: d.fileName,
      status: d.status,
      progress: d.progress,
      format: d.format,
      relativePath: d.relativePath,
    })),
  });
});

app.post('/api/bridge/links', requireBridgeAuth('send_links'), async (req, res) => {
  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : url;
  const sourceBrowser = req.body?.sourceBrowser === 'edge' ? 'edge' : 'chrome';
  const action = ['assistant', 'download', 'save_metadata'].includes(req.body?.action)
    ? req.body.action
    : 'assistant';

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return res.status(400).json({ error: 'Only http/https music links are accepted.' });
    }
  } catch {
    return res.status(400).json({ error: 'Invalid URL.' });
  }

  const saved = await store.saveLink({
    id: uuid(),
    url,
    title,
    sourceBrowser,
    action,
    createdAt: new Date().toISOString(),
  });
  await logFileOp(
    'send_link',
    sourceBrowser === 'edge' ? 'edge_extension' : 'chrome_extension',
    `Sent link (${action}): ${title}`,
    'completed',
    url
  );
  res.status(201).json({ link: saved });
});

app.get('/api/bridge/commands', requireBridgeAuth('open_explorer'), async (_req, res) => {
  const commands = await store.listDesktopCommands();
  res.json({ commands: commands.filter((c) => c.status === 'pending') });
});

app.post('/api/bridge/commands/:id/ack', requireBridgeAuth('open_explorer'), async (req, res) => {
  const commands = await store.listDesktopCommands();
  const cmd = commands.find((c) => c.id === req.params.id);
  if (!cmd) return res.status(404).json({ error: 'Command not found.' });
  cmd.status = 'completed';
  cmd.completedAt = new Date().toISOString();
  await store.saveDesktopCommand(cmd);
  res.json({ ok: true });
});

// Downloadable Extension & Windows Companion ZIP Packages
app.get('/api/integrations/extension.zip', async (_req, res) => {
  const extDir = path.resolve(process.cwd(), 'extensions', 'chromium-companion');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="ai-music-hub-chrome-edge-extension.zip"');
  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.pipe(res);
  archive.directory(extDir, 'ai-music-hub-extension');
  await archive.finalize();
});

app.get('/api/integrations/desktop.zip', async (_req, res) => {
  const deskDir = path.resolve(process.cwd(), 'desktop', 'windows-companion');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="ai-music-hub-windows-companion.zip"');
  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.pipe(res);
  archive.directory(deskDir, 'ai-music-hub-windows-companion');
  await archive.finalize();
});

app.get('/api/integrations/android.zip', async (_req, res) => {
  const androidDir = path.resolve(process.cwd(), 'mobile', 'android-companion');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="ai-music-hub-android-companion.zip"');
  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.pipe(res);
  archive.directory(androidDir, 'ai-music-hub-android-companion');
  await archive.finalize();
});

// Playlists & Smart Folder Sharing
app.get('/api/playlists', async (_req, res) => {
  res.json({ playlists: await store.listPlaylists() });
});

app.post('/api/playlists', async (req, res) => {
  const now = new Date().toISOString();
  const name = typeof req.body?.name === 'string' && req.body.name.trim()
    ? req.body.name.trim().slice(0, 80)
    : 'Untitled Playlist';
  const folderName = typeof req.body?.folderName === 'string' && req.body.folderName.trim()
    ? req.body.folderName.trim().slice(0, 64)
    : name;
  const organiseBy = ['artist', 'genre', 'flat'].includes(req.body?.organiseBy)
    ? req.body.organiseBy
    : 'artist';
  const playlist: Playlist = {
    id: uuid(),
    name,
    description: typeof req.body?.description === 'string' ? req.body.description.slice(0, 240) : '',
    folderName,
    organiseBy,
    tracks: Array.isArray(req.body?.tracks) ? (req.body.tracks as TrackResult[]) : [],
    shareId: uuid().slice(0, 10),
    createdAt: now,
    updatedAt: now,
  };
  await store.savePlaylist(playlist);
  res.status(201).json({ playlist });
});

app.put('/api/playlists/:id', async (req, res) => {
  const existing = await store.getPlaylist(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Playlist not found.' });
  const updated: Playlist = {
    ...existing,
    name: typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : existing.name,
    description: typeof req.body?.description === 'string' ? req.body.description.slice(0, 240) : existing.description,
    folderName: typeof req.body?.folderName === 'string' ? req.body.folderName.trim().slice(0, 64) : existing.folderName,
    organiseBy: ['artist', 'genre', 'flat'].includes(req.body?.organiseBy) ? req.body.organiseBy : existing.organiseBy,
    tracks: Array.isArray(req.body?.tracks) ? (req.body.tracks as TrackResult[]) : existing.tracks,
    id: existing.id,
    shareId: existing.shareId,
    updatedAt: new Date().toISOString(),
  };
  await store.savePlaylist(updated);
  res.json({ playlist: updated });
});

app.delete('/api/playlists/:id', async (req, res) => {
  await store.deletePlaylist(req.params.id);
  res.json({ ok: true });
});

app.get('/api/playlists/:id/m3u', async (req, res) => {
  const playlist = await store.getPlaylist(req.params.id);
  if (!playlist) return res.status(404).json({ error: 'Playlist not found.' });
  const m3u = generateM3U(playlist, false);
  const safeName = playlist.folderName.replace(/[^a-zA-Z0-9_\- ]/g, '').trim() || 'playlist';
  res.setHeader('Content-Type', 'audio/x-mpegurl');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}.m3u"`);
  res.send(m3u);
});

app.get('/api/playlists/:id/zip', async (req, res) => {
  const playlist = await store.getPlaylist(req.params.id);
  if (!playlist) return res.status(404).json({ error: 'Playlist not found.' });
  const format = (['mp3', 'flac', 'wav', 'm4a', 'ogg'].includes(String(req.query.format))
    ? req.query.format
    : 'mp3') as AudioFormat;
  await streamPlaylistZip(playlist, res, format);
});

app.get('/api/share/:shareId', async (req, res) => {
  const playlist = await store.getPlaylistByShareId(req.params.shareId);
  if (!playlist) return res.status(404).json({ error: 'Shared playlist not found.' });
  res.json({ playlist });
});

// Download Manager + Real-Time SSE Progress + Audio Streaming
app.get('/api/downloads', async (_req, res) => {
  res.json({ downloads: await store.listDownloads() });
});

app.get('/api/downloads/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const onJob = (job: unknown) => {
    res.write(`data: ${JSON.stringify(job)}\n\n`);
  };
  downloadManager.on('job', onJob);
  req.on('close', () => {
    downloadManager.off('job', onJob);
  });
});

app.post('/api/downloads', async (req, res) => {
  try {
    const rawTracks = Array.isArray(req.body?.tracks)
      ? req.body.tracks
      : req.body?.track
      ? [req.body.track]
      : [];
    const tracks = rawTracks as TrackResult[];
    const format = (['mp3', 'flac', 'wav', 'm4a', 'ogg'].includes(String(req.body?.format))
      ? req.body.format
      : 'mp3') as AudioFormat;
    const folderCategory =
      typeof req.body?.folderCategory === 'string' ? req.body.folderCategory.slice(0, 64) : undefined;

    if (!tracks.length) return res.status(400).json({ error: 'No tracks provided.' });

    const queued = [];
    const skipped = [];
    for (const track of tracks) {
      if (!track || !track.downloadable) {
        skipped.push({ trackId: track?.id, title: track?.title, officialUrl: track?.officialUrl });
        continue;
      }
      queued.push(await downloadManager.queueTrack(track, format, folderCategory));
    }
    res.status(201).json({ queued, skipped });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Download failed' });
  }
});

app.post('/api/downloads/:id/pause', async (req, res) => {
  res.json({ job: await downloadManager.pauseJob(req.params.id) });
});

app.post('/api/downloads/:id/resume', async (req, res) => {
  res.json({ job: await downloadManager.resumeJob(req.params.id) });
});

app.post('/api/downloads/:id/retry', async (req, res) => {
  res.json({ job: await downloadManager.retryJob(req.params.id) });
});

app.delete('/api/downloads/:id', async (req, res) => {
  const job = await store.getDownload(req.params.id);
  if (job) {
    try {
      const safePath = resolveSafeDownloadPath(job.relativePath);
      if (fs.existsSync(safePath)) fs.unlinkSync(safePath);
    } catch {
      // Ignore if file already missing
    }
  }
  await store.deleteDownload(req.params.id);
  res.json({ ok: true });
});

app.post('/api/library/organise', async (req, res) => {
  const mode = ['genre_artist', 'artist', 'genre'].includes(req.body?.mode)
    ? req.body.mode
    : 'genre_artist';
  const result = await downloadManager.organiseLibrary(mode);
  await logFileOp(
    'organise_library',
    'web_app',
    `Organised ${result.moved} of ${result.total} file(s) by ${mode.replace('_', ' / ')}`,
    'completed'
  );
  res.json(result);
});

app.get('/api/downloads/:id/stream', async (req, res) => {
  const job = await store.getDownload(req.params.id);
  if (!job) return res.status(404).json({ error: 'Audio file not found.' });

  let safePath = '';
  try {
    safePath = resolveSafeDownloadPath(job.relativePath);
  } catch {
    return res.status(400).json({ error: 'Invalid file path.' });
  }

  if (!fs.existsSync(safePath)) {
    return res.status(404).json({ error: 'Audio file not found on disk.' });
  }

  const stat = fs.statSync(safePath);
  const ext = path.extname(safePath).toLowerCase();
  const mime =
    ext === '.flac'
      ? 'audio/flac'
      : ext === '.wav'
      ? 'audio/wav'
      : ext === '.m4a'
      ? 'audio/mp4'
      : ext === '.ogg'
      ? 'audio/ogg'
      : 'audio/mpeg';

  const range = req.headers.range;
  if (range) {
    const match = range.match(/bytes=(\d+)-(\d*)/);
    if (!match) return res.status(416).end();
    const start = parseInt(match[1], 10);
    const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
    if (start >= stat.size || start > end) return res.status(416).end();
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': mime,
    });
    fs.createReadStream(safePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': stat.size, 'Content-Type': mime });
    fs.createReadStream(safePath).pipe(res);
  }
});

// Direct Save-to-Device endpoint for completed library downloads
app.get('/api/downloads/:id/file', async (req, res) => {
  const job = await store.getDownload(req.params.id);
  if (!job) return res.status(404).json({ error: 'Audio file not found.' });
  let safePath = '';
  try {
    safePath = resolveSafeDownloadPath(job.relativePath);
  } catch {
    return res.status(400).json({ error: 'Invalid file path.' });
  }
  if (!fs.existsSync(safePath)) {
    return res.status(404).json({ error: 'Audio file missing on disk.' });
  }
  res.download(safePath, sanitizeSegment(path.parse(job.fileName).name) + `.${job.format}`);
});

// Ultra-fast direct stream proxy from authorised source straight to user's device Downloads folder
app.get('/api/download/direct', async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  const format = (['mp3', 'flac', 'wav', 'm4a', 'ogg'].includes(String(req.query.format))
    ? String(req.query.format)
    : 'mp3') as AudioFormat;
  const rawName = String(req.query.name || 'track').trim();
  const fileName = `${sanitizeSegment(rawName)}.${format}`;

  if (!rawUrl || !isAllowedAudioUrl(rawUrl)) {
    return res.status(400).json({ error: 'Only authorised audio sources can be downloaded directly.' });
  }

  const controller = new AbortController();
  const abortOnClose = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.on('close', abortOnClose);

  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const upstream = await fetch(rawUrl, {
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (upstream.url && !isAllowedAudioUrl(upstream.url)) {
      return res.status(403).json({ error: 'Redirect target rejected.' });
    }
    if (!upstream.ok || !upstream.body) {
      return res.status(502).json({ error: `Upstream audio returned HTTP ${upstream.status}` });
    }

    const mimeMap: Record<AudioFormat, string> = {
      mp3: 'audio/mpeg',
      flac: 'audio/flac',
      wav: 'audio/wav',
      m4a: 'audio/mp4',
      ogg: 'audio/ogg',
    };
    const asciiName = fileName.replace(/[^\x20-\x7E"]/g, '_').replace(/"/g, '');
    res.setHeader('Content-Type', upstream.headers.get('content-type') || mimeMap[format]);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
    );
    const cl = upstream.headers.get('content-length');
    if (cl) res.setHeader('Content-Length', cl);

    const stream = Readable.fromWeb(upstream.body as never);
    stream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    stream.pipe(res);
  } catch (err) {
    clearTimeout(timeout);
    if (!res.headersSent) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Direct download failed' });
    }
  } finally {
    res.off('close', abortOnClose);
  }
});

async function startServer() {
  await store.init();

  if (env.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`AI Music Hub server listening on http://localhost:${env.port}`);
  });
}

void startServer();

import { ZipArchive } from 'archiver';
import fs from 'fs';
import type { Response } from 'express';
import { downloadManager, resolveSafeDownloadPath, sanitizeSegment } from './downloadManager.ts';
import { store } from './store.ts';
import type { AudioFormat, Playlist, TrackResult } from './types.ts';

export function generateM3U(playlist: Playlist, useLocalPaths = false): string {
  const lines = ['#EXTM3U', `#PLAYLIST:${playlist.name}`];
  for (const track of playlist.tracks) {
    const duration = track.durationSec || -1;
    lines.push(`#EXTINF:${duration},${track.artist} - ${track.title}`);
    if (useLocalPaths && track.downloadable) {
      const safeArtist = sanitizeSegment(track.artist);
      const safeFile = `${safeArtist} - ${sanitizeSegment(track.title)}.${track.availableFormats[0] || 'mp3'}`;
      const rel = playlist.organiseBy === 'artist' ? `${safeArtist}/${safeFile}` : safeFile;
      lines.push(rel);
    } else {
      lines.push(track.previewUrl || track.officialUrl);
    }
  }
  return lines.join('\n');
}

export async function ensurePlaylistTracksDownloaded(
  playlist: Playlist,
  format: AudioFormat = 'mp3'
): Promise<{
  downloadedFiles: Array<{ track: TrackResult; localPath: string; fileName: string }>;
  streamingOnly: TrackResult[];
}> {
  const downloadedFiles: Array<{ track: TrackResult; localPath: string; fileName: string }> = [];
  const streamingOnly: TrackResult[] = [];
  const existingDownloads = await store.listDownloads();

  for (const track of playlist.tracks) {
    if (!track.downloadable) {
      streamingOnly.push(track);
      continue;
    }

    const existing = existingDownloads.find((d) => {
      if (d.trackId !== track.id || d.status !== 'completed') return false;
      try {
        return fs.existsSync(resolveSafeDownloadPath(d.relativePath));
      } catch {
        return false;
      }
    });

    if (existing) {
      downloadedFiles.push({
        track,
        localPath: resolveSafeDownloadPath(existing.relativePath),
        fileName: existing.fileName,
      });
      continue;
    }

    try {
      const { job } = await downloadManager.queueTrack(track, format, playlist.folderName);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          downloadManager.off('job', checkDone);
          resolve();
        }, 45_000);
        const checkDone = (updated: { id: string; status: string }) => {
          if (updated.id === job.id && (updated.status === 'completed' || updated.status === 'failed')) {
            clearTimeout(timer);
            downloadManager.off('job', checkDone);
            resolve();
          }
        };
        downloadManager.on('job', checkDone);
      });

      const refreshed = await store.getDownload(job.id);
      if (refreshed?.status === 'completed') {
        const safePath = resolveSafeDownloadPath(refreshed.relativePath);
        if (fs.existsSync(safePath)) {
          downloadedFiles.push({ track, localPath: safePath, fileName: refreshed.fileName });
          continue;
        }
      }
    } catch {
      // Fall through to official streaming link manifest
    }

    streamingOnly.push(track);
  }

  return { downloadedFiles, streamingOnly };
}

export async function streamPlaylistZip(
  playlist: Playlist,
  res: Response,
  format: AudioFormat = 'mp3'
): Promise<void> {
  const safeFolder = sanitizeSegment(playlist.folderName || playlist.name);
  const rootFolder = `Music/${safeFolder}`;
  const { downloadedFiles, streamingOnly } = await ensurePlaylistTracksDownloaded(playlist, format);

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFolder}.zip"`);

  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.on('error', (err) => {
    console.error('Archive error:', err);
    if (!res.headersSent) res.status(500).json({ error: 'ZIP generation failed' });
  });
  archive.pipe(res);

  const m3uLines = ['#EXTM3U', `#PLAYLIST:${playlist.name}`];

  for (const item of downloadedFiles) {
    const subFolder =
      playlist.organiseBy === 'artist'
        ? sanitizeSegment(item.track.artist)
        : playlist.organiseBy === 'genre'
        ? sanitizeSegment(item.track.genre)
        : '';

    const relativeInPlaylist = subFolder ? `${subFolder}/${item.fileName}` : item.fileName;
    archive.file(item.localPath, { name: `${rootFolder}/${relativeInPlaylist}` });
    m3uLines.push(`#EXTINF:${item.track.durationSec || -1},${item.track.artist} - ${item.track.title}`);
    m3uLines.push(relativeInPlaylist);
  }

  if (streamingOnly.length > 0) {
    const linksReport = [
      `PLAYLIST: ${playlist.name}`,
      `NOTE: Commercial or non-downloadable tracks are listed below as official streaming links rather than audio files.`,
      '',
      ...streamingOnly.map(
        (t, idx) =>
          `${idx + 1}. ${t.artist} - ${t.title} [${t.source.toUpperCase()}]\n   Official Link: ${t.officialUrl}`
      ),
    ].join('\n');
    archive.append(linksReport, { name: `${rootFolder}/Official-Streaming-Links.txt` });
  }

  const licenseInfo = downloadedFiles
    .map(
      (f) =>
        `${f.fileName} | Source: ${f.track.source} | License: ${f.track.licenseLabel} ${f.track.licenseUrl || ''}`
    )
    .join('\n');
  if (licenseInfo) {
    archive.append(licenseInfo, { name: `${rootFolder}/LICENSES.txt` });
  }

  archive.append(m3uLines.join('\n'), { name: `${rootFolder}/Playlist.m3u` });
  await archive.finalize();
}

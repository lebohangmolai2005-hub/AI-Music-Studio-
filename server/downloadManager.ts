import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { EventEmitter } from 'events';
import { Readable } from 'stream';
import { v4 as uuid } from 'uuid';
import { DOWNLOADS_ROOT, store } from './store.ts';
import type { AudioFormat, DownloadJob, TrackResult } from './types.ts';

const ALLOWED_DOWNLOAD_HOSTS = ['archive.org', 'jamendo.com', 'upload.wikimedia.org'];

export function isAllowedAudioUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return ALLOWED_DOWNLOAD_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  } catch {
    return false;
  }
}

export function resolveSafeDownloadPath(relativePath: string): string {
  const baseResolved = path.resolve(DOWNLOADS_ROOT);
  const fullResolved = path.resolve(baseResolved, relativePath);
  if (!fullResolved.startsWith(baseResolved + path.sep)) {
    throw new Error('Invalid destination path');
  }
  return fullResolved;
}

export function sanitizeSegment(input: string): string {
  const cleaned = (input || 'Unknown')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\.+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
  return cleaned || 'Unknown';
}

class DownloadManager extends EventEmitter {
  private controllers = new Map<string, AbortController>();

  private emitUpdate(job: DownloadJob) {
    this.emit('job', { ...job });
  }

  async queueTrack(
    track: TrackResult,
    preferredFormat: AudioFormat = 'mp3',
    folderCategory?: string
  ): Promise<{ job: DownloadJob; duplicate: boolean }> {
    if (!track.downloadable || !track.downloadOptions.length) {
      throw new Error(
        `"${track.title}" by ${track.artist} is streaming-only. Open the official link instead.`
      );
    }

    const existing = (await store.listDownloads()).find(
      (d) =>
        d.status === 'completed' &&
        (d.trackId === track.id ||
          (d.track.title.toLowerCase() === track.title.toLowerCase() &&
            d.track.artist.toLowerCase() === track.artist.toLowerCase())) &&
        d.format === preferredFormat
    );
    if (existing) {
      return { job: existing, duplicate: true };
    }

    const option =
      track.downloadOptions.find((o) => o.format === preferredFormat) || track.downloadOptions[0];

    if (!isAllowedAudioUrl(option.url)) {
      throw new Error('Audio download host is not on the authorised catalog allowlist.');
    }

    const safeGenre = sanitizeSegment(folderCategory || track.genre || 'Music');
    const safeArtist = sanitizeSegment(track.artist);
    const fileName = `${safeArtist} - ${sanitizeSegment(track.title)}.${option.format}`;
    const relativePath = path.join(safeGenre, safeArtist, fileName);
    const localPath = resolveSafeDownloadPath(relativePath);

    await fsp.mkdir(path.dirname(localPath), { recursive: true });

    const now = new Date().toISOString();
    const job: DownloadJob = {
      id: uuid(),
      trackId: track.id,
      track,
      format: option.format,
      status: 'queued',
      bytesReceived: 0,
      totalBytes: 0,
      progress: 0,
      fileName,
      localPath,
      relativePath,
      folderCategory: safeGenre,
      createdAt: now,
      updatedAt: now,
    };

    await store.saveDownload(job);
    this.emitUpdate(job);
    void this.startJob(job.id, option.url, false);
    return { job, duplicate: false };
  }

  async startJob(jobId: string, overrideUrl?: string, resume = false): Promise<void> {
    const job = await store.getDownload(jobId);
    if (!job) return;

    const option =
      job.track.downloadOptions.find((o) => o.format === job.format) || job.track.downloadOptions[0];
    const candidateOptions = overrideUrl
      ? [{ format: job.format, url: overrideUrl, qualityLabel: job.format.toUpperCase() }]
      : [option, ...job.track.downloadOptions.filter((o) => o.url !== option?.url)].filter(
          (o): o is NonNullable<typeof o> => Boolean(o?.url)
        );

    const allowedCandidates = candidateOptions.filter((o) => isAllowedAudioUrl(o.url));
    if (!allowedCandidates.length) {
      job.status = 'failed';
      job.error = 'Authorised download URL unavailable or rejected.';
      job.updatedAt = new Date().toISOString();
      await store.saveDownload(job);
      this.emitUpdate(job);
      return;
    }

    const safePath = resolveSafeDownloadPath(job.relativePath);
    const controller = new AbortController();
    this.controllers.set(jobId, controller);

    try {
      let existingBytes = 0;
      if (resume && fs.existsSync(safePath)) {
        existingBytes = fs.statSync(safePath).size;
      }

      job.status = 'downloading';
      job.error = undefined;
      job.updatedAt = new Date().toISOString();
      await store.saveDownload(job);
      this.emitUpdate(job);

      let response: Response | null = null;
      let lastErr: Error | null = null;
      for (const candidate of allowedCandidates) {
        try {
          const headers: Record<string, string> = {};
          if (resume && existingBytes > 0 && candidate.format === job.format) {
            headers.Range = `bytes=${existingBytes}-`;
          }
          const attempt = await fetch(candidate.url, {
            headers,
            redirect: 'follow',
            signal: controller.signal,
          });
          if (attempt.url && !isAllowedAudioUrl(attempt.url)) {
            throw new Error('Download redirect destination rejected.');
          }
          if ((attempt.ok || attempt.status === 206) && attempt.body) {
            response = attempt;
            if (candidate.format !== job.format) {
              job.format = candidate.format;
              job.fileName =
                sanitizeSegment(path.parse(job.fileName).name) + `.${candidate.format}`;
              job.relativePath = path.join(
                path.dirname(job.relativePath),
                job.fileName
              );
              job.localPath = resolveSafeDownloadPath(job.relativePath);
            }
            break;
          }
          lastErr = new Error(`Upstream HTTP ${attempt.status}`);
        } catch (err) {
          if (controller.signal.aborted) throw err;
          lastErr = err instanceof Error ? err : new Error('Upstream request failed');
        }
      }

      if (!response || !response.body) {
        throw lastErr || new Error('Could not reach any authorised audio source.');
      }

      const activePath = resolveSafeDownloadPath(job.relativePath);
      const supportsAppend = response.status === 206 && existingBytes > 0 && activePath === safePath;
      const contentLen = Number(response.headers.get('content-length') || 0);
      job.totalBytes = supportsAppend ? existingBytes + contentLen : contentLen;
      job.bytesReceived = supportsAppend ? existingBytes : 0;

      await fsp.mkdir(path.dirname(activePath), { recursive: true });
      const writeStream = fs.createWriteStream(activePath, {
        flags: supportsAppend ? 'a' : 'w',
      });

      const readable = Readable.fromWeb(response.body as never);
      let lastEmit = Date.now();

      await new Promise<void>((resolve, reject) => {
        readable.on('data', (chunk: Buffer) => {
          job.bytesReceived += chunk.length;
          if (job.totalBytes > 0) {
            job.progress = Math.min(99, Math.round((job.bytesReceived / job.totalBytes) * 100));
          }
          if (Date.now() - lastEmit > 120) {
            lastEmit = Date.now();
            this.emitUpdate(job);
          }
        });
        readable.on('error', reject);
        writeStream.on('error', reject);
        writeStream.on('finish', resolve);
        readable.pipe(writeStream);
      });

      job.status = 'completed';
      job.progress = 100;
      job.totalBytes = job.bytesReceived;
      job.updatedAt = new Date().toISOString();
      await store.saveDownload(job);
      this.emitUpdate(job);
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        job.status = 'paused';
      } else {
        job.status = 'failed';
        job.error = err instanceof Error ? err.message : 'Download failed';
      }
      job.updatedAt = new Date().toISOString();
      await store.saveDownload(job);
      this.emitUpdate(job);
    } finally {
      this.controllers.delete(jobId);
    }
  }

  async pauseJob(jobId: string): Promise<DownloadJob | undefined> {
    const controller = this.controllers.get(jobId);
    if (controller) controller.abort();
    const job = await store.getDownload(jobId);
    if (job && job.status !== 'completed') {
      job.status = 'paused';
      job.updatedAt = new Date().toISOString();
      await store.saveDownload(job);
      this.emitUpdate(job);
    }
    return job;
  }

  async resumeJob(jobId: string): Promise<DownloadJob | undefined> {
    void this.startJob(jobId, undefined, true);
    return store.getDownload(jobId);
  }

  async retryJob(jobId: string): Promise<DownloadJob | undefined> {
    void this.startJob(jobId, undefined, false);
    return store.getDownload(jobId);
  }

  async organiseLibrary(
    organiseBy: 'genre_artist' | 'artist' | 'genre' = 'genre_artist'
  ): Promise<{ total: number; moved: number }> {
    const downloads = await store.listDownloads();
    const completed = downloads.filter((d) => {
      try {
        return d.status === 'completed' && fs.existsSync(resolveSafeDownloadPath(d.relativePath));
      } catch {
        return false;
      }
    });

    let moved = 0;
    for (const job of completed) {
      const safeGenre = sanitizeSegment(job.track.genre || 'Uncategorised');
      const safeArtist = sanitizeSegment(job.track.artist || 'Unknown Artist');
      const safeFile = sanitizeSegment(path.parse(job.fileName).name) + `.${job.format}`;
      let nextRel = '';
      if (organiseBy === 'genre_artist') nextRel = path.join(safeGenre, safeArtist, safeFile);
      else if (organiseBy === 'artist') nextRel = path.join(safeArtist, safeFile);
      else nextRel = path.join(safeGenre, safeFile);

      if (nextRel === job.relativePath) continue;
      const oldFull = resolveSafeDownloadPath(job.relativePath);
      const nextFull = resolveSafeDownloadPath(nextRel);
      await fsp.mkdir(path.dirname(nextFull), { recursive: true });
      await fsp.rename(oldFull, nextFull);
      job.relativePath = nextRel;
      job.localPath = nextFull;
      job.fileName = safeFile;
      job.folderCategory = safeGenre;
      job.updatedAt = new Date().toISOString();
      await store.saveDownload(job);
      moved++;
    }

    return { total: completed.length, moved };
  }
}

export const downloadManager = new DownloadManager();

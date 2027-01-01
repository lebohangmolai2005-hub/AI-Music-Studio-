import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { v4 as uuid } from 'uuid';
import { downloadManager, resolveSafeDownloadPath, sanitizeSegment } from './downloadManager.ts';
import { DOWNLOADS_ROOT, store } from './store.ts';
import type {
  BridgePermission,
  BridgeTokenRecord,
  FileOperationLog,
  PendingFileAction,
} from './types.ts';

export const ALL_PERMISSIONS: BridgePermission[] = [
  'read_library',
  'send_links',
  'queue_downloads',
  'manage_files',
  'open_explorer',
];

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function createPairingToken(
  label: string,
  clientType: BridgeTokenRecord['clientType'],
  permissions: BridgePermission[]
): Promise<{ record: Omit<BridgeTokenRecord, 'tokenHash'>; rawToken: string }> {
  const rawToken = `amh_${crypto.randomBytes(24).toString('base64url')}`;
  const validPerms = permissions.filter((p) => ALL_PERMISSIONS.includes(p));
  const record: BridgeTokenRecord = {
    id: uuid(),
    label: label.trim().slice(0, 60) || 'Connected Client',
    clientType,
    tokenHash: hashToken(rawToken),
    tokenPrefix: rawToken.slice(0, 10),
    permissions: validPerms.length ? validPerms : ['read_library', 'send_links'],
    createdAt: new Date().toISOString(),
  };
  await store.saveBridgeToken(record);
  const { tokenHash: _omit, ...safeRecord } = record;
  return { record: safeRecord, rawToken };
}

export function requireBridgeAuth(requiredPermission?: BridgePermission) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return res.status(401).json({ error: 'Missing Authorization Bearer pairing token.' });
    }
    const tokenRecord = await store.findBridgeTokenByHash(hashToken(match[1].trim()));
    if (!tokenRecord) {
      return res.status(401).json({ error: 'Invalid or revoked pairing token.' });
    }
    if (requiredPermission && !tokenRecord.permissions.includes(requiredPermission)) {
      return res.status(403).json({
        error: `This token does not have "${requiredPermission}" permission.`,
      });
    }
    tokenRecord.lastSeenAt = new Date().toISOString();
    await store.saveBridgeToken(tokenRecord);
    (req as Request & { bridgeToken?: BridgeTokenRecord }).bridgeToken = tokenRecord;
    next();
  };
}

export async function logFileOp(
  action: FileOperationLog['action'],
  actor: FileOperationLog['actor'],
  summary: string,
  status: FileOperationLog['status'],
  targetPath?: string
): Promise<FileOperationLog> {
  return store.addFileLog({
    id: uuid(),
    action,
    actor,
    summary,
    targetPath,
    status,
    createdAt: new Date().toISOString(),
  });
}

// Compute SHA-256 duplicate groups across downloaded audio files
export async function findDuplicateDownloads(): Promise<
  Array<{
    signature: string;
    files: Array<{ id: string; fileName: string; relativePath: string; sizeBytes: number }>;
  }>
> {
  const downloads = await store.listDownloads();
  const completed = downloads.filter((d) => d.status === 'completed');
  const groups = new Map<
    string,
    Array<{ id: string; fileName: string; relativePath: string; sizeBytes: number }>
  >();

  for (const job of completed) {
    let key = `${job.track.artist.toLowerCase()}::${job.track.title.toLowerCase()}`;
    let sizeBytes = job.totalBytes || 0;
    try {
      const fullPath = resolveSafeDownloadPath(job.relativePath);
      if (fs.existsSync(fullPath)) {
        const stat = fs.statSync(fullPath);
        sizeBytes = stat.size;
        const hash = crypto.createHash('sha256');
        const buf = await fsp.readFile(fullPath);
        hash.update(buf);
        key = `sha256:${hash.digest('hex').slice(0, 16)}`;
      }
    } catch {
      // Fall back to normalized artist+title key
    }

    const list = groups.get(key) || [];
    list.push({
      id: job.id,
      fileName: job.fileName,
      relativePath: job.relativePath,
      sizeBytes,
    });
    groups.set(key, list);
  }

  return Array.from(groups.entries())
    .filter(([, files]) => files.length > 1)
    .map(([signature, files]) => ({ signature, files }));
}

export async function listServerFolders(): Promise<string[]> {
  await store.init();
  const folders = new Set<string>();
  const walk = async (dir: string, relPrefix = '') => {
    const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const rel = relPrefix ? path.join(relPrefix, entry.name) : entry.name;
      folders.add(rel);
      await walk(path.join(dir, entry.name), rel);
    }
  };
  await walk(DOWNLOADS_ROOT);
  return Array.from(folders).sort();
}

export async function createServerFolder(
  folderPath: string,
  actor: FileOperationLog['actor'] = 'web_app'
): Promise<string> {
  const parts = folderPath
    .split(/[\\/]+/)
    .map((p) => sanitizeSegment(p))
    .filter((p) => p && p !== 'Unknown');
  if (!parts.length) throw new Error('Provide a valid folder name.');
  const rel = path.join(...parts);
  const full = resolveSafeDownloadPath(rel);
  await fsp.mkdir(full, { recursive: true });
  await logFileOp('create_folder', actor, `Created folder "${rel}"`, 'completed', rel);
  return rel;
}

export async function executePendingFileAction(
  actionId: string
): Promise<{ action: PendingFileAction; message: string }> {
  const action = await store.getPendingAction(actionId);
  if (!action) throw new Error('Action not found.');
  if (action.status !== 'pending') {
    return { action, message: `Action already ${action.status}.` };
  }

  let message = '';
  try {
    if (action.action === 'create_folder') {
      const folderName = String(action.payload.folderName || 'New Folder');
      const created = await createServerFolder(folderName, 'ai_assistant');
      // Also enqueue for Windows Desktop Companion if connected
      await store.saveDesktopCommand({
        id: uuid(),
        type: 'create_folder',
        payload: { relativePath: created },
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      message = `Created folder "${created}" in your library storage and queued it for the Windows Desktop Companion.`;
    } else if (action.action === 'move_files') {
      const targetFolder = String(action.payload.targetFolder || 'Collection');
      const matchQuery = String(action.payload.matchQuery || '').toLowerCase();
      const safeFolder = await createServerFolder(targetFolder, 'ai_assistant');
      const downloads = await store.listDownloads();
      let moved = 0;

      for (const job of downloads) {
        if (job.status !== 'completed') continue;
        const haystack = `${job.track.title} ${job.track.artist} ${job.track.genre} ${job.track.album}`.toLowerCase();
        if (matchQuery && !haystack.includes(matchQuery)) continue;

        const nextRel = path.join(safeFolder, job.fileName);
        if (nextRel === job.relativePath) continue;
        const oldFull = resolveSafeDownloadPath(job.relativePath);
        const nextFull = resolveSafeDownloadPath(nextRel);
        if (fs.existsSync(oldFull)) {
          await fsp.mkdir(path.dirname(nextFull), { recursive: true });
          await fsp.rename(oldFull, nextFull);
          job.relativePath = nextRel;
          job.localPath = nextFull;
          job.folderCategory = safeFolder;
          job.updatedAt = new Date().toISOString();
          await store.saveDownload(job);
          moved++;
        }
      }

      await logFileOp(
        'move_files',
        'ai_assistant',
        `Moved ${moved} track(s) into "${safeFolder}"`,
        'completed',
        safeFolder
      );
      message = `Moved ${moved} downloaded track(s) into "${safeFolder}".`;
    } else if (action.action === 'organise_library') {
      const mode = (['genre_artist', 'artist', 'genre'].includes(String(action.payload.mode))
        ? action.payload.mode
        : 'genre_artist') as 'genre_artist' | 'artist' | 'genre';
      const result = await downloadManager.organiseLibrary(mode);
      await logFileOp(
        'organise_library',
        'ai_assistant',
        `Organised ${result.moved} of ${result.total} files by ${mode.replace('_', ' / ')}`,
        'completed'
      );
      message = `Organised ${result.moved} of ${result.total} downloaded files by ${mode.replace('_', ' / ')}.`;
    } else if (action.action === 'rename_file') {
      const downloadId = String(action.payload.downloadId || '');
      const newName = String(action.payload.newName || '');
      const job = await store.getDownload(downloadId);
      if (!job) throw new Error('Track file not found.');
      const safeStem = sanitizeSegment(newName);
      const nextFileName = `${safeStem}.${job.format}`;
      const dir = path.dirname(job.relativePath);
      const nextRel = path.join(dir, nextFileName);
      const oldFull = resolveSafeDownloadPath(job.relativePath);
      const nextFull = resolveSafeDownloadPath(nextRel);
      if (!fs.existsSync(oldFull)) throw new Error('Audio file missing on disk.');
      await fsp.rename(oldFull, nextFull);
      job.fileName = nextFileName;
      job.relativePath = nextRel;
      job.localPath = nextFull;
      job.updatedAt = new Date().toISOString();
      await store.saveDownload(job);
      await logFileOp('rename_file', 'ai_assistant', `Renamed file to "${nextFileName}"`, 'completed', nextRel);
      message = `Renamed file to "${nextFileName}".`;
    } else if (action.action === 'open_explorer') {
      const subPath = String(action.payload.relativePath || '');
      const cmd = await store.saveDesktopCommand({
        id: uuid(),
        type: 'open_folder',
        payload: { relativePath: subPath },
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      await logFileOp(
        'open_explorer',
        'ai_assistant',
        `Queued Windows File Explorer open request for "${subPath || 'Music Root'}"`,
        'queued_desktop',
        subPath
      );
      message = `Sent open-folder command (${cmd.id.slice(0, 8)}) to your paired Windows Desktop Companion. Ensure it is running on Windows to open File Explorer.`;
    } else if (action.action === 'create_zip') {
      const playlistId = String(action.payload.playlistId || '');
      await logFileOp('create_zip', 'ai_assistant', `ZIP archive ready for playlist ${playlistId}`, 'completed');
      message = 'Use the Download ZIP button on your playlist to save the archive.';
    }

    action.status = 'executed';
    action.resultMessage = message;
    await store.savePendingAction(action);
    return { action, message };
  } catch (err) {
    action.status = 'cancelled';
    action.resultMessage = err instanceof Error ? err.message : 'Execution failed';
    await store.savePendingAction(action);
    throw err;
  }
}

export async function cancelPendingFileAction(actionId: string): Promise<PendingFileAction> {
  const action = await store.getPendingAction(actionId);
  if (!action) throw new Error('Action not found.');
  action.status = 'cancelled';
  action.resultMessage = 'Cancelled by user.';
  await store.savePendingAction(action);
  await logFileOp(
    action.action,
    'web_app',
    `Cancelled: ${action.summary}`,
    'cancelled'
  );
  return action;
}

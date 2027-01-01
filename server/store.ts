import fs from 'fs/promises';
import path from 'path';
import { env } from './env.ts';
import type {
  BridgeTokenRecord,
  DesktopCommand,
  DownloadJob,
  FileOperationLog,
  MusicProject,
  PendingFileAction,
  Playlist,
  SavedLinkRecord,
} from './types.ts';

interface PersistedState {
  projects: MusicProject[];
  playlists: Playlist[];
  downloads: DownloadJob[];
  bridgeTokens: BridgeTokenRecord[];
  fileLogs: FileOperationLog[];
  pendingActions: PendingFileAction[];
  desktopCommands: DesktopCommand[];
  savedLinks: SavedLinkRecord[];
  preferredDesktopDir: string;
}

export const DOWNLOADS_ROOT = path.join(env.storageDir, 'downloads');
export const EXPORTS_ROOT = path.join(env.storageDir, 'exports');

class DataStore {
  private stateFile: string;
  private cache: PersistedState = {
    projects: [],
    playlists: [],
    downloads: [],
    bridgeTokens: [],
    fileLogs: [],
    pendingActions: [],
    desktopCommands: [],
    savedLinks: [],
    preferredDesktopDir: 'D:\\Music\\AI Music Hub\\',
  };
  private initialized = false;
  private writeQueue: Promise<void> = Promise.resolve();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.stateFile = path.join(env.storageDir, 'db.json');
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    await fs.mkdir(DOWNLOADS_ROOT, { recursive: true });
    await fs.mkdir(EXPORTS_ROOT, { recursive: true });

    try {
      const raw = await fs.readFile(this.stateFile, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      this.cache = {
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
        downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
        bridgeTokens: Array.isArray(parsed.bridgeTokens) ? parsed.bridgeTokens : [],
        fileLogs: Array.isArray(parsed.fileLogs) ? parsed.fileLogs : [],
        pendingActions: Array.isArray(parsed.pendingActions) ? parsed.pendingActions : [],
        desktopCommands: Array.isArray(parsed.desktopCommands) ? parsed.desktopCommands : [],
        savedLinks: Array.isArray(parsed.savedLinks) ? parsed.savedLinks : [],
        preferredDesktopDir:
          typeof parsed.preferredDesktopDir === 'string'
            ? parsed.preferredDesktopDir
            : 'D:\\Music\\AI Music Hub\\',
      };
    } catch {
      await this.flushDisk();
    }
    this.initialized = true;
  }

  private async flushDisk(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    const snapshot = JSON.stringify(this.cache);
    this.writeQueue = this.writeQueue.then(async () => {
      const tempPath = `${this.stateFile}.tmp`;
      await fs.writeFile(tempPath, snapshot, 'utf-8');
      await fs.rename(tempPath, this.stateFile);
    });
    return this.writeQueue;
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushDisk();
    }, 350);
  }

  // Projects
  async listProjects(): Promise<MusicProject[]> {
    await this.init();
    return [...this.cache.projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getProject(id: string): Promise<MusicProject | undefined> {
    await this.init();
    return this.cache.projects.find((p) => p.id === id);
  }

  async saveProject(project: MusicProject): Promise<MusicProject> {
    await this.init();
    const idx = this.cache.projects.findIndex((p) => p.id === project.id);
    if (idx >= 0) this.cache.projects[idx] = project;
    else this.cache.projects.push(project);
    await this.flushDisk();
    return project;
  }

  async deleteProject(id: string): Promise<void> {
    await this.init();
    this.cache.projects = this.cache.projects.filter((p) => p.id !== id);
    await this.flushDisk();
  }

  // Playlists
  async listPlaylists(): Promise<Playlist[]> {
    await this.init();
    return [...this.cache.playlists].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getPlaylist(id: string): Promise<Playlist | undefined> {
    await this.init();
    return this.cache.playlists.find((p) => p.id === id);
  }

  async getPlaylistByShareId(shareId: string): Promise<Playlist | undefined> {
    await this.init();
    return this.cache.playlists.find((p) => p.shareId === shareId);
  }

  async savePlaylist(playlist: Playlist): Promise<Playlist> {
    await this.init();
    const idx = this.cache.playlists.findIndex((p) => p.id === playlist.id);
    if (idx >= 0) this.cache.playlists[idx] = playlist;
    else this.cache.playlists.push(playlist);
    await this.flushDisk();
    return playlist;
  }

  async deletePlaylist(id: string): Promise<void> {
    await this.init();
    this.cache.playlists = this.cache.playlists.filter((p) => p.id !== id);
    await this.flushDisk();
  }

  // Downloads
  async listDownloads(): Promise<DownloadJob[]> {
    await this.init();
    return [...this.cache.downloads].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getDownload(id: string): Promise<DownloadJob | undefined> {
    await this.init();
    return this.cache.downloads.find((d) => d.id === id);
  }

  async saveDownload(job: DownloadJob): Promise<DownloadJob> {
    await this.init();
    const idx = this.cache.downloads.findIndex((d) => d.id === job.id);
    if (idx >= 0) this.cache.downloads[idx] = job;
    else this.cache.downloads.push(job);
    this.scheduleFlush();
    return job;
  }

  async deleteDownload(id: string): Promise<void> {
    await this.init();
    this.cache.downloads = this.cache.downloads.filter((d) => d.id !== id);
    await this.flushDisk();
  }

  // Bridge tokens
  async listBridgeTokens(): Promise<BridgeTokenRecord[]> {
    await this.init();
    return [...this.cache.bridgeTokens].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveBridgeToken(record: BridgeTokenRecord): Promise<BridgeTokenRecord> {
    await this.init();
    const idx = this.cache.bridgeTokens.findIndex((t) => t.id === record.id);
    if (idx >= 0) this.cache.bridgeTokens[idx] = record;
    else this.cache.bridgeTokens.push(record);
    await this.flushDisk();
    return record;
  }

  async findBridgeTokenByHash(hash: string): Promise<BridgeTokenRecord | undefined> {
    await this.init();
    return this.cache.bridgeTokens.find((t) => t.tokenHash === hash && !t.revokedAt);
  }

  async revokeBridgeToken(id: string): Promise<BridgeTokenRecord | undefined> {
    await this.init();
    const record = this.cache.bridgeTokens.find((t) => t.id === id);
    if (!record) return undefined;
    record.revokedAt = new Date().toISOString();
    await this.flushDisk();
    return record;
  }

  // File operation logs
  async listFileLogs(): Promise<FileOperationLog[]> {
    await this.init();
    return [...this.cache.fileLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 120);
  }

  async addFileLog(log: FileOperationLog): Promise<FileOperationLog> {
    await this.init();
    this.cache.fileLogs.unshift(log);
    this.cache.fileLogs = this.cache.fileLogs.slice(0, 200);
    await this.flushDisk();
    return log;
  }

  // Pending AI file actions
  async listPendingActions(): Promise<PendingFileAction[]> {
    await this.init();
    return [...this.cache.pendingActions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getPendingAction(id: string): Promise<PendingFileAction | undefined> {
    await this.init();
    return this.cache.pendingActions.find((a) => a.id === id);
  }

  async savePendingAction(action: PendingFileAction): Promise<PendingFileAction> {
    await this.init();
    const idx = this.cache.pendingActions.findIndex((a) => a.id === action.id);
    if (idx >= 0) this.cache.pendingActions[idx] = action;
    else this.cache.pendingActions.push(action);
    await this.flushDisk();
    return action;
  }

  // Desktop commands
  async listDesktopCommands(): Promise<DesktopCommand[]> {
    await this.init();
    return [...this.cache.desktopCommands].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveDesktopCommand(cmd: DesktopCommand): Promise<DesktopCommand> {
    await this.init();
    const idx = this.cache.desktopCommands.findIndex((c) => c.id === cmd.id);
    if (idx >= 0) this.cache.desktopCommands[idx] = cmd;
    else this.cache.desktopCommands.push(cmd);
    await this.flushDisk();
    return cmd;
  }

  // Saved browser links
  async listSavedLinks(): Promise<SavedLinkRecord[]> {
    await this.init();
    return [...this.cache.savedLinks].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 80);
  }

  async saveLink(link: SavedLinkRecord): Promise<SavedLinkRecord> {
    await this.init();
    this.cache.savedLinks.unshift(link);
    this.cache.savedLinks = this.cache.savedLinks.slice(0, 100);
    await this.flushDisk();
    return link;
  }

  async getPreferredDesktopDir(): Promise<string> {
    await this.init();
    return this.cache.preferredDesktopDir;
  }

  async setPreferredDesktopDir(dir: string): Promise<string> {
    await this.init();
    this.cache.preferredDesktopDir = dir;
    await this.flushDisk();
    return dir;
  }
}

export const store = new DataStore();

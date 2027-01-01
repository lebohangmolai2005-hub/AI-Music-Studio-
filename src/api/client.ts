import type {
  AudioFormat,
  BridgePermission,
  BridgeTokenView,
  DownloadJob,
  DuplicateGroup,
  FileOperationLog,
  MusicProject,
  PendingFileAction,
  Playlist,
  ProviderStatusMap,
  ReleaseResult,
  ReleaseType,
  SavedLinkRecord,
  SourcePlatform,
  TrackResult,
} from '../types/music';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

export function safeExternalUrl(raw?: string): string {
  if (!raw) return '#';
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
  } catch {
    return '#';
  }
}

export function formatDuration(sec: number): string {
  if (!sec || Number.isNaN(sec) || sec <= 0) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const api = {
  getStatus: () => request<{ ok: boolean; providers: ProviderStatusMap }>('/api/status'),
  searchMusic: (
    q: string,
    opts?: { limit?: number; downloadable?: boolean; sources?: SourcePlatform[] }
  ) => {
    const params = new URLSearchParams({ q });
    if (opts?.limit) params.set('limit', String(opts.limit));
    if (opts?.downloadable) params.set('downloadable', 'true');
    if (opts?.sources?.length) params.set('sources', opts.sources.join(','));
    return request<{ tracks: TrackResult[]; providerErrors: { provider: string; message: string }[] }>(
      `/api/search?${params.toString()}`
    );
  },
  searchReleases: (q: string, type: ReleaseType | 'all' = 'all', downloadable = false) => {
    const params = new URLSearchParams({ q, type });
    if (downloadable) params.set('downloadable', 'true');
    return request<{ releases: ReleaseResult[]; providerErrors: { provider: string; message: string }[] }>(
      `/api/releases?${params.toString()}`
    );
  },
  getReleaseDetail: (source: string, externalId: string) =>
    request<{ release: ReleaseResult }>(
      `/api/releases/${encodeURIComponent(source)}/${encodeURIComponent(externalId)}`
    ),
  getTrending: (region = 'South Africa') =>
    request<{ tracks: TrackResult[] }>(`/api/trending?region=${encodeURIComponent(region)}`),
  getSimilar: (target: string) =>
    request<{ tracks: TrackResult[] }>(`/api/similar?target=${encodeURIComponent(target)}`),

  listProjects: () => request<{ projects: MusicProject[] }>('/api/projects'),
  createProject: (title?: string) =>
    request<{ project: MusicProject }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  deleteProject: (id: string) =>
    request<{ ok: boolean }>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  sendChat: (projectId: string, prompt: string, editMessageId?: string) =>
    request<{ project: MusicProject }>(`/api/projects/${encodeURIComponent(projectId)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ prompt, editMessageId }),
    }),

  // AI File Action Confirmations
  confirmAction: (id: string) =>
    request<{ action: PendingFileAction; message: string }>(
      `/api/desktop/actions/${encodeURIComponent(id)}/confirm`,
      { method: 'POST' }
    ),
  cancelAction: (id: string) =>
    request<{ action: PendingFileAction }>(
      `/api/desktop/actions/${encodeURIComponent(id)}/cancel`,
      { method: 'POST' }
    ),

  // File Management & Bridge Tokens
  getFilesOverview: () =>
    request<{
      folders: string[];
      logs: FileOperationLog[];
      pendingActions: PendingFileAction[];
      savedLinks: SavedLinkRecord[];
      preferredDesktopDir: string;
    }>('/api/files/overview'),
  createFolder: (folderName: string) =>
    request<{ folder: string }>('/api/files/folders', {
      method: 'POST',
      body: JSON.stringify({ folderName }),
    }),
  scanDuplicates: () =>
    request<{ groups: DuplicateGroup[] }>('/api/files/duplicates', { method: 'POST' }),
  savePreferredDir: (dir: string) =>
    request<{ preferredDesktopDir: string }>('/api/files/preferred-dir', {
      method: 'POST',
      body: JSON.stringify({ dir }),
    }),

  listBridgeTokens: () =>
    request<{ tokens: BridgeTokenView[]; availablePermissions: BridgePermission[] }>(
      '/api/bridge/tokens'
    ),
  createBridgeToken: (
    label: string,
    clientType: BridgeTokenView['clientType'],
    permissions: BridgePermission[]
  ) =>
    request<{ record: BridgeTokenView; rawToken: string }>('/api/bridge/tokens', {
      method: 'POST',
      body: JSON.stringify({ label, clientType, permissions }),
    }),
  revokeBridgeToken: (id: string) =>
    request<{ ok: boolean }>(`/api/bridge/tokens/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
    }),

  listPlaylists: () => request<{ playlists: Playlist[] }>('/api/playlists'),
  createPlaylist: (payload: Partial<Playlist>) =>
    request<{ playlist: Playlist }>('/api/playlists', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePlaylist: (id: string, payload: Partial<Playlist>) =>
    request<{ playlist: Playlist }>(`/api/playlists/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deletePlaylist: (id: string) =>
    request<{ ok: boolean }>(`/api/playlists/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getSharedPlaylist: (shareId: string) =>
    request<{ playlist: Playlist }>(`/api/share/${encodeURIComponent(shareId)}`),

  listDownloads: () => request<{ downloads: DownloadJob[] }>('/api/downloads'),
  queueDownload: (tracks: TrackResult[], format: AudioFormat = 'mp3', folderCategory?: string) =>
    request<{
      queued: Array<{ job: DownloadJob; duplicate: boolean }>;
      skipped: Array<{ title: string }>;
    }>('/api/downloads', {
      method: 'POST',
      body: JSON.stringify({ tracks, format, folderCategory }),
    }),
  pauseDownload: (id: string) =>
    request<{ job: DownloadJob }>(`/api/downloads/${encodeURIComponent(id)}/pause`, { method: 'POST' }),
  resumeDownload: (id: string) =>
    request<{ job: DownloadJob }>(`/api/downloads/${encodeURIComponent(id)}/resume`, { method: 'POST' }),
  retryDownload: (id: string) =>
    request<{ job: DownloadJob }>(`/api/downloads/${encodeURIComponent(id)}/retry`, { method: 'POST' }),
  deleteDownload: (id: string) =>
    request<{ ok: boolean }>(`/api/downloads/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  organiseLibrary: (mode: 'genre_artist' | 'artist' | 'genre') =>
    request<{ total: number; moved: number }>('/api/library/organise', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
};

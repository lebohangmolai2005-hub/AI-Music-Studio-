export type SourcePlatform =
  | 'deezer'
  | 'itunes'
  | 'jamendo'
  | 'internet_archive'
  | 'wikimedia'
  | 'spotify'
  | 'youtube';

export type AudioFormat = 'mp3' | 'flac' | 'wav' | 'm4a' | 'ogg';
export type ReleaseType = 'single' | 'ep' | 'album' | 'compilation';
export type AppTheme = 'sunset' | 'tropical' | 'aurora' | 'solaris';

export interface DownloadOption {
  format: AudioFormat;
  url: string;
  qualityLabel: string;
}

export interface TrackResult {
  id: string;
  externalId: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  releaseYear: string;
  durationSec: number;
  artworkUrl: string;
  source: SourcePlatform;
  previewUrl: string | null;
  officialUrl: string;
  downloadable: boolean;
  licenseLabel: string;
  licenseUrl?: string;
  availableFormats: AudioFormat[];
  downloadOptions: DownloadOption[];
}

export interface ReleaseResult {
  id: string;
  externalId: string;
  title: string;
  artist: string;
  releaseType: ReleaseType;
  releaseYear: string;
  trackCount: number;
  genre: string;
  artworkUrl: string;
  source: SourcePlatform;
  officialUrl: string;
  downloadable: boolean;
  licenseLabel: string;
  tracks?: TrackResult[];
}

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'failed';

export interface DownloadJob {
  id: string;
  trackId: string;
  track: TrackResult;
  format: AudioFormat;
  status: DownloadStatus;
  bytesReceived: number;
  totalBytes: number;
  progress: number;
  fileName: string;
  localPath: string;
  relativePath: string;
  folderCategory: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  folderName: string;
  organiseBy: 'artist' | 'genre' | 'flat';
  tracks: TrackResult[];
  shareId: string;
  createdAt: string;
  updatedAt: string;
}

export type BridgePermission =
  | 'read_library'
  | 'send_links'
  | 'queue_downloads'
  | 'manage_files'
  | 'open_explorer';

export interface BridgeTokenView {
  id: string;
  label: string;
  clientType: 'chrome' | 'edge' | 'windows_desktop' | 'android';
  tokenPrefix: string;
  permissions: BridgePermission[];
  lastSeenAt?: string;
  createdAt: string;
  revokedAt?: string;
}

export interface FileOperationLog {
  id: string;
  action: string;
  actor: string;
  summary: string;
  targetPath?: string;
  status: string;
  createdAt: string;
}

export interface PendingFileAction {
  id: string;
  action: string;
  summary: string;
  details: string[];
  destructive: boolean;
  payload: Record<string, unknown>;
  status: 'pending' | 'executed' | 'cancelled';
  createdAt: string;
  resultMessage?: string;
}

export interface SavedLinkRecord {
  id: string;
  url: string;
  title: string;
  sourceBrowser: 'chrome' | 'edge' | 'web';
  action: 'assistant' | 'download' | 'save_metadata';
  createdAt: string;
}

export interface DuplicateGroup {
  signature: string;
  files: Array<{ id: string; fileName: string; relativePath: string; sizeBytes: number }>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  tracks?: TrackResult[];
  releases?: ReleaseResult[];
  playlist?: Playlist;
  downloadsQueued?: DownloadJob[];
  pendingActions?: PendingFileAction[];
  duplicates?: DuplicateGroup[];
  toolTrace?: string[];
}

export interface MusicProject {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ProviderStatusInfo {
  configured: boolean;
  label: string;
  capability: string;
  envHint?: string;
}

export type ProviderStatusMap = Record<string, ProviderStatusInfo>;

export type NavTab =
  | 'home'
  | 'assistant'
  | 'discover'
  | 'playlists'
  | 'downloads'
  | 'library'
  | 'integrations'
  | 'settings';

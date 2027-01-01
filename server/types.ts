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

export interface BridgeTokenRecord {
  id: string;
  label: string;
  clientType: 'chrome' | 'edge' | 'windows_desktop' | 'android';
  tokenHash: string;
  tokenPrefix: string;
  permissions: BridgePermission[];
  lastSeenAt?: string;
  createdAt: string;
  revokedAt?: string;
}

export interface FileOperationLog {
  id: string;
  action:
    | 'create_folder'
    | 'move_files'
    | 'rename_file'
    | 'delete_file'
    | 'create_zip'
    | 'find_duplicates'
    | 'open_explorer'
    | 'send_link'
    | 'organise_library';
  actor: 'web_app' | 'ai_assistant' | 'chrome_extension' | 'edge_extension' | 'windows_desktop' | 'android_app';
  summary: string;
  targetPath?: string;
  status: 'completed' | 'pending_confirmation' | 'cancelled' | 'queued_desktop' | 'failed';
  createdAt: string;
}

export interface PendingFileAction {
  id: string;
  action: 'create_folder' | 'move_files' | 'rename_file' | 'create_zip' | 'open_explorer' | 'organise_library';
  summary: string;
  details: string[];
  destructive: boolean;
  payload: Record<string, unknown>;
  status: 'pending' | 'executed' | 'cancelled';
  createdAt: string;
  resultMessage?: string;
}

export interface DesktopCommand {
  id: string;
  type: 'open_folder' | 'queue_download' | 'create_folder' | 'organise_folder' | 'export_m3u';
  payload: Record<string, unknown>;
  status: 'pending' | 'delivered' | 'completed';
  createdAt: string;
  completedAt?: string;
}

export interface SavedLinkRecord {
  id: string;
  url: string;
  title: string;
  sourceBrowser: 'chrome' | 'edge' | 'web';
  action: 'assistant' | 'download' | 'save_metadata';
  createdAt: string;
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
  duplicates?: Array<{ signature: string; files: Array<{ id: string; fileName: string; relativePath: string; sizeBytes: number }> }>;
  toolTrace?: string[];
}

export interface MusicProject {
  id: string;
  title: string;
  messages: ChatMessage[];
  lastInteractionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SearchResponse {
  tracks: TrackResult[];
  providerErrors: { provider: string; message: string }[];
}

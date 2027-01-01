import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import type {
  AppTheme,
  AudioFormat,
  DownloadJob,
  MusicProject,
  NavTab,
  Playlist,
  ProviderStatusMap,
  TrackResult,
} from '../types/music';

interface AppContextValue {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  projects: MusicProject[];
  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;
  playlists: Playlist[];
  downloads: DownloadJob[];
  providers: ProviderStatusMap;
  defaultFormat: AudioFormat;
  setDefaultFormat: (f: AudioFormat) => void;
  toast: { message: string; tone: 'neutral' | 'error' } | null;
  notify: (message: string, tone?: 'neutral' | 'error') => void;
  refreshAll: () => Promise<void>;
  sendPromptToAssistant: (prompt: string) => Promise<void>;
  pendingAssistantPrompt: string | null;
  clearPendingAssistantPrompt: () => void;
  pendingSearchQuery: string | null;
  pendingSearchDownloadable: boolean;
  triggerGlobalSearch: (query: string, downloadableOnly?: boolean) => void;
  clearPendingSearchQuery: () => void;
  addTracksToPlaylist: (playlistId: string, tracks: TrackResult[]) => Promise<void>;
  queueDownloads: (tracks: TrackResult[], folderCategory?: string) => Promise<void>;
  saveTrackToDevice: (track: TrackResult, preferredFormat?: AudioFormat) => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AppTheme>(() => {
    const saved = localStorage.getItem('amh_theme');
    if (saved === 'tropical' || saved === 'aurora' || saved === 'solaris' || saved === 'sunset') {
      return saved;
    }
    return 'sunset';
  });
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [projects, setProjects] = useState<MusicProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [downloads, setDownloads] = useState<DownloadJob[]>([]);
  const [providers, setProviders] = useState<ProviderStatusMap>({});
  const [defaultFormat, setDefaultFormat] = useState<AudioFormat>(() => {
    const saved = localStorage.getItem('amh_format');
    return saved && ['mp3', 'flac', 'wav', 'm4a', 'ogg'].includes(saved)
      ? (saved as AudioFormat)
      : 'mp3';
  });
  const [pendingAssistantPrompt, setPendingAssistantPrompt] = useState<string | null>(null);
  const [pendingSearchQuery, setPendingSearchQuery] = useState<string | null>(null);
  const [pendingSearchDownloadable, setPendingSearchDownloadable] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'neutral' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    if (theme === 'solaris') root.classList.remove('dark');
    else root.classList.add('dark');
    localStorage.setItem('amh_theme', theme);

    const themeColors: Record<AppTheme, string> = {
      sunset: '#0e0714',
      tropical: '#041016',
      aurora: '#07060f',
      solaris: '#f8f4ff',
    };
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', themeColors[theme]);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const toggleTheme = useCallback(() => {
    const order: AppTheme[] = ['sunset', 'tropical', 'aurora', 'solaris'];
    setThemeState((t) => order[(order.indexOf(t) + 1) % order.length]);
  }, []);

  const notify = useCallback((message: string, tone: 'neutral' | 'error' = 'neutral') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3600);
  }, []);

  const handleSetFormat = useCallback((f: AudioFormat) => {
    setDefaultFormat(f);
    localStorage.setItem('amh_format', f);
  }, []);

  const refreshAll = useCallback(async () => {
    const [st, prj, pls, dls] = await Promise.all([
      api.getStatus().catch(() => ({ ok: false, providers: {} })),
      api.listProjects().catch(() => ({ projects: [] })),
      api.listPlaylists().catch(() => ({ playlists: [] })),
      api.listDownloads().catch(() => ({ downloads: [] })),
    ]);
    setProviders(st.providers);
    setProjects(prj.projects);
    setActiveProjectId((curr) => curr || prj.projects[0]?.id || null);
    setPlaylists(pls.playlists);
    setDownloads(dls.downloads);
  }, []);

  useEffect(() => {
    void refreshAll();
    const es = new EventSource('/api/downloads/events');
    es.onmessage = (ev) => {
      try {
        const job = JSON.parse(ev.data) as DownloadJob;
        setDownloads((prev) => {
          const idx = prev.findIndex((d) => d.id === job.id);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = job;
            return copy;
          }
          return [job, ...prev];
        });
      } catch {
        // Ignore malformed SSE payload
      }
    };
    const onSync = () => {
      if (document.visibilityState === 'visible') {
        void refreshAll();
      }
    };
    window.addEventListener('online', onSync);
    document.addEventListener('visibilitychange', onSync);

    return () => {
      es.close();
      window.removeEventListener('online', onSync);
      document.removeEventListener('visibilitychange', onSync);
    };
  }, [refreshAll]);

  const sendPromptToAssistant = useCallback(async (prompt: string) => {
    setPendingAssistantPrompt(prompt);
    setActiveTab('assistant');
  }, []);

  const clearPendingAssistantPrompt = useCallback(() => {
    setPendingAssistantPrompt(null);
  }, []);

  const triggerGlobalSearch = useCallback((query: string, downloadableOnly = false) => {
    setPendingSearchDownloadable(downloadableOnly);
    setPendingSearchQuery(query.trim());
    setActiveTab('discover');
  }, []);

  const clearPendingSearchQuery = useCallback(() => {
    setPendingSearchQuery(null);
    setPendingSearchDownloadable(false);
  }, []);

  const addTracksToPlaylist = useCallback(
    async (playlistId: string, tracks: TrackResult[]) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      const existingIds = new Set(target.tracks.map((t) => t.id));
      const additions = tracks.filter((t) => !existingIds.has(t.id));
      if (!additions.length) {
        notify(`Already in "${target.name}"`);
        return;
      }
      try {
        const { playlist } = await api.updatePlaylist(playlistId, {
          tracks: [...target.tracks, ...additions],
        });
        setPlaylists((prev) => prev.map((p) => (p.id === playlist.id ? playlist : p)));
        notify(`Added ${additions.length} track(s) to "${playlist.name}"`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not update playlist', 'error');
      }
    },
    [playlists, notify]
  );

  // Instant direct browser save to user's device Downloads folder
  const saveTrackToDevice = useCallback(
    (track: TrackResult, preferredFormat?: AudioFormat) => {
      if (!track.downloadable || !track.downloadOptions.length) {
        notify('This release is streaming-only — use the Official Link to listen.');
        return;
      }
      const fmt = preferredFormat || defaultFormat;
      const option =
        track.downloadOptions.find((o) => o.format === fmt) || track.downloadOptions[0];
      const fileName = `${track.artist} - ${track.title}`;
      const href = `/api/download/direct?url=${encodeURIComponent(option.url)}&name=${encodeURIComponent(fileName)}&format=${encodeURIComponent(option.format)}`;

      const a = document.createElement('a');
      a.href = href;
      a.download = `${fileName}.${option.format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      notify(`Saving "${track.title}" directly to your device (${option.format.toUpperCase()})`);
    },
    [defaultFormat, notify]
  );

  // Fast non-blocking background download manager queue (updates state immediately from response)
  const queueDownloads = useCallback(
    async (tracks: TrackResult[], folderCategory?: string) => {
      try {
        const res = await api.queueDownload(tracks, defaultFormat, folderCategory);
        if (res.queued.length) {
          const freshJobs = res.queued.map((q) => q.job);
          setDownloads((prev) => {
            const byId = new Map(prev.map((d) => [d.id, d]));
            freshJobs.forEach((j) => byId.set(j.id, j));
            return Array.from(byId.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt)
            );
          });
          const dupCount = res.queued.filter((q) => q.duplicate).length;
          const fresh = res.queued.length - dupCount;
          if (fresh > 0) notify(`Downloading ${fresh} track(s) at full speed.`);
          else notify(`Already in library (${dupCount} duplicate skipped).`);
        } else if (res.skipped.length) {
          notify(
            `${res.skipped.length} track(s) are streaming-only — use Official Link to listen.`
          );
        }
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Download failed', 'error');
      }
    },
    [defaultFormat, notify]
  );

  return (
    <AppContext.Provider
      value={{
        theme,
        setTheme: setThemeState,
        toggleTheme,
        activeTab,
        setActiveTab,
        projects,
        activeProjectId,
        setActiveProjectId,
        playlists,
        downloads,
        providers,
        defaultFormat,
        setDefaultFormat: handleSetFormat,
        toast,
        notify,
        refreshAll,
        sendPromptToAssistant,
        pendingAssistantPrompt,
        clearPendingAssistantPrompt,
        pendingSearchQuery,
        pendingSearchDownloadable,
        triggerGlobalSearch,
        clearPendingSearchQuery,
        addTracksToPlaylist,
        queueDownloads,
        saveTrackToDevice,
        commandOpen,
        setCommandOpen,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};

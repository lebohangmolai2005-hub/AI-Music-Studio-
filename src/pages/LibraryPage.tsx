import React, { useMemo, useState } from 'react';
import { FolderTree, Play, Search } from 'lucide-react';
import { api, formatBytes } from '../api/client';
import { Artwork } from '../components/Artwork';
import { useApp } from '../context/AppContext';
import { usePlayer } from '../context/PlayerContext';

export const LibraryPage: React.FC = () => {
  const { downloads, refreshAll, notify } = useApp();
  const { playTrack } = usePlayer();
  const [filter, setFilter] = useState('');
  const [organising, setOrganising] = useState(false);

  const completed = useMemo(
    () =>
      downloads.filter((d) => {
        if (d.status !== 'completed') return false;
        if (!filter.trim()) return true;
        const q = filter.toLowerCase();
        return (
          d.track.title.toLowerCase().includes(q) ||
          d.track.artist.toLowerCase().includes(q) ||
          d.track.genre.toLowerCase().includes(q) ||
          d.relativePath.toLowerCase().includes(q)
        );
      }),
    [downloads, filter]
  );

  const handleOrganise = async (mode: 'genre_artist' | 'artist' | 'genre') => {
    setOrganising(true);
    try {
      const res = await api.organiseLibrary(mode);
      await refreshAll();
      notify(`Organised library — ${res.moved} of ${res.total} file(s) moved.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to organise library', 'error');
    } finally {
      setOrganising(false);
    }
  };

  const playableList = completed.map((d) => ({
    id: d.id,
    title: d.track.title,
    artist: d.track.artist,
    artworkUrl: d.track.artworkUrl,
    audioUrl: `/api/downloads/${encodeURIComponent(d.id)}/stream`,
    isLocalDownload: true,
  }));

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">
            Music Library
          </h1>
          <p className="text-sm text-[var(--text-muted)] tabular-nums">
            {completed.length} downloaded track(s) ready for in-app playback
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={organising || completed.length === 0}
            onClick={() => void handleOrganise('genre_artist')}
            className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] disabled:opacity-45 text-xs font-medium text-[var(--text-main)] flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderTree className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>By Genre / Artist</span>
          </button>
          <button
            type="button"
            disabled={organising || completed.length === 0}
            onClick={() => void handleOrganise('artist')}
            className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] disabled:opacity-45 text-xs font-medium text-[var(--text-main)] whitespace-nowrap"
          >
            By Artist
          </button>
          <button
            type="button"
            disabled={organising || completed.length === 0}
            onClick={() => void handleOrganise('genre')}
            className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] disabled:opacity-45 text-xs font-medium text-[var(--text-main)] whitespace-nowrap"
          >
            By Genre
          </button>
        </div>
      </div>

      {downloads.some((d) => d.status === 'completed') && (
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter library by title, artist, genre, or folder..."
            className="w-full pl-10 pr-4 py-2 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] placeholder-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      )}

      {completed.length === 0 ? (
        <div className="py-16 border-t border-[var(--border-subtle)] text-center text-sm text-[var(--text-dim)]">
          Your downloaded library is empty. Authorised downloads from Discover Music or the AI Assistant appear here.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {completed.map((d, idx) => (
            <div key={d.id} className="py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Artwork src={d.track.artworkUrl} alt={d.track.title} className="w-11 h-11" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-main)] truncate">
                    {d.track.title}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] truncate mt-0.5 tabular-nums">
                    {d.track.artist} · {d.track.genre} ·{' '}
                    <span className="font-mono uppercase">{d.format}</span> ·{' '}
                    <span className="font-mono">{formatBytes(d.totalBytes)}</span>
                  </p>
                  <p className="text-[11px] text-[var(--text-dim)] font-mono truncate mt-0.5">
                    {d.relativePath}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`/api/downloads/${encodeURIComponent(d.id)}/file`}
                  download
                  className="h-8 px-3 rounded-lg btn-prism text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Save to Device</span>
                </a>
                <button
                  type="button"
                  onClick={() => playTrack(playableList[idx], playableList)}
                  className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Play</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

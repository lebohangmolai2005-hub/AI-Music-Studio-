import React, { useEffect, useState } from 'react';
import { Archive, FileAudio } from 'lucide-react';
import { api } from '../api/client';
import { TrackRow } from '../components/TrackRow';
import type { Playlist } from '../types/music';

interface SharedPlaylistPageProps {
  shareId: string;
  onBackHome: () => void;
}

export const SharedPlaylistPage: React.FC<SharedPlaylistPageProps> = ({
  shareId,
  onBackHome,
}) => {
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSharedPlaylist(shareId)
      .then((d) => setPlaylist(d.playlist))
      .catch((e) => setError(e instanceof Error ? e.message : 'Playlist not found'));
  }, [shareId]);

  if (error) {
    return (
      <div className="max-w-lg mx-auto mt-20 px-6 text-center space-y-4">
        <h1 className="font-display text-xl font-semibold text-[var(--text-main)]">
          Playlist Unavailable
        </h1>
        <p className="text-sm text-[var(--text-muted)]">{error}</p>
        <button
          type="button"
          onClick={onBackHome}
          className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold"
        >
          Open AI Music Hub
        </button>
      </div>
    );
  }

  if (!playlist) {
    return (
      <div className="p-12 text-center text-sm text-[var(--text-muted)]">
        Loading shared playlist...
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 sm:p-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
        <div className="space-y-1">
          <p className="text-xs text-[var(--accent-text)] font-medium">Shared Playlist</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--text-main)]">
            {playlist.name}
          </h1>
          <p className="text-xs text-[var(--text-muted)] tabular-nums">
            {playlist.tracks.length} track(s) · Folder: {playlist.folderName}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/playlists/${encodeURIComponent(playlist.id)}/zip`}
            className="h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Download ZIP</span>
          </a>
          <a
            href={`/api/playlists/${encodeURIComponent(playlist.id)}/m3u`}
            className="h-9 px-3.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5"
          >
            <FileAudio className="w-3.5 h-3.5" />
            <span>Export M3U</span>
          </a>
          <button
            type="button"
            onClick={onBackHome}
            className="h-9 px-3 text-xs text-[var(--text-muted)] hover:text-[var(--text-main)]"
          >
            Home
          </button>
        </div>
      </div>

      <div className="divide-y divide-[var(--border-subtle)]">
        {playlist.tracks.map((track) => (
          <TrackRow key={track.id} track={track} allTracks={playlist.tracks} />
        ))}
      </div>
    </div>
  );
};

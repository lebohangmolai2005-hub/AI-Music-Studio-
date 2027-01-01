import React, { useState } from 'react';
import { Archive, FileAudio, Plus, Share2, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { ShareModal } from '../components/ShareModal';
import { TrackRow } from '../components/TrackRow';
import { useApp } from '../context/AppContext';
import type { Playlist } from '../types/music';

export const PlaylistsPage: React.FC = () => {
  const { playlists, refreshAll, defaultFormat, notify } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [sharePlaylist, setSharePlaylist] = useState<Playlist | null>(null);

  const active = playlists.find((p) => p.id === selectedId) || playlists[0] || null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const { playlist } = await api.createPlaylist({
      name: newName.trim(),
      folderName: newName.trim(),
    });
    setNewName('');
    await refreshAll();
    setSelectedId(playlist.id);
    notify(`Created playlist "${playlist.name}"`);
  };

  const handleUpdateOrg = async (organiseBy: 'artist' | 'genre' | 'flat') => {
    if (!active) return;
    await api.updatePlaylist(active.id, { organiseBy });
    await refreshAll();
    notify(`Folder organisation updated to ${organiseBy}.`);
  };

  const handleUpdateFolderName = async (folderName: string) => {
    if (!active || !folderName.trim()) return;
    await api.updatePlaylist(active.id, { folderName: folderName.trim() });
    await refreshAll();
  };

  const handleRemoveTrack = async (trackId: string) => {
    if (!active) return;
    const nextTracks = active.tracks.filter((t) => t.id !== trackId);
    await api.updatePlaylist(active.id, { tracks: nextTracks });
    await refreshAll();
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">
          My Playlists
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Manage saved playlists, customise folder organisation, export M3U or ZIP archives, and share QR links.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="space-y-4">
          <form onSubmit={(e) => void handleCreate(e)} className="flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New playlist name..."
              aria-label="New playlist name"
              className="flex-1 min-w-0 px-3.5 py-2 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] placeholder-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={!newName.trim()}
              aria-label="Create playlist"
              className="px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-[var(--accent-fg)] font-semibold flex items-center justify-center shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {playlists.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`py-3 px-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  active?.id === p.id
                    ? 'bg-[var(--accent-soft)] text-[var(--text-main)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-main)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{p.name}</p>
                  <p className="text-xs text-[var(--text-dim)] tabular-nums mt-0.5 truncate">
                    {p.tracks.length} track(s) · {p.organiseBy}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Delete playlist ${p.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void api.deletePlaylist(p.id).then(refreshAll);
                  }}
                  className="text-[var(--text-dim)] hover:text-red-500 p-1 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {playlists.length === 0 && (
              <p className="text-sm text-[var(--text-dim)] py-6">
                No playlists yet. Create one above or ask the AI Assistant.
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-5">
          {!active ? (
            <div className="py-12 border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] lg:pl-8 text-sm text-[var(--text-dim)]">
              Select a playlist to inspect tracks, customise folder structure, and export.
            </div>
          ) : (
            <div className="space-y-5 lg:border-l border-[var(--border-subtle)] lg:pl-8">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
                <div className="space-y-2 min-w-0">
                  <h2 className="font-display text-xl font-semibold text-[var(--text-main)]">
                    {active.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                    <label className="flex items-center gap-1.5">
                      <span>Folder:</span>
                      <input
                        defaultValue={active.folderName}
                        key={active.id}
                        onBlur={(e) => void handleUpdateFolderName(e.target.value)}
                        className="px-2 py-1 rounded bg-[var(--surface-input)] border border-[var(--border-subtle)] font-mono text-xs text-[var(--text-main)] w-40"
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span>Group by:</span>
                      <select
                        value={active.organiseBy}
                        onChange={(e) =>
                          void handleUpdateOrg(e.target.value as 'artist' | 'genre' | 'flat')
                        }
                        className="px-2 py-1 rounded bg-[var(--surface-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                      >
                        <option value="artist">Artist</option>
                        <option value="genre">Genre</option>
                        <option value="flat">Flat Folder</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/api/playlists/${encodeURIComponent(active.id)}/zip?format=${defaultFormat}`}
                    className="h-9 px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Download ZIP</span>
                  </a>
                  <a
                    href={`/api/playlists/${encodeURIComponent(active.id)}/m3u`}
                    className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <FileAudio className="w-3.5 h-3.5" />
                    <span>Export M3U</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setSharePlaylist(active)}
                    className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </div>

              {active.tracks.length === 0 ? (
                <p className="text-sm text-[var(--text-dim)] py-8">
                  This playlist has no tracks yet. Add songs from Discover Music or the AI Assistant.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {active.tracks.map((track) => (
                    <div key={track.id} className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <TrackRow track={track} allTracks={active.tracks} />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveTrack(track.id)}
                        aria-label={`Remove ${track.title}`}
                        className="p-2 text-[var(--text-dim)] hover:text-red-500 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {sharePlaylist && (
        <ShareModal playlist={sharePlaylist} onClose={() => setSharePlaylist(null)} />
      )}
    </div>
  );
};

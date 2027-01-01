import React, { useState } from 'react';
import { Archive, X } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { TrackResult } from '../types/music';

interface SmartFolderModalProps {
  tracks: TrackResult[];
  defaultName?: string;
  onClose: () => void;
}

export const SmartFolderModal: React.FC<SmartFolderModalProps> = ({
  tracks,
  defaultName = 'My Music Collection',
  onClose,
}) => {
  const { refreshAll, notify, defaultFormat } = useApp();
  const [name, setName] = useState(defaultName);
  const [organiseBy, setOrganiseBy] = useState<'artist' | 'genre' | 'flat'>('artist');
  const [busy, setBusy] = useState(false);

  const downloadableCount = tracks.filter((t) => t.downloadable).length;
  const linkOnlyCount = tracks.length - downloadableCount;

  const handleCreateAndZip = async () => {
    if (!name.trim() || !tracks.length) return;
    setBusy(true);
    try {
      const { playlist } = await api.createPlaylist({
        name: name.trim(),
        folderName: name.trim(),
        organiseBy,
        tracks,
      });
      await refreshAll();
      notify(`Created "${playlist.name}" — preparing ZIP archive download.`);

      const anchor = document.createElement('a');
      anchor.href = `/api/playlists/${encodeURIComponent(playlist.id)}/zip?format=${defaultFormat}`;
      anchor.download = `${playlist.folderName}.zip`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      onClose();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to build folder archive', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create smart playlist folder"
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display font-semibold text-base text-[var(--text-main)] flex items-center gap-2">
              <Archive className="w-4 h-4 text-[var(--accent)]" />
              <span>Smart Playlist Folder</span>
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Saves a playlist and downloads a structured folder ZIP with M3U index.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="folder-name" className="text-xs text-[var(--text-muted)] block mb-1.5">
              Folder and Playlist Name
            </label>
            <input
              id="folder-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label htmlFor="folder-org" className="text-xs text-[var(--text-muted)] block mb-1.5">
              Directory Organisation
            </label>
            <select
              id="folder-org"
              value={organiseBy}
              onChange={(e) => setOrganiseBy(e.target.value as 'artist' | 'genre' | 'flat')}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="artist">Music / Folder / Artist / Track + Playlist.m3u</option>
              <option value="genre">Music / Folder / Genre / Track + Playlist.m3u</option>
              <option value="flat">Music / Folder / Track + Playlist.m3u</option>
            </select>
          </div>

          <div className="rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-muted)] leading-relaxed font-mono tabular-nums">
            <p className="text-[var(--text-main)]">Music/{name.trim() || 'Collection'}/</p>
            <p className="mt-1">{downloadableCount} authorised audio file(s) included</p>
            <p>{linkOnlyCount} streaming-only link(s) written to Official-Streaming-Links.txt</p>
          </div>
        </div>

        <button
          type="button"
          disabled={busy || !name.trim() || !tracks.length}
          onClick={() => void handleCreateAndZip()}
          className="w-full py-2.5 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-fg)] font-semibold text-sm transition-colors"
        >
          {busy ? 'Creating Archive...' : 'Create Folder and Download ZIP'}
        </button>
      </div>
    </div>
  );
};

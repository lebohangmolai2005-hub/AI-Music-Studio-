import React from 'react';
import { Check, Download, ExternalLink, FolderDown, Pause, Play, Plus } from 'lucide-react';
import { formatDuration, safeExternalUrl } from '../api/client';
import { useApp } from '../context/AppContext';
import { usePlayer } from '../context/PlayerContext';
import type { TrackResult } from '../types/music';
import { Artwork } from './Artwork';

interface TrackRowProps {
  track: TrackResult;
  allTracks?: TrackResult[];
  selected?: boolean;
  onToggleSelect?: () => void;
  onAddPlaylist?: () => void;
}

const SOURCE_LABELS: Record<TrackResult['source'], string> = {
  deezer: 'Deezer',
  itunes: 'Apple Music',
  internet_archive: 'Internet Archive',
  wikimedia: 'Wikimedia Audio',
  jamendo: 'Jamendo',
  spotify: 'Spotify',
  youtube: 'YouTube',
};

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  allTracks,
  selected,
  onToggleSelect,
  onAddPlaylist,
}) => {
  const { current, playing, playTrackResult, togglePlay } = usePlayer();
  const { queueDownloads, saveTrackToDevice, triggerGlobalSearch, notify } = useApp();
  const isCurrent = current?.id === track.id;

  const handlePlay = () => {
    if (isCurrent) {
      togglePlay();
      return;
    }
    const ok = playTrackResult(track, allTracks);
    if (!ok) {
      notify('No audio preview available — open the official link to listen.');
    }
  };

  return (
    <div
      className={`group flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl transition-all ${
        isCurrent
          ? 'bg-[var(--accent-soft)]'
          : 'hover:bg-[var(--surface-hover)]'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {onToggleSelect && (
          <button
            type="button"
            onClick={onToggleSelect}
            aria-label={selected ? `Deselect ${track.title}` : `Select ${track.title}`}
            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
              selected
                ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                : 'border-[var(--border-subtle)] hover:border-[var(--accent)]'
            }`}
          >
            {selected && <Check className="w-3 h-3" />}
          </button>
        )}

        <div className="relative w-11 h-11 shrink-0">
          <Artwork src={track.artworkUrl} alt={track.title} className="w-11 h-11 rounded-xl" />
          {track.previewUrl && (
            <button
              type="button"
              onClick={handlePlay}
              aria-label={isCurrent && playing ? `Pause ${track.title}` : `Play ${track.title}`}
              className={`absolute inset-0 rounded-xl bg-black/55 flex items-center justify-center text-white transition-opacity ${
                isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
              }`}
            >
              {isCurrent && playing ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" />
              )}
            </button>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-sm font-medium truncate ${
              isCurrent ? 'text-[var(--accent-text)] font-semibold' : 'text-[var(--text-main)]'
            }`}
          >
            {track.title}
          </p>
          <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
            {track.artist}
            <span aria-hidden="true"> · </span>
            {track.album}
            {track.releaseYear && track.releaseYear !== '—' && (
              <>
                <span aria-hidden="true"> · </span>
                {track.releaseYear}
              </>
            )}
          </p>
          <p className="text-[11px] text-[var(--text-dim)] truncate mt-0.5">
            <span className="font-medium text-[var(--text-muted)]">{SOURCE_LABELS[track.source]}</span>
            <span aria-hidden="true"> · </span>
            {track.genre}
            <span aria-hidden="true"> · </span>
            <span className={track.downloadable ? 'text-[var(--accent-cyan)] font-medium' : ''}>
              {track.licenseLabel}
            </span>
            {track.availableFormats.length > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono uppercase">{track.availableFormats.join(', ')}</span>
              </>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <span className="hidden md:inline font-mono tabular-nums text-xs text-[var(--text-dim)] w-10 text-right mr-1">
          {formatDuration(track.durationSec)}
        </span>

        {onAddPlaylist && (
          <button
            type="button"
            onClick={onAddPlaylist}
            title="Add to playlist"
            className="h-8 px-2.5 rounded-lg text-xs text-[var(--text-main)] bg-[var(--surface-card)] hover:bg-[var(--surface-hover)] border border-[var(--border-subtle)] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Add</span>
          </button>
        )}

        {track.downloadable ? (
          <>
            <button
              type="button"
              onClick={() => saveTrackToDevice(track)}
              title="Download straight to your device instantly"
              className="h-8 px-3 rounded-lg text-xs font-semibold btn-prism flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
            <button
              type="button"
              onClick={() => void queueDownloads([track])}
              title="Also store in server Music Library"
              aria-label={`Save ${track.title} to library`}
              className="h-8 w-8 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] bg-[var(--surface-card)] hover:bg-[var(--surface-hover)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 transition-colors"
            >
              <FolderDown className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => triggerGlobalSearch(track.artist || track.genre || track.title, true)}
              title="Search legally downloadable matches for this artist or genre"
              className="h-8 px-2.5 rounded-lg text-xs font-medium text-[var(--accent-text)] bg-[var(--accent-soft)] hover:bg-[var(--accent)] hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-3 h-3" />
              <span className="hidden sm:inline">Find Free</span>
            </button>
            <a
              href={safeExternalUrl(track.officialUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-3 rounded-lg text-xs font-medium text-[var(--text-main)] bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--accent)] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Official Link</span>
              <span className="sm:hidden">Open</span>
            </a>
          </>
        )}
      </div>
    </div>
  );
};

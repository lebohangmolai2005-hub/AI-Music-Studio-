import React, { useEffect, useState } from 'react';
import { Archive, Download, ExternalLink, Loader2, X } from 'lucide-react';
import { api, safeExternalUrl } from '../api/client';
import { useApp } from '../context/AppContext';
import type { ReleaseResult } from '../types/music';
import { Artwork } from './Artwork';
import { TrackRow } from './TrackRow';

interface ReleaseDetailModalProps {
  release: ReleaseResult;
  onClose: () => void;
}

export const ReleaseDetailModal: React.FC<ReleaseDetailModalProps> = ({ release, onClose }) => {
  const { defaultFormat, queueDownloads, playlists, addTracksToPlaylist, notify } = useApp();
  const [detail, setDetail] = useState<ReleaseResult>(release);
  const [loading, setLoading] = useState(!release.tracks?.length);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (release.tracks?.length) return;
    setLoading(true);
    api
      .getReleaseDetail(release.source, release.externalId)
      .then((d) => setDetail(d.release))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load tracklist'))
      .finally(() => setLoading(false));
  }, [release.source, release.externalId, release.tracks]);

  const tracks = detail.tracks || [];
  const downloadableTracks = tracks.filter((t) => t.downloadable);
  const typeLabel =
    detail.releaseType === 'ep'
      ? 'EP'
      : detail.releaseType.charAt(0).toUpperCase() + detail.releaseType.slice(1);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${detail.title} release details`}
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] overflow-hidden shadow-2xl">
        <div className="p-6 border-b border-[var(--border-subtle)] flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Artwork src={detail.artworkUrl} alt={detail.title} className="w-20 h-20" />
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-[var(--accent-text)]">
                {typeLabel} · {detail.source.replace('_', ' ')}
                {detail.releaseYear && detail.releaseYear !== '—' ? ` · ${detail.releaseYear}` : ''}
              </p>
              <h2 className="font-display text-xl font-semibold text-[var(--text-main)] truncate">
                {detail.title}
              </h2>
              <p className="text-sm text-[var(--text-muted)] truncate">
                {detail.artist}
                {tracks.length > 0 ? ` · ${tracks.length} track(s)` : ''}
              </p>
              <p className="text-xs text-[var(--text-dim)]">{detail.licenseLabel}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close release details"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center gap-2 bg-[var(--surface-card)]">
          {downloadableTracks.length > 0 ? (
            <>
              <a
                href={`/api/releases/${encodeURIComponent(detail.source)}/${encodeURIComponent(detail.externalId)}/zip?format=${defaultFormat}`}
                className="h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Download Whole {typeLabel} ZIP ({downloadableTracks.length})</span>
              </a>
              <button
                type="button"
                onClick={() => void queueDownloads(downloadableTracks, `${detail.artist} - ${detail.title}`)}
                className="h-9 px-3.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Queue All Authorised</span>
              </button>
            </>
          ) : (
            <a
              href={safeExternalUrl(detail.officialUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Official {typeLabel}</span>
            </a>
          )}

          {tracks.length > 0 && playlists.length > 0 && (
            <button
              type="button"
              onClick={() => {
                void addTracksToPlaylist(playlists[0].id, tracks);
                notify(`Saved ${tracks.length} track(s) to "${playlists[0].name}"`);
              }}
              className="h-9 px-3.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium whitespace-nowrap"
            >
              Save Release to Playlist
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
              <span>Loading {typeLabel} tracklist...</span>
            </div>
          ) : error ? (
            <div className="py-8 text-center text-sm text-red-500">{error}</div>
          ) : tracks.length === 0 ? (
            <div className="py-8 text-center text-sm text-[var(--text-dim)]">
              No tracks returned for this release.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {tracks.map((t) => (
                <TrackRow key={t.id} track={t} allTracks={tracks} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

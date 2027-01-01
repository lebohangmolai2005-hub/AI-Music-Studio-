import React, { useEffect, useState } from 'react';
import { Archive, Disc3, Download, ExternalLink, RotateCw, Search } from 'lucide-react';
import { api, safeExternalUrl } from '../api/client';
import { Artwork } from '../components/Artwork';
import { ReleaseDetailModal } from '../components/ReleaseDetailModal';
import { SmartFolderModal } from '../components/SmartFolderModal';
import { TrackRow } from '../components/TrackRow';
import { useApp } from '../context/AppContext';
import type { ReleaseResult, ReleaseType, SourcePlatform, TrackResult } from '../types/music';

type SearchMode = 'tracks' | 'single' | 'ep' | 'album' | 'similar';

const MODES: Array<{ id: SearchMode; label: string }> = [
  { id: 'tracks', label: 'Tracks' },
  { id: 'single', label: 'Singles' },
  { id: 'ep', label: 'EPs' },
  { id: 'album', label: 'Albums' },
  { id: 'similar', label: 'Similar Artist' },
];

const SOURCES: Array<{ id: SourcePlatform; label: string }> = [
  { id: 'internet_archive', label: 'Internet Archive' },
  { id: 'wikimedia', label: 'Wikimedia Audio' },
  { id: 'jamendo', label: 'Jamendo' },
  { id: 'deezer', label: 'Deezer' },
  { id: 'itunes', label: 'Apple Music' },
  { id: 'spotify', label: 'Spotify' },
  { id: 'youtube', label: 'YouTube' },
];

export const DiscoverPage: React.FC = () => {
  const {
    playlists,
    addTracksToPlaylist,
    queueDownloads,
    defaultFormat,
    pendingSearchQuery,
    pendingSearchDownloadable,
    clearPendingSearchQuery,
  } = useApp();
  const [mode, setMode] = useState<SearchMode>('tracks');
  const [query, setQuery] = useState('');
  const [onlyDownloadable, setOnlyDownloadable] = useState(false);
  const [selectedSources, setSelectedSources] = useState<SourcePlatform[]>([]);
  const [tracks, setTracks] = useState<TrackResult[]>([]);
  const [releases, setReleases] = useState<ReleaseResult[]>([]);
  const [activeRelease, setActiveRelease] = useState<ReleaseResult | null>(null);
  const [providerNotes, setProviderNotes] = useState<{ provider: string; message: string }[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [targetPlaylistId, setTargetPlaylistId] = useState('');
  const [showFolderModal, setShowFolderModal] = useState(false);

  const isReleaseMode = mode === 'single' || mode === 'ep' || mode === 'album';

  const runSearch = async (
    e?: React.FormEvent,
    overrideMode?: SearchMode,
    overrideQuery?: string,
    overrideDownloadable?: boolean
  ) => {
    e?.preventDefault();
    const q = (overrideQuery ?? query).trim();
    const activeMode = overrideMode ?? mode;
    const dlOnly = overrideDownloadable ?? onlyDownloadable;
    if (!q) return;

    setLoading(true);
    setHasSearched(true);
    setError(null);
    setProviderNotes([]);

    try {
      if (activeMode === 'similar') {
        const res = await api.getSimilar(q);
        setTracks(dlOnly ? res.tracks.filter((t) => t.downloadable) : res.tracks);
        setReleases([]);
      } else if (activeMode === 'single' || activeMode === 'ep' || activeMode === 'album') {
        const res = await api.searchReleases(q, activeMode as ReleaseType, dlOnly);
        setReleases(res.releases);
        setTracks([]);
        setProviderNotes(res.providerErrors || []);
      } else {
        const res = await api.searchMusic(q, {
          limit: 40,
          downloadable: dlOnly,
          sources: selectedSources.length ? selectedSources : undefined,
        });
        setTracks(res.tracks);
        setReleases([]);
        setProviderNotes(res.providerErrors || []);
      }
      setSelectedIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleModeChange = (nextMode: SearchMode) => {
    setMode(nextMode);
    if (query.trim() && hasSearched) {
      void runSearch(undefined, nextMode);
    }
  };

  useEffect(() => {
    if (pendingSearchQuery) {
      const q = pendingSearchQuery;
      const dl = pendingSearchDownloadable;
      setQuery(q);
      if (dl) setOnlyDownloadable(true);
      clearPendingSearchQuery();
      void runSearch(undefined, 'tracks', q, dl);
    }
  }, [pendingSearchQuery, pendingSearchDownloadable]);

  const toggleSource = (s: SourcePlatform) => {
    setSelectedSources((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  };

  const selectedTracks = tracks.filter((t) => selectedIds.has(t.id));

  return (
    <div className="space-y-6 pb-8">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">
          Discover Music
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Search tracks, singles, EPs, and full albums across authorised catalogs. Preview audio or download whole licensed releases as ZIP + M3U.
        </p>
      </div>

      <form
        onSubmit={(e) => void runSearch(e)}
        className="space-y-4 pb-5 border-b border-[var(--border-subtle)]"
      >
        <div className="flex flex-col lg:flex-row gap-2.5">
          <div className="inline-flex p-1 rounded-lg bg-[var(--surface-panel)] border border-[var(--border-subtle)] shrink-0 self-start overflow-x-auto max-w-full">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeChange(m.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-all ${
                  mode === m.id
                    ? 'btn-prism text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                mode === 'similar'
                  ? 'Enter an artist name, e.g. Kabza De Small'
                  : isReleaseMode
                  ? `Search ${mode}s by artist, title, or genre...`
                  : 'Search Amapiano, Afrobeat, Jazz, House, or artist...'
              }
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] placeholder-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !onlyDownloadable;
              setOnlyDownloadable(next);
              if (query.trim() && hasSearched) void runSearch(undefined, undefined, undefined, next);
            }}
            className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors ${
              onlyDownloadable
                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{onlyDownloadable ? 'Free Downloads On' : 'Free Downloads'}</span>
          </button>

          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="px-5 py-2.5 rounded-lg btn-prism disabled:opacity-50 font-semibold text-sm whitespace-nowrap shrink-0"
          >
            {loading ? 'Searching...' : 'Search'}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {mode === 'tracks' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {SOURCES.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => toggleSource(s.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    selectedSources.includes(s.id)
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          ) : mode === 'similar' ? (
            <p className="text-xs text-[var(--text-muted)]">
              Finds related artists and top tracks via Deezer Radio, Jamendo, and Internet Archive.
            </p>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Open any {mode} to inspect the full tracklist, preview songs, or download the whole authorised release.
            </p>
          )}
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-400 flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void runSearch()}
            className="h-8 px-3 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {providerNotes.length > 0 && (
        <div className="text-xs text-[var(--text-muted)]">
          Partial results: {providerNotes.map((n) => `${n.provider} (${n.message})`).join(' · ')}
        </div>
      )}

      {/* Release Results (Singles, EPs, Albums) */}
      {isReleaseMode ? (
        loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-40 rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] animate-pulse"
              />
            ))}
          </div>
        ) : releases.length > 0 ? (
          <div className="space-y-4">
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {releases.length} {mode}(s) · {releases.filter((r) => r.downloadable).length} downloadable whole release(s)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {releases.map((rel) => {
                const typeLabel =
                  rel.releaseType === 'ep'
                    ? 'EP'
                    : rel.releaseType.charAt(0).toUpperCase() + rel.releaseType.slice(1);
                return (
                  <article
                    key={rel.id}
                    className="rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-4 flex flex-col justify-between gap-4 hover:border-[var(--accent)]/60 transition-colors"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <Artwork src={rel.artworkUrl} alt={rel.title} className="w-16 h-16 shrink-0" />
                      <div className="min-w-0 space-y-1">
                        <p className="text-[11px] font-medium text-[var(--accent-text)] truncate">
                          {typeLabel} · {rel.source.replace('_', ' ')}
                          {rel.releaseYear && rel.releaseYear !== '—' ? ` · ${rel.releaseYear}` : ''}
                        </p>
                        <h3 className="font-display text-sm font-semibold text-[var(--text-main)] truncate">
                          {rel.title}
                        </h3>
                        <p className="text-xs text-[var(--text-muted)] truncate">
                          {rel.artist}
                          {rel.trackCount > 0 ? ` · ${rel.trackCount} track(s)` : ''}
                        </p>
                        <p className="text-[11px] text-[var(--text-dim)] truncate">
                          {rel.licenseLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => setActiveRelease(rel)}
                        className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Disc3 className="w-3.5 h-3.5" />
                        <span>View Tracklist</span>
                      </button>

                      {rel.downloadable ? (
                        <a
                          href={`/api/releases/${encodeURIComponent(rel.source)}/${encodeURIComponent(rel.externalId)}/zip?format=${defaultFormat}`}
                          className="h-8 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Whole {typeLabel} ZIP</span>
                        </a>
                      ) : (
                        <a
                          href={safeExternalUrl(rel.officialUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-3 rounded-lg text-[var(--accent-text)] hover:bg-[var(--accent-soft)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Official Link</span>
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ) : hasSearched ? (
          <div className="py-12 text-center text-sm text-[var(--text-dim)]">
            No matching {mode}s found. Try a broader query or turn off the downloadable-only filter.
          </div>
        ) : (
          <div className="py-12 text-center text-sm text-[var(--text-dim)]">
            Search for an artist, title, or genre above to discover {mode}s and whole-release downloads.
          </div>
        )
      ) : (
        /* Track Results */
        <>
          {tracks.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {tracks.length} result(s) · {tracks.filter((t) => t.downloadable).length} free downloads ·{' '}
                  {selectedTracks.length} selected
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      selectedIds.size === tracks.length
                        ? new Set()
                        : new Set(tracks.map((t) => t.id))
                    )
                  }
                  className="text-xs font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                >
                  {selectedIds.size === tracks.length ? 'Clear' : 'Select All'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {playlists.length > 0 && (
                  <select
                    value={targetPlaylistId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setTargetPlaylistId(id);
                      if (id && selectedTracks.length) {
                        void addTracksToPlaylist(id, selectedTracks);
                      }
                    }}
                    aria-label="Add selected tracks to playlist"
                    className="h-8 px-3 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                  >
                    <option value="">Add selected to playlist...</option>
                    {playlists.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => void queueDownloads(selectedTracks.length ? selectedTracks : tracks)}
                  className="h-8 px-3.5 rounded-lg btn-prism text-xs font-semibold whitespace-nowrap"
                >
                  Save All Downloadable (
                  {(selectedTracks.length ? selectedTracks : tracks).filter((t) => t.downloadable).length}
                  )
                </button>

                <button
                  type="button"
                  onClick={() => setShowFolderModal(true)}
                  className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Create Smart Folder</span>
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-16 rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] animate-pulse"
                />
              ))}
            </div>
          ) : tracks.length > 0 ? (
            <div className="divide-y divide-[var(--border-subtle)]">
              {tracks.map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  allTracks={tracks}
                  selected={selectedIds.has(track.id)}
                  onToggleSelect={() =>
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(track.id)) next.delete(track.id);
                      else next.add(track.id);
                      return next;
                    })
                  }
                  onAddPlaylist={
                    playlists.length > 0
                      ? () => void addTracksToPlaylist(targetPlaylistId || playlists[0].id, [track])
                      : undefined
                  }
                />
              ))}
            </div>
          ) : hasSearched ? (
            <div className="py-12 text-center text-sm text-[var(--text-dim)]">
              No matching tracks found. Try a broader query or turn off the downloadable-only filter.
            </div>
          ) : (
            <div className="py-10 text-center space-y-4">
              <p className="text-sm text-[var(--text-dim)]">
                Pick a quick style below or type any song, artist, or genre above.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {['Amapiano', 'Afrobeat', 'Jazz', 'Hip-Hop', 'House', 'Acoustic'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setQuery(tag);
                      void runSearch(undefined, 'tracks', tag, onlyDownloadable);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text-main)] transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {showFolderModal && (
        <SmartFolderModal
          tracks={selectedTracks.length ? selectedTracks : tracks}
          defaultName={query.trim() || 'Discovered Music'}
          onClose={() => setShowFolderModal(false)}
        />
      )}

      {activeRelease && (
        <ReleaseDetailModal release={activeRelease} onClose={() => setActiveRelease(null)} />
      )}
    </div>
  );
};

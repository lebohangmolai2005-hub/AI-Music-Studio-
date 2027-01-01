import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Compass, Disc3, Download, FolderArchive, Plug, RotateCw, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import afrobeatImg from '../assets/images/genre_afrobeat_brass_1798713106092.jpg';
import amapianoImg from '../assets/images/genre_amapiano_night_1798713106330.jpg';
import hiphopImg from '../assets/images/genre_hiphop_cassette_1798713106573.jpg';
import heroStudioImg from '../assets/images/hero_studio_vinyl_1798713105722.jpg';
import { TrackRow } from '../components/TrackRow';
import { useApp } from '../context/AppContext';
import { usePlayer } from '../context/PlayerContext';
import type { TrackResult } from '../types/music';

const POPULAR_GENRES = [
  {
    name: 'South African Amapiano',
    subtitle: 'Log-drum grooves & soulful keys',
    image: amapianoImg,
    cropClass: 'object-cover',
    gradient: 'from-violet-950/90 via-fuchsia-950/55 to-transparent',
    prompt: 'Create a playlist of 25 South African Amapiano songs',
  },
  {
    name: 'Afrobeat',
    subtitle: 'Warm percussion & contemporary rhythm',
    image: afrobeatImg,
    cropClass: 'object-cover',
    gradient: 'from-rose-950/90 via-orange-950/55 to-transparent',
    prompt: 'Create a playlist containing 20 Afrobeat songs',
  },
  {
    name: 'Old-School Hip-Hop',
    subtitle: 'Classic breaks & golden-era lyricism',
    image: hiphopImg,
    cropClass: 'object-cover scale-[1.32]',
    gradient: 'from-cyan-950/90 via-indigo-950/55 to-transparent',
    prompt: 'Create a playlist of classic old-school hip-hop tracks',
  },
  {
    name: 'Deep House',
    subtitle: 'Late-night four-on-the-floor sets',
    image: null,
    cropClass: '',
    gradient: 'from-violet-600 via-fuchsia-600 to-cyan-600',
    prompt: 'Find the best 30 deep house music tracks',
  },
  {
    name: 'Romantic Acoustic',
    subtitle: 'Warm ballads for a shareable folder',
    image: null,
    cropClass: '',
    gradient: 'from-rose-600 via-pink-600 to-purple-700',
    prompt: 'Create a folder containing romantic songs I can share',
  },
  {
    name: 'Open Archive Jazz',
    subtitle: 'Public-domain albums ready for instant save',
    image: null,
    cropClass: '',
    gradient: 'from-cyan-600 via-teal-600 to-indigo-700',
    prompt: 'Find downloadable public-domain jazz albums on Internet Archive',
  },
];

export const HomePage: React.FC = () => {
  const {
    sendPromptToAssistant,
    triggerGlobalSearch,
    playlists,
    downloads,
    setActiveTab,
  } = useApp();
  const { playTrack } = usePlayer();
  const [heroMode, setHeroMode] = useState<'ai' | 'search'>('ai');
  const [prompt, setPrompt] = useState('');
  const [trending, setTrending] = useState<TrackResult[]>([]);
  const [loadingTrending, setLoadingTrending] = useState(true);
  const [trendingError, setTrendingError] = useState<string | null>(null);

  const loadTrending = useCallback(() => {
    setLoadingTrending(true);
    setTrendingError(null);
    api
      .getTrending('South Africa')
      .then((d) => {
        setTrending(d.tracks.slice(0, 8));
        setTrendingError(null);
      })
      .catch((err) => {
        setTrending([]);
        setTrendingError(err instanceof Error ? err.message : 'Unable to load trending tracks');
      })
      .finally(() => setLoadingTrending(false));
  }, []);

  useEffect(() => {
    loadTrending();
  }, [loadTrending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = prompt.trim();
    if (!text) return;
    if (heroMode === 'search') triggerGlobalSearch(text);
    else void sendPromptToAssistant(text);
    setPrompt('');
  };

  const recentDownloads = downloads.filter((d) => d.status === 'completed').slice(0, 5);

  return (
    <div className="space-y-8 pb-8">
      {/* Vibrant Creative Studio Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[#0A0718]">
        <img
          src={heroStudioImg}
          alt="Creative music studio desk"
          className="absolute inset-0 w-full h-full object-cover opacity-40"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(125deg, rgba(10,7,24,0.92) 0%, rgba(76,29,149,0.68) 52%, rgba(190,24,93,0.48) 100%)',
          }}
        />

        <div className="relative p-6 sm:p-10 max-w-3xl space-y-6">
          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
              Your vibrant <span className="text-prism">all-platform</span> music studio.
            </h1>
            <p className="text-sm sm:text-base text-slate-200 max-w-xl leading-relaxed">
              Search tracks, singles, EPs, and albums across Deezer, Apple Music, Internet Archive, Jamendo, Spotify, and YouTube — and save authorised audio straight to your device in one click.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="inline-flex p-1 rounded-xl bg-black/35 border border-white/15 backdrop-blur">
              <button
                type="button"
                onClick={() => setHeroMode('ai')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  heroMode === 'ai' ? 'btn-prism text-white' : 'text-slate-200 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Studio</span>
              </button>
              <button
                type="button"
                onClick={() => setHeroMode('search')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  heroMode === 'search' ? 'btn-prism text-white' : 'text-slate-200 hover:text-white'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Instant Search</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  heroMode === 'ai'
                    ? 'Try: "Find downloadable jazz albums" or "Create 20 Afrobeat tracks"'
                    : 'Search songs, artists, singles, EPs, or albums...'
                }
                aria-label="Ask AI Music Assistant or Search All Platforms"
                className="flex-1 px-4 py-3 rounded-xl bg-black/50 backdrop-blur-md border border-white/20 text-sm text-white placeholder-slate-300 focus:outline-none focus:border-fuchsia-400"
              />
              <button
                type="submit"
                className="px-6 py-3 rounded-xl btn-prism font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>{heroMode === 'ai' ? 'Create' : 'Search All'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => triggerGlobalSearch('music', true)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-amber-300" />
                <span>Browse Free Downloads</span>
              </button>
              <button
                type="button"
                onClick={() => triggerGlobalSearch('amapiano')}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-slate-100 transition-colors"
              >
                Amapiano
              </button>
              <button
                type="button"
                onClick={() => triggerGlobalSearch('afrobeat')}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-slate-100 transition-colors"
              >
                Afrobeat
              </button>
              <button
                type="button"
                onClick={() => triggerGlobalSearch('jazz', true)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-slate-100 transition-colors"
              >
                Free Jazz
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Innovative Studio Quick Modules */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('discover')}
          className="text-left rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--accent)] p-5 space-y-2 transition-all hover:-translate-y-0.5"
        >
          <Compass className="w-5 h-5 text-[var(--accent-cyan)]" />
          <p className="font-display text-base font-semibold text-[var(--text-main)]">
            Singles, EPs & Albums
          </p>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Explore full tracklists across 6 catalogs with direct ZIP & one-click device save.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('playlists')}
          className="text-left rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--accent-secondary)] p-5 space-y-2 transition-all hover:-translate-y-0.5"
        >
          <FolderArchive className="w-5 h-5 text-[var(--accent-secondary)]" />
          <p className="font-display text-base font-semibold text-[var(--text-main)]">
            Smart Playlist Folders
          </p>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Auto-group by artist or genre, export M3U/ZIP bundles, and share instantly via QR code.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('integrations')}
          className="text-left rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--accent)] p-5 space-y-2 transition-all hover:-translate-y-0.5"
        >
          <Plug className="w-5 h-5 text-[var(--accent)]" />
          <p className="font-display text-base font-semibold text-[var(--text-main)]">
            Chrome · Edge · Win · Android
          </p>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Sync links from your browser, open Windows Explorer folders, or host privately on your phone.
          </p>
        </button>
      </section>

      {/* Vibrant Genre Mood Cards */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-[var(--text-main)]">
            Curated Sonic Moods
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab('discover')}
            className="text-xs font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap"
          >
            Browse all catalogs
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {POPULAR_GENRES.map((genre) => (
            <button
              key={genre.name}
              type="button"
              onClick={() => void sendPromptToAssistant(genre.prompt)}
              className="group relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] text-left h-36 flex flex-col justify-end p-5 hover:scale-[1.01] transition-transform"
            >
              {genre.image ? (
                <>
                  <img
                    src={genre.image}
                    alt={genre.name}
                    className={`absolute inset-0 w-full h-full ${genre.cropClass} group-hover:scale-105 transition-transform duration-300`}
                  />
                  <div className={`absolute inset-0 bg-gradient-to-t ${genre.gradient}`} />
                </>
              ) : (
                <div className={`absolute inset-0 bg-gradient-to-br ${genre.gradient} opacity-90 group-hover:opacity-100 transition-opacity`} />
              )}
              <div className="relative space-y-0.5">
                <p className="font-display text-base font-bold text-white">{genre.name}</p>
                <p className="text-xs text-white/85">{genre.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Trending in South Africa */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-[var(--text-main)]">
            Trending in South Africa
          </h2>
          <button
            type="button"
            onClick={() => void sendPromptToAssistant('Find trending music from South Africa')}
            className="text-xs font-semibold text-[var(--accent-text)] hover:underline whitespace-nowrap"
          >
            Build playlist from charts
          </button>
        </div>

        {loadingTrending ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-16 rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] animate-pulse"
              />
            ))}
          </div>
        ) : trendingError ? (
          <div className="py-5 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-panel)] flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--text-muted)]">
            <span>Could not load the live chart right now.</span>
            <button
              type="button"
              onClick={loadTrending}
              className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--text-main)] inline-flex items-center gap-1.5"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        ) : trending.length === 0 ? (
          <div className="py-6 border-t border-[var(--border-subtle)] text-sm text-[var(--text-dim)]">
            No trending tracks returned at the moment.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 border-t border-[var(--border-subtle)] pt-3">
            {trending.map((track) => (
              <TrackRow key={track.id} track={track} allTracks={trending} />
            ))}
          </div>
        )}
      </section>

      {/* Recent Playlists & Downloads */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-4 border-t border-[var(--border-subtle)]">
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
              Recent Playlists
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('playlists')}
              className="text-xs font-medium text-[var(--accent-text)] hover:underline"
            >
              View all
            </button>
          </div>
          {playlists.length === 0 ? (
            <p className="text-sm text-[var(--text-dim)] py-3">
              No playlists saved yet. Ask AI Studio above or create one in Playlists.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {playlists.slice(0, 5).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveTab('playlists')}
                  className="w-full py-3 flex items-center justify-between text-left hover:text-[var(--accent-text)] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-main)] truncate">{p.name}</p>
                    <p className="text-xs text-[var(--text-dim)] tabular-nums mt-0.5">
                      {p.tracks.length} tracks · Folder: {p.folderName}
                    </p>
                  </div>
                  <span className="text-xs text-[var(--text-muted)] shrink-0 ml-4">Open</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
              Recent Library Downloads
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('downloads')}
              className="text-xs font-medium text-[var(--accent-text)] hover:underline"
            >
              Open downloads
            </button>
          </div>
          {recentDownloads.length === 0 ? (
            <p className="text-sm text-[var(--text-dim)] py-3">
              No files saved to library yet. Click Save on any downloadable track for instant device downloads.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentDownloads.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() =>
                    playTrack({
                      id: d.id,
                      title: d.track.title,
                      artist: d.track.artist,
                      artworkUrl: d.track.artworkUrl,
                      audioUrl: `/api/downloads/${encodeURIComponent(d.id)}/stream`,
                      isLocalDownload: true,
                    })
                  }
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:text-[var(--accent-text)] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Disc3 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-main)] truncate">
                        {d.track.title}
                      </p>
                      <p className="text-xs text-[var(--text-dim)] truncate mt-0.5">
                        {d.track.artist} · {d.format.toUpperCase()}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-[var(--text-muted)] shrink-0">Play</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

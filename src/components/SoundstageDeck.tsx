import React from 'react';
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { formatDuration } from '../api/client';
import { useApp } from '../context/AppContext';
import { usePlayer } from '../context/PlayerContext';
import type { AppTheme } from '../types/music';
import { Artwork } from './Artwork';

interface SoundstageDeckProps {
  onClose: () => void;
}

const THEME_SWATCHES: Array<{ id: AppTheme; label: string; bg: string }> = [
  { id: 'sunset', label: 'Sunset', bg: 'linear-gradient(135deg,#fbbf24,#ff5e3a,#ec4899)' },
  { id: 'tropical', label: 'Tropical', bg: 'linear-gradient(135deg,#10e5a5,#00d4ff,#facc15)' },
  { id: 'aurora', label: 'Aurora', bg: 'linear-gradient(135deg,#8b5cf6,#ec4899,#22d3ee)' },
  { id: 'solaris', label: 'Solaris', bg: 'linear-gradient(135deg,#f8f4ff,#7c3aed,#e11d48)' },
];

const VISUALIZER_DELAYS = [
  0, 120, 260, 80, 310, 170, 50, 220, 340, 140, 290, 95, 210, 370, 160, 60,
];

export const SoundstageDeck: React.FC<SoundstageDeckProps> = ({ onClose }) => {
  const { theme, setTheme } = useApp();
  const {
    current,
    playing,
    shuffle,
    repeat,
    currentTime,
    duration,
    togglePlay,
    next,
    prev,
    seek,
    toggleShuffle,
    cycleRepeat,
  } = usePlayer();

  if (!current) return null;

  return (
    <div
      className="fixed inset-0 z-50 aurora-canvas flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Soundstage Vinyl Visualizer"
    >
      {/* Ambient Prism Halo */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[540px] rounded-full opacity-35 blur-3xl"
        style={{ backgroundImage: 'var(--gradient-cta)' }}
      />

      {/* Top Controls */}
      <div className="relative z-10 px-6 h-16 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-panel)] backdrop-blur-xl">
        <span className="font-display font-bold text-sm tracking-wide uppercase text-prism">
          Soundstage Live Deck
        </span>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5" aria-label="Switch studio vibe">
            {THEME_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                title={`Switch to ${sw.label} theme`}
                aria-label={`${sw.label} theme`}
                onClick={() => setTheme(sw.id)}
                className={`w-6 h-6 rounded-full transition-transform ${
                  theme === sw.id ? 'scale-110 ring-2 ring-white' : 'opacity-75 hover:opacity-100'
                }`}
                style={{ background: sw.bg }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Soundstage"
            className="h-9 w-9 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[var(--text-main)] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Vinyl Stage */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-8 gap-8 overflow-y-auto">
        {/* Spinning Record */}
        <div className="relative w-64 h-64 sm:w-80 sm:h-80 flex items-center justify-center">
          <div
            className={`relative w-full h-full rounded-full p-5 shadow-2xl border border-white/15 vinyl-spin ${
              playing ? '' : 'vinyl-paused'
            }`}
            style={{
              background:
                'repeating-radial-gradient(circle at center, #111 0px, #111 3px, #1f1b24 4px, #111 6px)',
            }}
          >
            <div className="w-full h-full rounded-full overflow-hidden ring-4 ring-white/15 relative">
              <Artwork
                src={current.artworkUrl}
                alt={current.title}
                className="w-full h-full rounded-full"
              />
              <div className="w-8 h-8 rounded-full bg-[var(--surface-canvas)] border-2 border-white/40 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />
            </div>
          </div>
        </div>

        {/* Track Title */}
        <div className="text-center max-w-xl space-y-1.5">
          <h2 className="font-display text-2xl sm:text-4xl font-bold text-[var(--text-main)] leading-tight">
            {current.title}
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-muted)]">
            {current.artist}
            {current.isLocalDownload ? ' · Downloaded on Device' : ' · Live Stream Preview'}
          </p>
        </div>

        {/* 16-Bar Live Harmonic Equalizer */}
        <div className="flex items-end justify-center gap-1.5 h-12 w-full max-w-md" aria-hidden="true">
          {VISUALIZER_DELAYS.map((delay, i) => (
            <span
              key={i}
              className={`w-2 h-full rounded-full transition-opacity ${
                playing ? 'eq-bar' : 'opacity-25 scale-y-[0.2]'
              }`}
              style={{
                animationDelay: `${delay}ms`,
                background:
                  i % 3 === 0
                    ? 'var(--accent)'
                    : i % 3 === 1
                    ? 'var(--accent-secondary)'
                    : 'var(--accent-cyan)',
              }}
            />
          ))}
        </div>

        {/* Scrub + Transport */}
        <div className="w-full max-w-lg space-y-4">
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums text-xs text-[var(--text-dim)] w-10 text-right">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              aria-label="Seek position"
              min={0}
              max={duration > 0 ? duration : 30}
              step={0.1}
              value={Math.min(currentTime, duration > 0 ? duration : 30)}
              onChange={(e) => seek(Number(e.target.value))}
              className="flex-1 accent-[var(--accent)] h-1.5 rounded-full cursor-pointer"
            />
            <span className="font-mono tabular-nums text-xs text-[var(--text-dim)] w-10">
              {duration > 0 ? formatDuration(duration) : '0:30'}
            </span>
          </div>

          <div className="flex items-center justify-center gap-7">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              className={shuffle ? 'text-[var(--accent-secondary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}
            >
              <Shuffle className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous track"
              className="text-[var(--text-main)] hover:text-[var(--accent)] transition-colors"
            >
              <SkipBack className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="w-16 h-16 rounded-full btn-prism flex items-center justify-center"
            >
              {playing ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-1" />}
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next track"
              className="text-[var(--text-main)] hover:text-[var(--accent)] transition-colors"
            >
              <SkipForward className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={cycleRepeat}
              aria-label="Cycle repeat mode"
              className={repeat !== 'off' ? 'text-[var(--accent-cyan)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'}
            >
              {repeat === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

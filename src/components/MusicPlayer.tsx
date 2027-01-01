import React, { useState } from 'react';
import {
  ListMusic,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { formatDuration } from '../api/client';
import { usePlayer } from '../context/PlayerContext';
import { Artwork } from './Artwork';
import { SoundstageDeck } from './SoundstageDeck';

const EQ_DELAYS = [0, 140, 280, 90, 220, 340, 180, 60];

export const MusicPlayer: React.FC = () => {
  const {
    current,
    queue,
    playing,
    buffering,
    playbackError,
    shuffle,
    repeat,
    volume,
    currentTime,
    duration,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleShuffle,
    cycleRepeat,
    playTrack,
    removeFromQueue,
    clearError,
  } = usePlayer();
  const [showQueue, setShowQueue] = useState(false);
  const [showStage, setShowStage] = useState(false);

  if (!current) return null;

  return (
    <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--surface-panel)] backdrop-blur-xl px-4 py-2.5 sm:py-3 relative z-30">
      {playbackError && (
        <div className="max-w-7xl mx-auto mb-2 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 flex items-center justify-between gap-3 text-xs text-[var(--text-main)]">
          <span className="truncate">{playbackError}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={next}
              className="font-semibold text-[var(--accent-text)] hover:underline"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss audio notice"
              className="text-[var(--text-muted)] hover:text-[var(--text-main)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {showQueue && (
        <div className="absolute bottom-full right-4 mb-2 w-80 max-h-72 overflow-y-auto rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-3 shadow-2xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-[var(--text-main)]">
              Up Next ({queue.length})
            </span>
            <button
              type="button"
              onClick={() => setShowQueue(false)}
              className="text-[var(--text-dim)] hover:text-[var(--text-main)]"
              aria-label="Close queue"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-0.5">
            {queue.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors ${
                  item.id === current.id
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => playTrack(item, queue)}
                  className="text-left truncate flex-1"
                >
                  {item.artist} · {item.title}
                </button>
                <button
                  type="button"
                  onClick={() => removeFromQueue(item.id)}
                  className="text-[var(--text-dim)] hover:text-[var(--text-main)] shrink-0"
                  aria-label={`Remove ${item.title} from queue`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 w-full sm:w-72 min-w-0">
          <Artwork src={current.artworkUrl} alt={current.title} className="w-11 h-11 rounded-xl shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[var(--text-main)] truncate">
              {current.title}
            </p>
            <p className="text-xs text-[var(--text-muted)] truncate">
              {current.artist}
              {current.isLocalDownload ? ' · Device Library' : ' · Live Preview'}
            </p>
          </div>
          <div className="hidden lg:flex items-end gap-[3px] h-5 shrink-0" aria-hidden="true">
            {EQ_DELAYS.map((delay, i) => (
              <span
                key={i}
                className={`w-[3px] h-full rounded-full ${playing ? 'eq-bar' : 'opacity-25 scale-y-[0.25]'}`}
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
        </div>

        <div className="flex flex-col items-center gap-1.5 flex-1 w-full max-w-xl">
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Toggle shuffle"
              className={`transition-colors ${
                shuffle ? 'text-[var(--accent-secondary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={prev}
              aria-label="Previous track"
              className="text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-full btn-prism flex items-center justify-center"
            >
              {buffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : playing ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next track"
              className="text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={cycleRepeat}
              aria-label="Cycle repeat mode"
              className={`transition-colors ${
                repeat !== 'off' ? 'text-[var(--accent-cyan)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              {repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center gap-2.5 w-full">
            <span className="font-mono tabular-nums text-[11px] text-[var(--text-dim)] w-9 text-right">
              {formatDuration(currentTime)}
            </span>
            <input
              type="range"
              aria-label="Seek audio position"
              min={0}
              max={duration > 0 ? duration : 30}
              step={0.1}
              value={Math.min(currentTime, duration > 0 ? duration : 30)}
              onChange={(e) => seek(Number(e.target.value))}
              className="flex-1 accent-[var(--accent)] h-1.5 rounded-full cursor-pointer"
            />
            <span className="font-mono tabular-nums text-[11px] text-[var(--text-dim)] w-9">
              {duration > 0 ? formatDuration(duration) : '0:30'}
            </span>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-3 w-48 justify-end">
          <button
            type="button"
            onClick={() => setVolume(volume > 0 ? 0 : 0.85)}
            aria-label={volume === 0 ? 'Unmute' : 'Mute'}
            className="text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors"
          >
            {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="w-20 accent-[var(--accent)] h-1.5 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setShowStage(true)}
            aria-label="Open Soundstage visualizer"
            title="Open Spinning Vinyl Soundstage"
            className="text-[var(--accent-text)] hover:scale-110 transition-transform"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowQueue((s) => !s)}
            aria-label="Toggle queue"
            className={`transition-colors ${
              showQueue ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <ListMusic className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showStage && <SoundstageDeck onClose={() => setShowStage(false)} />}
    </div>
  );
};

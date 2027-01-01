import React from 'react';
import { Download, Pause, Play, RotateCw, Trash2 } from 'lucide-react';
import { api, formatBytes } from '../api/client';
import { useApp } from '../context/AppContext';
import { usePlayer } from '../context/PlayerContext';

export const DownloadsPage: React.FC = () => {
  const { downloads, refreshAll, triggerGlobalSearch, notify } = useApp();
  const { playTrack } = usePlayer();
  const [clearing, setClearing] = React.useState(false);

  const activeCount = downloads.filter(
    (d) => d.status === 'downloading' || d.status === 'queued'
  ).length;
  const completedCount = downloads.filter((d) => d.status === 'completed').length;

  const clearCompleted = async () => {
    const done = downloads.filter((d) => d.status === 'completed');
    if (!done.length) return;
    setClearing(true);
    try {
      await Promise.allSettled(done.map((d) => api.deleteDownload(d.id)));
      await refreshAll();
      notify(`Cleared ${done.length} completed item(s).`);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[var(--text-main)]">
            Downloads
          </h1>
          <p className="text-sm text-[var(--text-muted)] tabular-nums">
            {completedCount} completed · {activeCount} active · One-click Save to Device enabled on every completed file
          </p>
        </div>

        {completedCount > 0 && (
          <button
            type="button"
            disabled={clearing}
            onClick={() => void clearCompleted()}
            className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] hover:border-red-500/40 text-xs font-medium text-[var(--text-muted)] hover:text-red-400 disabled:opacity-50"
          >
            {clearing ? 'Clearing...' : 'Clear Completed'}
          </button>
        )}
      </div>

      {downloads.length === 0 ? (
        <div className="py-14 border-t border-[var(--border-subtle)] text-center space-y-4">
          <p className="text-sm text-[var(--text-dim)] max-w-md mx-auto">
            No downloads yet. Tap <span className="font-semibold text-[var(--text-main)]">Save</span> on any free track to store it directly on your device.
          </p>
          <button
            type="button"
            onClick={() => triggerGlobalSearch('music', true)}
            className="h-9 px-4 rounded-xl btn-prism text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Find Free Music</span>
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {downloads.map((d) => (
            <div key={d.id} className="py-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[var(--text-main)] truncate">
                    {d.fileName}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums truncate">
                    <span className="capitalize">{d.status}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono uppercase">{d.format}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">
                      {formatBytes(d.bytesReceived)}
                      {d.totalBytes > 0 ? ` / ${formatBytes(d.totalBytes)}` : ''}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">{d.progress}%</span>
                  </p>
                  <p className="text-[11px] text-[var(--text-dim)] font-mono truncate mt-0.5">
                    {d.relativePath}
                  </p>
                  {d.error && <p className="text-xs text-red-500 mt-1">{d.error}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {d.status === 'downloading' && (
                    <button
                      type="button"
                      onClick={() => void api.pauseDownload(d.id)}
                      aria-label={`Pause ${d.fileName}`}
                      className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs flex items-center gap-1.5"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  )}
                  {d.status === 'paused' && (
                    <button
                      type="button"
                      onClick={() => void api.resumeDownload(d.id)}
                      className="h-8 px-3 rounded-lg btn-prism text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                  )}
                  {d.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => void api.retryDownload(d.id)}
                      className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  )}
                  {d.status === 'completed' && (
                    <>
                      <a
                        href={`/api/downloads/${encodeURIComponent(d.id)}/file`}
                        download
                        className="h-8 px-3 rounded-lg btn-prism text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Save to Device</span>
                      </a>
                      <button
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
                        className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Play</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => void api.deleteDownload(d.id).then(refreshAll)}
                    aria-label={`Delete ${d.fileName}`}
                    className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] hover:border-red-500/40 text-[var(--text-muted)] hover:text-red-500 flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="w-full h-1.5 bg-[var(--surface-hover)] rounded-full overflow-hidden">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.max(d.progress, d.status === 'downloading' ? 5 : 0)}%`,
                    background:
                      d.status === 'failed'
                        ? '#ef4444'
                        : d.status === 'paused'
                        ? '#f59e0b'
                        : 'var(--gradient-cta)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

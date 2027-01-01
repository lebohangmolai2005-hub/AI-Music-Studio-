import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Archive, Check, Copy, FileAudio, X } from 'lucide-react';
import type { Playlist } from '../types/music';

interface ShareModalProps {
  playlist: Playlist;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ playlist, onClose }) => {
  const [copied, setCopied] = useState(false);
  const shareUrl = `${window.location.origin}/?share=${encodeURIComponent(playlist.shareId)}`;
  const downloadableCount = playlist.tracks.filter((t) => t.downloadable).length;
  const linkOnlyCount = playlist.tracks.length - downloadableCount;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${playlist.name}`}
    >
      <div className="w-full max-w-md rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display font-semibold text-base text-[var(--text-main)]">
              Share {playlist.name}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
              {downloadableCount} downloadable audio file(s) · {linkOnlyCount} official link(s)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-[var(--text-main)] hover:bg-[var(--surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex justify-center p-5 rounded-xl bg-white border border-slate-200">
          <QRCodeSVG value={shareUrl} size={168} level="M" />
        </div>

        <div className="flex items-center gap-2">
          <input
            readOnly
            value={shareUrl}
            aria-label="Shareable playlist link"
            className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text-main)]"
          />
          <button
            type="button"
            onClick={() => void copyLink()}
            className="px-3.5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Link'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <a
            href={`/api/playlists/${encodeURIComponent(playlist.id)}/zip`}
            className="py-2.5 px-3 rounded-lg bg-[var(--surface-card)] hover:bg-[var(--surface-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Export ZIP</span>
          </a>
          <a
            href={`/api/playlists/${encodeURIComponent(playlist.id)}/m3u`}
            className="py-2.5 px-3 rounded-lg bg-[var(--surface-card)] hover:bg-[var(--surface-hover)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <FileAudio className="w-3.5 h-3.5" />
            <span>Export M3U</span>
          </a>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'h-9 px-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-medium text-[var(--text-main)] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors'
            : 'w-full h-9 px-3.5 rounded-xl btn-prism text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap'
        }
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Install App' : 'Install on Phone'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install AI Music Hub privately on your phone"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--text-main)]">
                  Install Privately on Your Phone
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  No Play Store publishing required — runs full-screen like a native app just for you.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-[var(--text-dim)] hover:text-[var(--text-main)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-xs text-[var(--text-main)] space-y-2 list-decimal list-inside">
                <li>Open this private link in Safari on your iPhone or iPad.</li>
                <li>Tap the <strong>Share</strong> button in the browser bar.</li>
                <li>Choose <strong>Add to Home Screen</strong> and tap <strong>Add</strong>.</li>
              </ol>
            ) : (
              <ol className="text-xs text-[var(--text-main)] space-y-2 list-decimal list-inside">
                <li>Open this private app link in <strong>Chrome</strong> or <strong>Edge</strong> on your Android phone.</li>
                <li>Tap the <strong>⋮ menu</strong> (top right) and select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                <li>Want a standalone <strong>.APK file</strong>? Open <strong>Devices</strong> and download the Android Companion source ZIP to build a private unsigned/debug APK with Android Studio — zero Play Store upload needed.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full h-9 rounded-xl btn-prism text-xs font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

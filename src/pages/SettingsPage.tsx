import React from 'react';
import { Check, Info, Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AudioFormat } from '../types/music';

const FORMAT_OPTIONS: Array<{ value: AudioFormat; label: string }> = [
  { value: 'mp3', label: 'MP3 (Broad compatibility)' },
  { value: 'flac', label: 'FLAC (Lossless where available)' },
  { value: 'wav', label: 'WAV (Uncompressed where available)' },
  { value: 'm4a', label: 'M4A (Apple Audio where available)' },
  { value: 'ogg', label: 'OGG Vorbis' },
];

export const SettingsPage: React.FC = () => {
  const { providers, defaultFormat, setDefaultFormat, theme, setTheme } = useApp();

  return (
    <div className="max-w-3xl space-y-10 pb-8">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">Settings</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Switch between vibrant Sonic Aurora (dark) and Solaris Light themes, set your preferred audio download format, and inspect connected music catalogs.
        </p>
      </div>

      <section className="space-y-3 pt-6 border-t border-[var(--border-subtle)]">
        <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
          Signature Vibrant Themes
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
          {[
            {
              id: 'sunset' as const,
              name: 'Electric Sunset',
              desc: 'Coral orange, gold & fuchsia velvet night',
              bg: 'linear-gradient(135deg, #0e0714 0%, #ff5e3a 55%, #ec4899 100%)',
              light: false,
            },
            {
              id: 'tropical' as const,
              name: 'Cyber Tropical',
              desc: 'Emerald, neon aqua & sunlit gold',
              bg: 'linear-gradient(135deg, #041016 0%, #10e5a5 52%, #00d4ff 100%)',
              light: false,
            },
            {
              id: 'aurora' as const,
              name: 'Sonic Aurora',
              desc: 'Electric violet, magenta & cyan cosmos',
              bg: 'linear-gradient(135deg, #07060f 0%, #8b5cf6 52%, #ec4899 100%)',
              light: false,
            },
            {
              id: 'solaris' as const,
              name: 'Solaris Light',
              desc: 'Bright pearl-lavender prism studio',
              bg: 'linear-gradient(135deg, #f8f4ff 0%, #7c3aed 52%, #e11d48 100%)',
              light: true,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              className={`p-4 rounded-2xl border text-left flex items-center gap-3.5 transition-all ${
                theme === t.id
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                  : 'bg-[var(--surface-panel)] border-[var(--border-subtle)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: t.bg }}
              >
                {t.light ? <Sun className="w-4 h-4 text-white" /> : <Moon className="w-4 h-4 text-white" />}
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--text-main)]">{t.name}</p>
                <p className="text-xs text-[var(--text-muted)]">{t.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3 pt-6 border-t border-[var(--border-subtle)]">
        <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
          Preferred Download Format
        </h2>
        <p className="text-xs text-[var(--text-muted)]">
          When a track offers multiple licensed formats, this format is selected first.
        </p>
        <div className="max-w-sm">
          <select
            value={defaultFormat}
            onChange={(e) => setDefaultFormat(e.target.value as AudioFormat)}
            aria-label="Preferred download format"
            className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
          >
            {FORMAT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="space-y-4 pt-6 border-t border-[var(--border-subtle)]">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
            Catalog & Service Integrations
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Credentials are managed exclusively on the server side via environment variables.
          </p>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {Object.entries(providers).map(([key, info]) => (
            <div key={key} className="py-4 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-0.5 max-w-lg">
                <p className="text-sm font-medium text-[var(--text-main)]">{info.label}</p>
                <p className="text-xs text-[var(--text-muted)]">{info.capability}</p>
                {!info.configured && info.envHint && (
                  <p className="text-[11px] text-[var(--text-dim)] font-mono mt-1">
                    {info.envHint}
                  </p>
                )}
              </div>

              {info.configured ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-text)] shrink-0">
                  <Check className="w-3.5 h-3.5" />
                  <span>Connected</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-dim)] shrink-0">
                  <Info className="w-3.5 h-3.5" />
                  <span>Optional setup</span>
                </span>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Download,
  Home,
  Library,
  ListMusic,
  MessageSquareText,
  Moon,
  Plug,
  Search,
  Settings,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavTab } from '../types/music';

const NAV_COMMANDS: Array<{ id: NavTab; label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Studio Home', desc: 'Dashboard, trending charts & quick launch', icon: Home },
  { id: 'assistant', label: 'AI Music Assistant', desc: 'Chat to curate playlists & run file commands', icon: MessageSquareText },
  { id: 'discover', label: 'Discover All Platforms', desc: 'Search tracks, singles, EPs & albums', icon: Compass },
  { id: 'playlists', label: 'Smart Playlists', desc: 'Organise folders, export M3U/ZIP & QR share', icon: ListMusic },
  { id: 'downloads', label: 'Download Manager', desc: 'Monitor progress, pause, resume & save to device', icon: Download },
  { id: 'library', label: 'Music Library', desc: 'Play & organise downloaded audio files', icon: Library },
  { id: 'integrations', label: 'Devices & Extensions', desc: 'Chrome, Edge, Windows & Android companions', icon: Plug },
  { id: 'settings', label: 'Theme & Settings', desc: 'Audio format, themes & catalog status', icon: Settings },
];

export const CommandPalette: React.FC = () => {
  const {
    commandOpen,
    setCommandOpen,
    setActiveTab,
    triggerGlobalSearch,
    sendPromptToAssistant,
    theme,
    toggleTheme,
  } = useApp();
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandOpen) {
      setInput('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [commandOpen]);

  if (!commandOpen) return null;

  const q = input.trim().toLowerCase();
  const filteredNav = NAV_COMMANDS.filter(
    (c) => !q || c.label.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)
  );

  const runSearch = () => {
    if (!input.trim()) return;
    triggerGlobalSearch(input.trim());
    setCommandOpen(false);
  };

  const runAssistant = () => {
    if (!input.trim()) return;
    void sendPromptToAssistant(input.trim());
    setCommandOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center pt-[14vh] px-4"
      onClick={() => setCommandOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (e.shiftKey) runAssistant();
                else runSearch();
              }
            }}
            placeholder="Search songs, albums, EPs across all platforms or type a command..."
            className="flex-1 bg-transparent text-sm text-[var(--text-main)] placeholder-[var(--text-dim)] focus:outline-none"
          />
          <span className="font-mono text-[10px] text-[var(--text-dim)] border border-[var(--border-subtle)] px-1.5 py-0.5 rounded">
            ESC
          </span>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          {input.trim() && (
            <div className="space-y-1 pb-2 mb-2 border-b border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={runSearch}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--surface-hover)] text-left transition-colors"
              >
                <Compass className="w-4 h-4 text-[var(--accent-cyan)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-main)] truncate">
                    Search all platforms for &ldquo;{input.trim()}&rdquo;
                  </p>
                  <p className="text-xs text-[var(--text-dim)]">
                    Deezer · Apple Music/iTunes · Internet Archive · Jamendo · Spotify · YouTube
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={runAssistant}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--surface-hover)] text-left transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[var(--accent-secondary)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-main)] truncate">
                    Ask AI Assistant: &ldquo;{input.trim()}&rdquo;
                  </p>
                  <p className="text-xs text-[var(--text-dim)]">Shift + Enter</p>
                </div>
              </button>
            </div>
          )}

          {filteredNav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setCommandOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[var(--surface-hover)] text-left transition-colors"
              >
                <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-main)]">{item.label}</p>
                  <p className="text-xs text-[var(--text-dim)] truncate">{item.desc}</p>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              toggleTheme();
              setCommandOpen(false);
            }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-[var(--surface-hover)] text-left transition-colors"
          >
            {theme === 'solaris' ? (
              <Moon className="w-4 h-4 text-[var(--accent)] shrink-0" />
            ) : (
              <Sun className="w-4 h-4 text-[var(--accent-secondary)] shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-[var(--text-main)]">
                Cycle Vibrant Theme (current: {theme})
              </p>
              <p className="text-xs text-[var(--text-dim)]">
                Electric Sunset · Cyber Tropical · Sonic Aurora · Solaris Light
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

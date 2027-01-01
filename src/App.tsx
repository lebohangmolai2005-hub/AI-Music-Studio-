import React, { useMemo, useState } from 'react';
import {
  Command,
  Compass,
  Disc3,
  Download,
  Home,
  Library,
  ListMusic,
  Menu,
  MessageSquareText,
  Moon,
  Plug,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MusicPlayer } from './components/MusicPlayer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Sidebar } from './components/Sidebar';
import { AppProvider, useApp } from './context/AppContext';
import { PlayerProvider } from './context/PlayerContext';
import { AssistantPage } from './pages/AssistantPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { DownloadsPage } from './pages/DownloadsPage';
import { HomePage } from './pages/HomePage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { LibraryPage } from './pages/LibraryPage';
import { PlaylistsPage } from './pages/PlaylistsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SharedPlaylistPage } from './pages/SharedPlaylistPage';
import type { NavTab } from './types/music';

const MOBILE_PRIMARY_TABS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Search', icon: Compass },
  { id: 'assistant', label: 'AI', icon: MessageSquareText },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'downloads', label: 'Downloads', icon: Download },
];

const MOBILE_MORE_TABS: Array<{
  id: NavTab;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'library', label: 'Music Library', desc: 'Play & organise saved files', icon: Library },
  { id: 'integrations', label: 'Devices & Apps', desc: 'Chrome, Edge, Windows & Android', icon: Plug },
  { id: 'settings', label: 'Settings', desc: 'Themes, audio format & catalogs', icon: Settings },
];

const Shell: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    toast,
    theme,
    toggleTheme,
    downloads,
    triggerGlobalSearch,
    setCommandOpen,
  } = useApp();
  const [quickQuery, setQuickQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const shareId = useMemo(
    () => new URLSearchParams(window.location.search).get('share'),
    []
  );

  const activeDownloads = downloads.filter(
    (d) => d.status === 'downloading' || d.status === 'queued'
  ).length;

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickQuery.trim()) return;
    triggerGlobalSearch(quickQuery.trim());
    setQuickQuery('');
  };

  if (shareId) {
    return (
      <div className="h-[100dvh] flex flex-col aurora-canvas overflow-hidden">
        <header className="h-14 shrink-0 px-6 border-b border-[var(--border-subtle)] bg-[var(--surface-panel)] backdrop-blur-xl flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg btn-prism flex items-center justify-center">
              <Disc3 className="w-4 h-4 text-white" />
            </div>
            <span className="font-display font-bold text-base text-[var(--text-main)] whitespace-nowrap shrink-0">
              AI Music Hub
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Switch theme"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)]"
          >
            {theme === 'solaris' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </header>
        <main className="flex-1 overflow-y-auto">
          <SharedPlaylistPage
            shareId={shareId}
            onBackHome={() => {
              window.history.replaceState({}, '', '/');
              window.location.reload();
            }}
          />
        </main>
        <MusicPlayer />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] flex flex-col aurora-canvas overflow-hidden">
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />

        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Desktop Top Command Bar */}
          <header className="hidden md:flex h-16 shrink-0 px-6 border-b border-[var(--border-subtle)] bg-[var(--surface-panel)] backdrop-blur-xl items-center justify-between gap-4">
            <form onSubmit={handleQuickSearch} className="relative flex-1 max-w-lg">
              <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search songs, artists, singles, EPs & albums..."
                aria-label="Instant multi-platform search"
                className="w-full h-10 pl-10 pr-4 rounded-xl bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] placeholder-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
              />
            </form>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="h-9 px-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <Command className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Quick Actions</span>
                <span className="font-mono text-[10px] text-[var(--text-dim)]">Ctrl+K</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('downloads')}
                className="h-9 px-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-cyan)] text-xs font-medium text-[var(--text-main)] flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-[var(--accent-cyan)]" />
                <span className="tabular-nums">
                  {activeDownloads > 0 ? `${activeDownloads} active` : 'Downloads'}
                </span>
              </button>

              <PWAInstallButton compact />

              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Cycle vibrant theme"
                title={`Theme: ${theme}`}
                className="h-9 w-9 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[var(--text-muted)] hover:text-[var(--text-main)] flex items-center justify-center transition-colors"
              >
                {theme === 'solaris' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* Clean Mobile Header */}
          <header className="md:hidden shrink-0 border-b border-[var(--border-subtle)] bg-[var(--surface-panel)] backdrop-blur-xl relative z-30">
            <div className="px-4 h-13 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('home');
                  setMobileMenuOpen(false);
                }}
                className="flex items-center gap-2"
              >
                <div className="w-7 h-7 rounded-lg btn-prism flex items-center justify-center shrink-0">
                  <Disc3 className="w-4 h-4 text-white" />
                </div>
                <span className="font-display font-bold text-sm text-[var(--text-main)] whitespace-nowrap shrink-0">
                  AI Music Hub
                </span>
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('discover');
                    setMobileMenuOpen(false);
                  }}
                  aria-label="Search music"
                  className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="Switch theme"
                  className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  {theme === 'solaris' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  aria-label="More options"
                  className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mobileMenuOpen && (
              <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-3 space-y-2 shadow-2xl">
                {MOBILE_MORE_TABS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors ${
                        active ? 'btn-prism text-white' : 'hover:bg-[var(--surface-hover)] text-[var(--text-main)]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium leading-tight">{item.label}</p>
                        <p className={`text-[11px] truncate ${active ? 'text-white/80' : 'text-[var(--text-muted)]'}`}>
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
                <div className="pt-1">
                  <PWAInstallButton />
                </div>
              </div>
            )}
          </header>

          <main className="flex-1 overflow-y-auto">
            <div className="max-w-6xl mx-auto px-4 sm:px-8 py-5 sm:py-8">
              {activeTab === 'home' && <HomePage />}
              {activeTab === 'assistant' && <AssistantPage />}
              {activeTab === 'discover' && <DiscoverPage />}
              {activeTab === 'playlists' && <PlaylistsPage />}
              {activeTab === 'downloads' && <DownloadsPage />}
              {activeTab === 'library' && <LibraryPage />}
              {activeTab === 'integrations' && <IntegrationsPage />}
              {activeTab === 'settings' && <SettingsPage />}
            </div>
          </main>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-28 md:bottom-24 right-4 left-4 md:left-auto z-50 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl text-center md:text-left ${
            toast.tone === 'error' ? 'bg-red-600 text-white' : 'btn-prism text-white'
          }`}
        >
          {toast.message}
        </div>
      )}

      <OfflineIndicator />
      <CommandPalette />
      <MusicPlayer />

      {/* Mobile Bottom Navigation (5 clean thumb-friendly tabs) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden shrink-0 border-t border-[var(--border-subtle)] bg-[var(--surface-panel)] backdrop-blur-xl px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] grid grid-cols-5 gap-1 z-30"
      >
        {MOBILE_PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-colors ${
                active
                  ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-semibold leading-none">{item.label}</span>
              {item.id === 'downloads' && activeDownloads > 0 && (
                <span className="absolute top-0.5 right-3 min-w-[16px] h-4 px-1 rounded-full btn-prism text-[9px] font-bold text-white flex items-center justify-center">
                  {activeDownloads}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PlayerProvider>
        <AppProvider>
          <Shell />
        </AppProvider>
      </PlayerProvider>
    </ErrorBoundary>
  );
}

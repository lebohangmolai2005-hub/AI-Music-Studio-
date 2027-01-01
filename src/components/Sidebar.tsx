import React from 'react';
import {
  Compass,
  Disc3,
  Download,
  Home,
  Library,
  ListMusic,
  MessageSquareText,
  Plug,
  Settings,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavTab } from '../types/music';
import { PWAInstallButton } from './PWAInstallButton';

export const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'assistant', label: 'AI Studio', icon: MessageSquareText },
  { id: 'discover', label: 'Discover All', icon: Compass },
  { id: 'playlists', label: 'Playlists', icon: ListMusic },
  { id: 'downloads', label: 'Downloads', icon: Download },
  { id: 'library', label: 'Library', icon: Library },
  { id: 'integrations', label: 'Devices', icon: Plug },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC = () => {
  const { activeTab, setActiveTab, downloads, playlists, theme, setTheme } = useApp();
  const activeCount = downloads.filter(
    (d) => d.status === 'downloading' || d.status === 'queued'
  ).length;
  const completedCount = downloads.filter((d) => d.status === 'completed').length;

  return (
    <aside className="w-60 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--surface-panel)] backdrop-blur-xl hidden md:flex flex-col">
      <div className="px-5 h-16 flex items-center gap-3 border-b border-[var(--border-subtle)]">
        <div className="w-8 h-8 rounded-xl btn-prism flex items-center justify-center shrink-0">
          <Disc3 className="w-4 h-4 text-white" />
        </div>
        <div className="min-w-0">
          <span className="font-display font-bold text-base tracking-tight text-[var(--text-main)] whitespace-nowrap block leading-tight">
            AI Music Hub
          </span>
          <span className="text-[10px] font-medium tracking-wider uppercase text-[var(--accent-text)]">
            Sonic Studio
          </span>
        </div>
      </div>

      <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'btn-prism text-white'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'downloads' && activeCount > 0 && (
                <span className="font-mono tabular-nums text-xs">
                  {activeCount}
                </span>
              )}
              {item.id === 'playlists' && playlists.length > 0 && (
                <span className={`font-mono tabular-nums text-xs ${active ? 'text-white/85' : 'text-[var(--text-dim)]'}`}>
                  {playlists.length}
                </span>
              )}
              {item.id === 'library' && completedCount > 0 && (
                <span className={`font-mono tabular-nums text-xs ${active ? 'text-white/85' : 'text-[var(--text-dim)]'}`}>
                  {completedCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[var(--border-subtle)] space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-medium text-[var(--text-dim)] capitalize">
            {theme === 'solaris' ? 'Solaris' : theme} vibe
          </span>
          <div className="flex items-center gap-1.5" role="group" aria-label="Theme swatches">
            {[
              { id: 'sunset' as const, label: 'Electric Sunset', bg: 'linear-gradient(135deg,#fbbf24,#ff5e3a,#ec4899)' },
              { id: 'tropical' as const, label: 'Cyber Tropical', bg: 'linear-gradient(135deg,#10e5a5,#00d4ff,#facc15)' },
              { id: 'aurora' as const, label: 'Sonic Aurora', bg: 'linear-gradient(135deg,#8b5cf6,#ec4899,#22d3ee)' },
              { id: 'solaris' as const, label: 'Solaris Light', bg: 'linear-gradient(135deg,#ffffff,#7c3aed,#e11d48)' },
            ].map((sw) => (
              <button
                key={sw.id}
                type="button"
                title={sw.label}
                aria-label={`Switch to ${sw.label}`}
                onClick={() => setTheme(sw.id)}
                className={`w-5 h-5 rounded-full transition-transform ${
                  theme === sw.id ? 'scale-110 ring-2 ring-[var(--text-main)]' : 'opacity-70 hover:opacity-100'
                }`}
                style={{ background: sw.bg }}
              />
            ))}
          </div>
        </div>
        <PWAInstallButton />
      </div>
    </aside>
  );
};

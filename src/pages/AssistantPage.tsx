import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Disc3,
  Edit2,
  Loader2,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { api, formatBytes } from '../api/client';
import { Artwork } from '../components/Artwork';
import { ReleaseDetailModal } from '../components/ReleaseDetailModal';
import { SmartFolderModal } from '../components/SmartFolderModal';
import { TrackRow } from '../components/TrackRow';
import { useApp } from '../context/AppContext';
import type { PendingFileAction, ReleaseResult, TrackResult } from '../types/music';

const EXAMPLE_REQUESTS = [
  'Create a playlist of 30 South African Amapiano songs',
  'Find downloadable jazz albums on Internet Archive',
  'Create a folder called My Amapiano Mix',
  'Find duplicate songs in my music library',
  'Open my downloaded music folder in File Explorer',
];

export const AssistantPage: React.FC = () => {
  const {
    projects,
    activeProjectId,
    setActiveProjectId,
    refreshAll,
    queueDownloads,
    pendingAssistantPrompt,
    clearPendingAssistantPrompt,
    setActiveTab,
    notify,
  } = useApp();

  const [input, setInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [folderModalTracks, setFolderModalTracks] = useState<TrackResult[] | null>(null);
  const [activeRelease, setActiveRelease] = useState<ReleaseResult | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [actionOverrides, setActionOverrides] = useState<Record<string, PendingFileAction>>({});
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) || null;

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeProject?.messages.length, sending]);

  const handleCreateProject = async () => {
    try {
      const { project } = await api.createProject('New Music Project');
      await refreshAll();
      setActiveProjectId(project.id);
      setError(null);
      setEditingId(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create project', 'error');
    }
  };

  const handleDeleteProject = async (id: string) => {
    await api.deleteProject(id);
    if (activeProjectId === id) setActiveProjectId(null);
    await refreshAll();
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;
    setError(null);
    setSending(true);
    try {
      let projId = activeProjectId;
      if (!projId) {
        const { project } = await api.createProject(text.slice(0, 42));
        projId = project.id;
        setActiveProjectId(projId);
      }
      await api.sendChat(projId, text, editingId || undefined);
      setInput('');
      setEditingId(null);
      await refreshAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (pendingAssistantPrompt && !sending) {
      const prompt = pendingAssistantPrompt;
      clearPendingAssistantPrompt();
      void handleSend(prompt);
    }
  }, [pendingAssistantPrompt]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmAction = async (id: string) => {
    setBusyActionId(id);
    try {
      const res = await api.confirmAction(id);
      setActionOverrides((prev) => ({ ...prev, [id]: res.action }));
      notify(res.message || 'Action completed.');
      await refreshAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to execute action', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCancelAction = async (id: string) => {
    setBusyActionId(id);
    try {
      const res = await api.cancelAction(id);
      setActionOverrides((prev) => ({ ...prev, [id]: res.action }));
      notify('Action cancelled.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to cancel action', 'error');
    } finally {
      setBusyActionId(null);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-5 h-[calc(100vh-11.5rem)] min-h-[520px]">
      {/* Conversation / Music Projects Sidebar */}
      <aside className="lg:w-60 shrink-0 flex flex-col gap-3 border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] pb-3 lg:pb-0 lg:pr-4">
        <button
          type="button"
          onClick={() => void handleCreateProject()}
          className="w-full py-2.5 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>New Project</span>
        </button>

        <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto flex-1">
          {projects.map((p) => (
            <div
              key={p.id}
              className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs cursor-pointer shrink-0 transition-colors ${
                p.id === activeProjectId
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--surface-hover)]'
              }`}
              onClick={() => setActiveProjectId(p.id)}
            >
              <span className="truncate max-w-[160px] lg:max-w-none">{p.title}</span>
              <button
                type="button"
                aria-label={`Delete project ${p.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDeleteProject(p.id);
                }}
                className="opacity-0 group-hover:opacity-100 text-[var(--text-dim)] hover:text-red-500 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {projects.length === 0 && (
            <p className="text-xs text-[var(--text-dim)] px-2 py-1 hidden lg:block">
              Your conversations appear here.
            </p>
          )}
        </div>
      </aside>

      {/* Main Chat Canvas */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto pr-1 space-y-6 pb-4">
          {!activeProject || activeProject.messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-5 py-10">
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-semibold text-[var(--text-main)]">
                  What would you like to listen to or organise?
                </h2>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  Ask for songs, singles, EPs, albums, playlists, or file management commands. File changes always ask for your confirmation first.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {EXAMPLE_REQUESTS.map((req) => (
                  <button
                    key={req}
                    type="button"
                    onClick={() => void handleSend(req)}
                    className="px-3.5 py-2 rounded-lg text-xs text-[var(--text-main)] bg-[var(--surface-panel)] hover:bg-[var(--surface-hover)] border border-[var(--border-subtle)] transition-colors"
                  >
                    {req}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeProject.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col gap-3 ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-3xl text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[var(--surface-panel)] border border-[var(--border-subtle)] text-[var(--text-main)] rounded-2xl px-4 py-3'
                      : 'text-[var(--text-main)] px-1 py-1'
                  }`}
                >
                  {msg.toolTrace && msg.toolTrace.length > 0 && (
                    <div className="mb-2.5 space-y-1 text-xs font-mono text-[var(--accent-text)]">
                      {msg.toolTrace.map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </div>
                  )}
                  <p>{msg.content}</p>
                  {msg.role === 'user' && (
                    <button
                      type="button"
                      onClick={() => {
                        setInput(msg.content);
                        setEditingId(msg.id);
                      }}
                      className="mt-2 text-xs text-[var(--text-dim)] hover:text-[var(--text-main)] inline-flex items-center gap-1"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                {/* Confirmation-Gated AI File Actions */}
                {msg.pendingActions && msg.pendingActions.length > 0 && (
                  <div className="w-full max-w-3xl space-y-2.5">
                    {msg.pendingActions.map((orig) => {
                      const act = actionOverrides[orig.id] || orig;
                      const isBusy = busyActionId === act.id;
                      return (
                        <div
                          key={act.id}
                          className="rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-4 space-y-3"
                        >
                          <div className="flex items-start gap-2.5">
                            <ShieldAlert className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                            <div className="space-y-1 min-w-0">
                              <p className="text-sm font-semibold text-[var(--text-main)]">
                                {act.summary}
                              </p>
                              {act.details.map((line, i) => (
                                <p key={i} className="text-xs text-[var(--text-muted)]">
                                  {line}
                                </p>
                              ))}
                              {act.resultMessage && (
                                <p className="text-xs font-medium text-[var(--accent-text)] pt-1">
                                  {act.resultMessage}
                                </p>
                              )}
                            </div>
                          </div>

                          {act.status === 'pending' ? (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleConfirmAction(act.id)}
                                className="h-8 px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>{isBusy ? 'Running...' : 'Confirm & Run'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleCancelAction(act.id)}
                                className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-muted)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Cancel</span>
                              </button>
                            </div>
                          ) : (
                            <p className="text-xs font-medium text-[var(--text-dim)] capitalize">
                              Status: {act.status}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Duplicate Scan Results */}
                {msg.duplicates && (
                  <div className="w-full max-w-3xl rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-4 space-y-2 text-xs">
                    <p className="font-semibold text-[var(--text-main)]">
                      Duplicate Check Results ({msg.duplicates.length} group(s))
                    </p>
                    {msg.duplicates.length === 0 ? (
                      <p className="text-[var(--text-muted)]">
                        No duplicate audio files were found in your downloads library.
                      </p>
                    ) : (
                      msg.duplicates.map((g) => (
                        <div key={g.signature} className="space-y-0.5 pt-1">
                          <p className="font-mono text-[var(--text-dim)]">
                            SHA-256 {g.signature.slice(0, 12)}… · {g.files.length} files
                          </p>
                          {g.files.map((f) => (
                            <p key={f.id} className="font-mono text-[var(--text-main)] truncate tabular-nums">
                              {f.relativePath} ({formatBytes(f.sizeBytes)})
                            </p>
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Releases (Singles, EPs, Albums) */}
                {msg.releases && msg.releases.length > 0 && (
                  <div className="w-full max-w-3xl grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {msg.releases.map((rel) => {
                      const typeLabel =
                        rel.releaseType === 'ep'
                          ? 'EP'
                          : rel.releaseType.charAt(0).toUpperCase() + rel.releaseType.slice(1);
                      return (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => setActiveRelease(rel)}
                          className="text-left rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/60 p-3 flex items-center gap-3 transition-colors"
                        >
                          <Artwork src={rel.artworkUrl} alt={rel.title} className="w-12 h-12 shrink-0" />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-[11px] font-medium text-[var(--accent-text)]">
                              {typeLabel} · {rel.source.replace('_', ' ')}
                            </p>
                            <p className="text-sm font-semibold text-[var(--text-main)] truncate">
                              {rel.title}
                            </p>
                            <p className="text-xs text-[var(--text-muted)] truncate">
                              {rel.artist}
                            </p>
                          </div>
                          <Disc3 className="w-4 h-4 text-[var(--text-dim)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {msg.playlist && (
                  <div className="w-full max-w-3xl py-3 px-4 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-[var(--text-main)]">
                        Playlist saved: {msg.playlist.name}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
                        {msg.playlist.tracks.length} tracks · Folder: Music/{msg.playlist.folderName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('playlists')}
                      className="px-3.5 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold whitespace-nowrap"
                    >
                      Open Playlist
                    </button>
                  </div>
                )}

                {msg.tracks && msg.tracks.length > 0 && (
                  <div className="w-full max-w-3xl space-y-2 border-t border-[var(--border-subtle)] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <span className="text-xs text-[var(--text-muted)] tabular-nums">
                        {msg.tracks.length} track(s) ·{' '}
                        {msg.tracks.filter((t) => t.downloadable).length} downloadable
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const chosen = msg.tracks!.filter((t) => selectedIds.has(t.id));
                            void queueDownloads(chosen.length ? chosen : msg.tracks!);
                          }}
                          className="h-8 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold whitespace-nowrap"
                        >
                          Download Authorised (
                          {selectedIds.size > 0
                            ? msg.tracks.filter((t) => selectedIds.has(t.id) && t.downloadable).length
                            : msg.tracks.filter((t) => t.downloadable).length}
                          )
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const chosen = msg.tracks!.filter((t) => selectedIds.has(t.id));
                            setFolderModalTracks(chosen.length ? chosen : msg.tracks!);
                          }}
                          className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Build Folder ZIP</span>
                        </button>
                      </div>
                    </div>
                    <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                      {msg.tracks.map((track) => (
                        <TrackRow
                          key={track.id}
                          track={track}
                          allTracks={msg.tracks}
                          selected={selectedIds.has(track.id)}
                          onToggleSelect={() => toggleSelect(track.id)}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-center gap-2.5 text-sm text-[var(--text-muted)] py-2">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
              <span>Searching music catalogs and preparing your response...</span>
            </div>
          )}

          {error && (
            <div className="max-w-3xl rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-500">
              {error}
            </div>
          )}
          <div ref={scrollEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="pt-3 border-t border-[var(--border-subtle)] space-y-2"
        >
          {editingId && (
            <div className="flex items-center justify-between text-xs text-amber-500 px-1">
              <span>Editing an earlier message — submitting will update from that point.</span>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setInput('');
                }}
                className="underline"
              >
                Cancel
              </button>
            </div>
          )}
          <div className="flex gap-2.5 items-end">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Ask for songs, singles, EPs, albums, folders, or duplicate scans..."
              aria-label="Message AI Music Assistant"
              className="flex-1 resize-none px-4 py-3 rounded-xl bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] placeholder-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="h-12 px-5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-45 text-[var(--accent-fg)] font-semibold text-sm flex items-center justify-center gap-2 shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </form>
      </div>

      {folderModalTracks && (
        <SmartFolderModal
          tracks={folderModalTracks}
          onClose={() => setFolderModalTracks(null)}
        />
      )}

      {activeRelease && (
        <ReleaseDetailModal release={activeRelease} onClose={() => setActiveRelease(null)} />
      )}
    </div>
  );
};

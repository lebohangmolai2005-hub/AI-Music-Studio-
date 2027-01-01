import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderPlus,
  KeyRound,
  Link2,
  Monitor,
  ScanSearch,
  ShieldCheck,
  Smartphone,
  Trash2,
  Globe,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, formatBytes, safeExternalUrl } from '../api/client';
import { useApp } from '../context/AppContext';
import type {
  BridgePermission,
  BridgeTokenView,
  DuplicateGroup,
  FileOperationLog,
  SavedLinkRecord,
} from '../types/music';

const CLIENT_OPTIONS: Array<{
  value: BridgeTokenView['clientType'];
  label: string;
}> = [
  { value: 'chrome', label: 'Google Chrome Extension' },
  { value: 'edge', label: 'Microsoft Edge Extension' },
  { value: 'windows_desktop', label: 'Windows Desktop Companion' },
  { value: 'android', label: 'Android Private App' },
];

const PERMISSION_LABELS: Record<BridgePermission, string> = {
  read_library: 'Read playlists & downloads',
  send_links: 'Send links to AI Assistant',
  queue_downloads: 'Queue authorised downloads',
  manage_files: 'Organise & manage local folders',
  open_explorer: 'Open folders in File Explorer',
};

const DEFAULT_PERMS: BridgePermission[] = [
  'read_library',
  'send_links',
  'queue_downloads',
];

export const IntegrationsPage: React.FC = () => {
  const { notify } = useApp();
  const [tokens, setTokens] = useState<BridgeTokenView[]>([]);
  const [availablePerms, setAvailablePerms] = useState<BridgePermission[]>(DEFAULT_PERMS);
  const [folders, setFolders] = useState<string[]>([]);
  const [logs, setLogs] = useState<FileOperationLog[]>([]);
  const [savedLinks, setSavedLinks] = useState<SavedLinkRecord[]>([]);
  const [preferredDir, setPreferredDir] = useState('D:\\Music\\AI Music Hub\\');
  const [savingDir, setSavingDir] = useState(false);

  const [label, setLabel] = useState('');
  const [clientType, setClientType] = useState<BridgeTokenView['clientType']>('chrome');
  const [selectedPerms, setSelectedPerms] = useState<BridgePermission[]>([
    'read_library',
    'send_links',
    'queue_downloads',
  ]);
  const [newRawToken, setNewRawToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [creatingToken, setCreatingToken] = useState(false);

  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [duplicates, setDuplicates] = useState<DuplicateGroup[] | null>(null);
  const [scanningDupes, setScanningDupes] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [tokRes, fileRes] = await Promise.all([
        api.listBridgeTokens(),
        api.getFilesOverview(),
      ]);
      setTokens(tokRes.tokens);
      if (tokRes.availablePermissions.length) {
        setAvailablePerms(tokRes.availablePermissions);
      }
      setFolders(fileRes.folders);
      setLogs(fileRes.logs);
      setSavedLinks(fileRes.savedLinks);
      if (fileRes.preferredDesktopDir) {
        setPreferredDir(fileRes.preferredDesktopDir);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load integrations data', 'error');
    }
  }, [notify]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const togglePerm = (perm: BridgePermission) => {
    setSelectedPerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || selectedPerms.length === 0) return;
    setCreatingToken(true);
    try {
      const res = await api.createBridgeToken(label.trim(), clientType, selectedPerms);
      setNewRawToken(res.rawToken);
      setCopiedToken(false);
      setLabel('');
      await loadData();
      notify(`Created pairing token for "${res.record.label}". Copy it now — it is only shown once.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create pairing token', 'error');
    } finally {
      setCreatingToken(false);
    }
  };

  const handleRevokeToken = async (id: string) => {
    try {
      await api.revokeBridgeToken(id);
      await loadData();
      notify('Pairing token revoked.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to revoke token', 'error');
    }
  };

  const handleCopyRawToken = async () => {
    if (!newRawToken) return;
    try {
      await navigator.clipboard.writeText(newRawToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      notify('Could not copy automatically. Select and copy the token manually.', 'error');
    }
  };

  const handleSaveDir = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preferredDir.trim()) return;
    setSavingDir(true);
    try {
      const res = await api.savePreferredDir(preferredDir.trim());
      setPreferredDir(res.preferredDesktopDir);
      notify('Saved preferred Windows music directory.');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save directory', 'error');
    } finally {
      setSavingDir(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setCreatingFolder(true);
    try {
      const res = await api.createFolder(newFolderName.trim());
      setNewFolderName('');
      await loadData();
      notify(`Created folder "${res.folder}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to create folder', 'error');
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleScanDuplicates = async () => {
    setScanningDupes(true);
    try {
      const res = await api.scanDuplicates();
      setDuplicates(res.groups);
      await loadData();
      notify(
        res.groups.length === 0
          ? 'No duplicate audio files found.'
          : `Found ${res.groups.length} duplicate group(s).`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Duplicate scan failed', 'error');
    } finally {
      setScanningDupes(false);
    }
  };

  const originUrl = window.location.origin;

  return (
    <div className="space-y-10 pb-10">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold text-[var(--text-main)]">
          Browser, Desktop & Mobile Integrations
        </h1>
        <p className="text-sm text-[var(--text-muted)] max-w-2xl">
          Connect Google Chrome, Microsoft Edge, the Windows File Explorer companion, and your private self-hosted Android app using scoped pairing tokens.
        </p>
      </div>

      {/* Companion Downloads */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Chrome + Edge */}
        <article className="rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 text-[var(--accent-text)]">
              <Globe className="w-5 h-5 shrink-0" />
              <span className="text-xs font-semibold uppercase tracking-wide">Manifest V3</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-main)]">
              Chrome & Edge Extension
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Send supported music links to the AI Assistant, queue authorised downloads, and inspect playlists from your browser toolbar.
            </p>
            <ol className="text-xs text-[var(--text-dim)] space-y-1 list-decimal list-inside">
              <li>Download and extract the extension ZIP.</li>
              <li>Open <span className="font-mono">chrome://extensions</span> or <span className="font-mono">edge://extensions</span>.</li>
              <li>Enable Developer Mode and click Load unpacked.</li>
              <li>Paste your server URL and pairing token in Settings.</li>
            </ol>
          </div>
          <a
            href="/api/integrations/extension.zip"
            className="h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Extension ZIP</span>
          </a>
        </article>

        {/* Windows Companion */}
        <article className="rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 text-[var(--accent-text)]">
              <Monitor className="w-5 h-5 shrink-0" />
              <span className="text-xs font-semibold uppercase tracking-wide">Electron Desktop</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-main)]">
              Windows File Explorer App
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Create folders, move and rename authorised files, find SHA-256 duplicates, generate M3U/ZIP archives, and open folders in Windows File Explorer.
            </p>
            <form onSubmit={(e) => void handleSaveDir(e)} className="space-y-1.5">
              <label
                htmlFor="preferred-desktop-dir"
                className="text-[11px] font-medium text-[var(--text-dim)] block"
              >
                Preferred Windows Music Directory
              </label>
              <div className="flex gap-1.5">
                <input
                  id="preferred-desktop-dir"
                  value={preferredDir}
                  onChange={(e) => setPreferredDir(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="submit"
                  disabled={savingDir}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[11px] font-medium text-[var(--text-main)] whitespace-nowrap shrink-0"
                >
                  {savingDir ? 'Saving' : 'Save'}
                </button>
              </div>
            </form>
          </div>
          <a
            href="/api/integrations/desktop.zip"
            className="h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Windows App ZIP</span>
          </a>
        </article>

        {/* Android Self-Hosted App */}
        <article className="rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 text-[var(--accent-text)]">
              <Smartphone className="w-5 h-5 shrink-0" />
              <span className="text-xs font-semibold uppercase tracking-wide">Kotlin · Compose</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-main)]">
              Private Android App
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Install privately with <strong>zero Play Store publishing</strong>: either tap <strong>Install App</strong> on your phone for instant standalone PWA mode, or build a personal debug <strong>.APK</strong> from this ZIP in Android Studio and copy it straight to your device.
            </p>
            <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]">
              <div className="bg-white p-1.5 rounded-md shrink-0">
                <QRCodeSVG value={originUrl} size={64} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[var(--text-main)]">Server URL</p>
                <p className="text-[11px] font-mono text-[var(--text-muted)] break-all">
                  {originUrl}
                </p>
              </div>
            </div>
          </div>
          <a
            href="/api/integrations/android.zip"
            className="h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Android Project ZIP</span>
          </a>
        </article>
      </section>

      {/* Pairing Tokens */}
      <section className="pt-8 border-t border-[var(--border-subtle)] space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-lg font-semibold text-[var(--text-main)]">
              Pairing Tokens & Permissions
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Tokens are hashed server-side with SHA-256 and scoped to the permissions you approve. Revoke any device immediately.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleCreateToken(e)}
          className="rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="token-label"
                className="text-xs font-medium text-[var(--text-muted)]"
              >
                Device Label
              </label>
              <input
                id="token-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Home PC Chrome, Pixel Phone"
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] placeholder-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="token-client"
                className="text-xs font-medium text-[var(--text-muted)]"
              >
                Companion Type
              </label>
              <select
                id="token-client"
                value={clientType}
                onChange={(e) => setClientType(e.target.value as BridgeTokenView['clientType'])}
                className="w-full px-3 py-2 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
              >
                {CLIENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--text-muted)] block">
              Allowed Permissions
            </span>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {availablePerms.map((perm) => (
                <label
                  key={perm}
                  className="flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedPerms.includes(perm)}
                    onChange={() => togglePerm(perm)}
                    className="accent-[var(--accent)] rounded"
                  />
                  <span>{PERMISSION_LABELS[perm] || perm}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={creatingToken || !label.trim() || selectedPerms.length === 0}
              className="h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-fg)] text-xs font-semibold whitespace-nowrap"
            >
              {creatingToken ? 'Generating...' : 'Generate Pairing Token'}
            </button>
          </div>
        </form>

        {newRawToken && (
          <div className="rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-text)]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Copy your pairing token now — it will not be shown again.</span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyRawToken()}
                className="h-8 px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedToken ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <p className="font-mono text-xs text-[var(--text-main)] break-all select-all">
              {newRawToken}
            </p>
          </div>
        )}

        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {tokens.length === 0 ? (
            <p className="py-6 text-sm text-[var(--text-dim)]">
              No pairing tokens created yet. Generate one above to connect a browser extension, Windows companion, or Android app.
            </p>
          ) : (
            tokens.map((tok) => (
              <div
                key={tok.id}
                className="py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-[var(--text-main)]">
                    {tok.label}
                    <span className="text-xs font-normal text-[var(--text-dim)] ml-2">
                      · {tok.clientType.replace('_', ' ')} ·{' '}
                      <span className="font-mono">{tok.tokenPrefix}…</span>
                    </span>
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {tok.permissions.map((p) => PERMISSION_LABELS[p] || p).join(' · ')}
                  </p>
                  <p className="text-[11px] text-[var(--text-dim)] tabular-nums">
                    {tok.revokedAt
                      ? `Revoked ${new Date(tok.revokedAt).toLocaleString()}`
                      : tok.lastSeenAt
                      ? `Last active ${new Date(tok.lastSeenAt).toLocaleString()}`
                      : `Created ${new Date(tok.createdAt).toLocaleString()}`}
                  </p>
                </div>

                {tok.revokedAt ? (
                  <span className="text-xs text-[var(--text-dim)] shrink-0">Revoked</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleRevokeToken(tok.id)}
                    className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] hover:border-red-500/50 text-xs text-[var(--text-muted)] hover:text-red-500 flex items-center gap-1.5 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Revoke</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Library Folders & Duplicate Check */}
      <section className="pt-8 border-t border-[var(--border-subtle)] grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
              Library Folders & Duplicate Check
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Organise authorised downloaded files into folders inside the confined music directory.
            </p>
          </div>

          <form onSubmit={(e) => void handleCreateFolder(e)} className="flex gap-2">
            <input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New folder name, e.g. My Amapiano Mix"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[var(--surface-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)] placeholder-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={creatingFolder || !newFolderName.trim()}
              className="h-9 px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Create</span>
            </button>
          </form>

          <button
            type="button"
            disabled={scanningDupes}
            onClick={() => void handleScanDuplicates()}
            className="h-9 px-3.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-main)] text-xs font-medium flex items-center gap-1.5"
          >
            <ScanSearch className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>{scanningDupes ? 'Scanning SHA-256 hashes...' : 'Find Duplicate Audio Files'}</span>
          </button>

          {duplicates && (
            <div className="rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 space-y-2 text-xs">
              {duplicates.length === 0 ? (
                <p className="text-[var(--text-muted)]">No duplicate audio files detected.</p>
              ) : (
                duplicates.map((g) => (
                  <div key={g.signature} className="space-y-1">
                    <p className="font-mono text-[var(--text-dim)]">
                      Match {g.signature.slice(0, 12)}… · {g.files.length} files
                    </p>
                    {g.files.map((f) => (
                      <p key={f.id} className="text-[var(--text-main)] font-mono truncate tabular-nums">
                        {f.relativePath} ({formatBytes(f.sizeBytes)})
                      </p>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--text-dim)] tabular-nums">
              {folders.length} folder(s)
            </p>
            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] max-h-48 overflow-y-auto">
              {folders.length === 0 ? (
                <p className="py-3 text-xs text-[var(--text-dim)]">No custom folders yet.</p>
              ) : (
                folders.map((folder) => (
                  <div
                    key={folder}
                    className="py-2 text-xs font-mono text-[var(--text-main)] truncate"
                  >
                    {folder}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Saved Browser Links */}
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Link2 className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
                Saved Browser Links
              </h2>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Links shared from Google Chrome or Microsoft Edge appear here for review.
            </p>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] max-h-72 overflow-y-auto">
            {savedLinks.length === 0 ? (
              <p className="py-4 text-xs text-[var(--text-dim)]">
                No browser links received yet.
              </p>
            ) : (
              savedLinks.map((link) => (
                <div key={link.id} className="py-3 space-y-0.5">
                  <a
                    href={safeExternalUrl(link.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-[var(--accent-text)] hover:underline truncate block"
                  >
                    {link.title || link.url}
                  </a>
                  <p className="text-[11px] text-[var(--text-dim)] tabular-nums">
                    {link.sourceBrowser} · {link.action.replace('_', ' ')} ·{' '}
                    {new Date(link.createdAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* File Operation History */}
      <section className="pt-8 border-t border-[var(--border-subtle)] space-y-3">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold text-[var(--text-main)]">
            File Operation History
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Audit trail of folder changes, duplicate scans, directory preferences, and confirmed AI actions.
          </p>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] max-h-72 overflow-y-auto">
          {logs.length === 0 ? (
            <p className="py-4 text-xs text-[var(--text-dim)]">No file operations recorded yet.</p>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className="py-3 flex flex-wrap items-baseline justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[var(--text-main)] font-medium">{entry.summary}</p>
                  <p className="text-[var(--text-dim)]">
                    {entry.actor} · {entry.action}
                    {entry.targetPath ? ` · ${entry.targetPath}` : ''}
                  </p>
                </div>
                <span className="text-[11px] text-[var(--text-dim)] tabular-nums shrink-0">
                  {entry.status} · {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};

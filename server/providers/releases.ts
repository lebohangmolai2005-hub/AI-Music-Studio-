import { releaseCache } from '../cache.ts';
import { env } from '../env.ts';
import type { AudioFormat, DownloadOption, ReleaseResult, ReleaseType, TrackResult } from '../types.ts';
import { getITunesReleaseDetail, searchITunesReleases } from './itunes.ts';

function normalizeReleaseType(raw?: string, trackCount?: number): ReleaseType {
  const lower = (raw || '').toLowerCase();
  if (lower === 'single' || (trackCount !== undefined && trackCount <= 2)) return 'single';
  if (lower === 'ep' || (trackCount !== undefined && trackCount >= 3 && trackCount <= 6)) return 'ep';
  if (lower === 'compilation') return 'compilation';
  return 'album';
}

// Deezer Albums / EPs / Singles
export async function searchDeezerReleases(
  query: string,
  filterType?: ReleaseType | 'all',
  limit = 20
): Promise<ReleaseResult[]> {
  const url = `https://api.deezer.com/search/album?q=${encodeURIComponent(query)}&limit=${Math.min(limit * 2, 50)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Deezer Albums HTTP ${res.status}`);
  const data = (await res.json()) as {
    data?: Array<{
      id: number;
      title: string;
      nb_tracks: number;
      record_type?: string;
      link: string;
      cover_big?: string;
      cover_medium?: string;
      artist?: { name: string };
    }>;
  };

  const mapped = (data.data || []).map((a): ReleaseResult => {
    const releaseType = normalizeReleaseType(a.record_type, a.nb_tracks);
    return {
      id: `deezer:${a.id}`,
      externalId: String(a.id),
      title: a.title,
      artist: a.artist?.name || 'Unknown Artist',
      releaseType,
      releaseYear: '—',
      trackCount: a.nb_tracks || 0,
      genre: 'Music Release',
      artworkUrl: a.cover_big || a.cover_medium || '',
      source: 'deezer',
      officialUrl: a.link || `https://www.deezer.com/album/${a.id}`,
      downloadable: false,
      licenseLabel: 'Preview Only · Official Release',
    };
  });

  if (filterType && filterType !== 'all') {
    return mapped.filter((r) => r.releaseType === filterType).slice(0, limit);
  }
  return mapped.slice(0, limit);
}

export async function getDeezerReleaseDetail(albumId: string): Promise<ReleaseResult> {
  const res = await fetch(`https://api.deezer.com/album/${encodeURIComponent(albumId)}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Deezer Album HTTP ${res.status}`);
  const a = (await res.json()) as {
    id: number;
    title: string;
    nb_tracks: number;
    record_type?: string;
    release_date?: string;
    link: string;
    cover_big?: string;
    genres?: { data?: Array<{ name: string }> };
    artist?: { name: string };
    tracks?: {
      data?: Array<{
        id: number;
        title: string;
        duration: number;
        link: string;
        preview: string;
        artist?: { name: string };
      }>;
    };
  };

  const genre = a.genres?.data?.[0]?.name || 'Music';
  const year = a.release_date ? a.release_date.slice(0, 4) : '—';
  const tracks: TrackResult[] = (a.tracks?.data || []).map((t) => ({
    id: `deezer:${t.id}`,
    externalId: String(t.id),
    title: t.title,
    artist: t.artist?.name || a.artist?.name || 'Unknown Artist',
    album: a.title,
    genre,
    releaseYear: year,
    durationSec: t.duration || 0,
    artworkUrl: a.cover_big || '',
    source: 'deezer',
    previewUrl: t.preview || null,
    officialUrl: t.link || a.link,
    downloadable: false,
    licenseLabel: 'Preview Only · Official Stream',
    availableFormats: [],
    downloadOptions: [],
  }));

  return {
    id: `deezer:${a.id}`,
    externalId: String(a.id),
    title: a.title,
    artist: a.artist?.name || 'Unknown Artist',
    releaseType: normalizeReleaseType(a.record_type, a.nb_tracks),
    releaseYear: year,
    trackCount: a.nb_tracks || tracks.length,
    genre,
    artworkUrl: a.cover_big || '',
    source: 'deezer',
    officialUrl: a.link || `https://www.deezer.com/album/${a.id}`,
    downloadable: false,
    licenseLabel: 'Preview Only · Official Release',
    tracks,
  };
}

// Internet Archive downloadable audio collections / albums / singles
export async function searchInternetArchiveReleases(
  query: string,
  limit = 10
): Promise<ReleaseResult[]> {
  const safeQuery = query.replace(/[()]/g, ' ').trim();
  if (!safeQuery) return [];
  const q = `mediatype:(audio) AND (${safeQuery})`;
  const url =
    `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}` +
    `&fl[]=identifier,title,creator,subject,year,licenseurl&rows=${Math.min(limit, 15)}&page=1&output=json`;

  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`Internet Archive HTTP ${res.status}`);
  const data = (await res.json()) as {
    response?: {
      docs?: Array<{
        identifier: string;
        title?: string;
        creator?: string | string[];
        subject?: string | string[];
        year?: string | number;
        licenseurl?: string;
      }>;
    };
  };

  return (data.response?.docs || []).map((doc): ReleaseResult => {
    const creator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
    const subject = Array.isArray(doc.subject) ? doc.subject[0] : doc.subject;
    return {
      id: `internet_archive:${doc.identifier}`,
      externalId: doc.identifier,
      title: doc.title || doc.identifier,
      artist: creator || 'Archive Contributor',
      releaseType: 'album',
      releaseYear: doc.year ? String(doc.year).slice(0, 4) : '—',
      trackCount: 0,
      genre: subject || 'Open Audio',
      artworkUrl: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
      source: 'internet_archive',
      officialUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
      downloadable: true,
      licenseLabel: doc.licenseurl
        ? 'Creative Commons · Full Release Download'
        : 'Public Domain / Open Archive · Downloadable',
    };
  });
}

const ARCHIVE_FMT: Record<string, AudioFormat> = {
  'VBR MP3': 'mp3',
  MP3: 'mp3',
  '128Kbps MP3': 'mp3',
  Flac: 'flac',
  FLAC: 'flac',
  WAVE: 'wav',
  WAV: 'wav',
  'MPEG-4 Audio': 'm4a',
  'Ogg Vorbis': 'ogg',
};

export async function getInternetArchiveReleaseDetail(identifier: string): Promise<ReleaseResult> {
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`, {
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`Internet Archive item HTTP ${res.status}`);
  const data = (await res.json()) as {
    metadata?: {
      title?: string;
      creator?: string | string[];
      subject?: string | string[];
      year?: string | number;
      licenseurl?: string;
    };
    files?: Array<{ name: string; title?: string; format?: string; length?: string }>;
  };

  const meta = data.metadata || {};
  const title = meta.title || identifier;
  const artist = (Array.isArray(meta.creator) ? meta.creator[0] : meta.creator) || 'Archive Contributor';
  const genre = (Array.isArray(meta.subject) ? meta.subject[0] : meta.subject) || 'Open Audio';
  const year = meta.year ? String(meta.year).slice(0, 4) : '—';

  // Group files by base track name so each track gets its available formats
  const byStem = new Map<string, { displayName: string; durationSec: number; opts: Map<AudioFormat, DownloadOption> }>();
  for (const f of data.files || []) {
    if (!f.name || f.name.includes('..')) continue;
    const extMatch = f.name.match(/\.(mp3|flac|wav|m4a|ogg)$/i);
    if (!extMatch) continue;
    const format = (f.format ? ARCHIVE_FMT[f.format] : undefined) || (extMatch[1].toLowerCase() as AudioFormat);
    const stem = f.name.replace(/\.(mp3|flac|wav|m4a|ogg)$/i, '');
    let entry = byStem.get(stem);
    if (!entry) {
      const cleanName = (f.title || stem.split('/').pop() || stem).replace(/[_]+/g, ' ').trim();
      entry = { displayName: cleanName, durationSec: 0, opts: new Map() };
      byStem.set(stem, entry);
    }
    if (!entry.durationSec && f.length) {
      const parsed = Number(f.length);
      if (!Number.isNaN(parsed) && parsed > 0) entry.durationSec = Math.round(parsed);
    }
    if (!entry.opts.has(format)) {
      entry.opts.set(format, {
        format,
        url: `https://archive.org/download/${encodeURIComponent(identifier)}/${f.name
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`,
        qualityLabel: f.format || format.toUpperCase(),
      });
    }
  }

  const tracks: TrackResult[] = Array.from(byStem.entries())
    .slice(0, 40)
    .map(([stem, info], idx) => {
      const downloadOptions = Array.from(info.opts.values());
      const mp3 = downloadOptions.find((o) => o.format === 'mp3') || downloadOptions[0];
      return {
        id: `internet_archive:${identifier}:${idx}`,
        externalId: `${identifier}:${stem}`,
        title: info.displayName,
        artist,
        album: title,
        genre,
        releaseYear: year,
        durationSec: info.durationSec,
        artworkUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
        source: 'internet_archive',
        previewUrl: mp3?.url || null,
        officialUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
        downloadable: true,
        licenseLabel: meta.licenseurl ? 'Creative Commons · Downloadable' : 'Open Archive · Downloadable',
        licenseUrl: meta.licenseurl,
        availableFormats: downloadOptions.map((o) => o.format),
        downloadOptions,
      };
    });

  return {
    id: `internet_archive:${identifier}`,
    externalId: identifier,
    title,
    artist,
    releaseType: normalizeReleaseType(undefined, tracks.length),
    releaseYear: year,
    trackCount: tracks.length,
    genre,
    artworkUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
    source: 'internet_archive',
    officialUrl: `https://archive.org/details/${encodeURIComponent(identifier)}`,
    downloadable: tracks.length > 0,
    licenseLabel: meta.licenseurl ? 'Creative Commons · Full Release Download' : 'Public Domain / Open Archive · Downloadable',
    tracks,
  };
}

// Jamendo Creative Commons Albums (when JAMENDO_CLIENT_ID is configured)
export async function searchJamendoReleases(query: string, limit = 12): Promise<ReleaseResult[]> {
  if (!env.jamendoClientId) return [];
  const params = new URLSearchParams({
    client_id: env.jamendoClientId,
    format: 'json',
    limit: String(Math.min(limit, 30)),
    namesearch: query,
    imagesize: '500',
  });
  const res = await fetch(`https://api.jamendo.com/v3.0/albums/?${params.toString()}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{
      id: string;
      name: string;
      releasedate?: string;
      artist_name: string;
      image: string;
      shareurl: string;
    }>;
  };
  return (data.results || []).map((a) => ({
    id: `jamendo:${a.id}`,
    externalId: a.id,
    title: a.name,
    artist: a.artist_name,
    releaseType: 'album',
    releaseYear: a.releasedate ? a.releasedate.slice(0, 4) : '—',
    trackCount: 0,
    genre: 'Independent',
    artworkUrl: a.image || '',
    source: 'jamendo',
    officialUrl: a.shareurl || `https://www.jamendo.com/album/${a.id}`,
    downloadable: true,
    licenseLabel: 'Creative Commons · Check tracks for download rights',
  }));
}

export async function getJamendoReleaseDetail(albumId: string): Promise<ReleaseResult> {
  if (!env.jamendoClientId) throw new Error('JAMENDO_CLIENT_ID is not configured.');
  const params = new URLSearchParams({
    client_id: env.jamendoClientId,
    format: 'json',
    id: albumId,
    include: 'musicinfo',
    imagesize: '500',
  });
  const res = await fetch(`https://api.jamendo.com/v3.0/albums/tracks/?${params.toString()}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Jamendo Album HTTP ${res.status}`);
  const data = (await res.json()) as {
    results?: Array<{
      id: string;
      name: string;
      releasedate?: string;
      artist_name: string;
      image: string;
      shareurl: string;
      tracks: Array<{
        id: string;
        name: string;
        duration: number;
        audio: string;
        audiodownload: string;
        audiodownload_allowed: boolean;
        license_ccurl: string;
      }>;
    }>;
  };
  const album = data.results?.[0];
  if (!album) throw new Error('Jamendo album not found.');

  const tracks: TrackResult[] = (album.tracks || []).map((t) => {
    const opts: DownloadOption[] = t.audiodownload_allowed
      ? [
          {
            format: 'mp3',
            url: `https://api.jamendo.com/v3.0/tracks/file?client_id=${encodeURIComponent(env.jamendoClientId)}&id=${encodeURIComponent(t.id)}&audioformat=mp32&action=download`,
            qualityLabel: 'MP3 VBR',
          },
          {
            format: 'flac',
            url: `https://api.jamendo.com/v3.0/tracks/file?client_id=${encodeURIComponent(env.jamendoClientId)}&id=${encodeURIComponent(t.id)}&audioformat=flac&action=download`,
            qualityLabel: 'FLAC Lossless',
          },
        ]
      : [];
    return {
      id: `jamendo:${t.id}`,
      externalId: t.id,
      title: t.name,
      artist: album.artist_name,
      album: album.name,
      genre: 'Independent',
      releaseYear: album.releasedate ? album.releasedate.slice(0, 4) : '—',
      durationSec: t.duration || 0,
      artworkUrl: album.image || '',
      source: 'jamendo',
      previewUrl: t.audio || null,
      officialUrl: `https://www.jamendo.com/track/${encodeURIComponent(t.id)}`,
      downloadable: Boolean(t.audiodownload_allowed),
      licenseLabel: t.audiodownload_allowed ? 'Creative Commons · Downloadable' : 'Stream Only',
      licenseUrl: t.license_ccurl,
      availableFormats: opts.map((o) => o.format),
      downloadOptions: opts,
    };
  });

  return {
    id: `jamendo:${album.id}`,
    externalId: album.id,
    title: album.name,
    artist: album.artist_name,
    releaseType: normalizeReleaseType(undefined, tracks.length),
    releaseYear: album.releasedate ? album.releasedate.slice(0, 4) : '—',
    trackCount: tracks.length,
    genre: 'Independent',
    artworkUrl: album.image || '',
    source: 'jamendo',
    officialUrl: album.shareurl || `https://www.jamendo.com/album/${album.id}`,
    downloadable: tracks.some((t) => t.downloadable),
    licenseLabel: 'Creative Commons · Jamendo Release',
    tracks,
  };
}

export async function searchAllReleases(
  query: string,
  filterType: ReleaseType | 'all' = 'all',
  onlyDownloadable = false,
  limit = 24
): Promise<{ releases: ReleaseResult[]; providerErrors: { provider: string; message: string }[] }> {
  const cacheKey = `rel|${query.toLowerCase()}|${filterType}|${onlyDownloadable}|${limit}`;
  const cached = releaseCache.get(cacheKey) as
    | { releases: ReleaseResult[]; providerErrors: { provider: string; message: string }[] }
    | undefined;
  if (cached) return cached;

  const tasks: Array<{ name: string; p: Promise<ReleaseResult[]> }> = [
    { name: 'internet_archive', p: searchInternetArchiveReleases(query, 10) },
    { name: 'jamendo', p: searchJamendoReleases(query, 10) },
    { name: 'deezer', p: searchDeezerReleases(query, filterType, 18) },
    { name: 'itunes', p: searchITunesReleases(query, filterType, 16) },
  ];

  const settled = await Promise.allSettled(tasks.map((t) => t.p));
  const releases: ReleaseResult[] = [];
  const providerErrors: { provider: string; message: string }[] = [];

  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') releases.push(...r.value);
    else providerErrors.push({ provider: tasks[i].name, message: String(r.reason) });
  });

  let filtered = releases;
  if (onlyDownloadable) filtered = filtered.filter((r) => r.downloadable);
  if (filterType !== 'all') filtered = filtered.filter((r) => r.releaseType === filterType);
  filtered.sort((a, b) => Number(b.downloadable) - Number(a.downloadable));

  const payload = { releases: filtered.slice(0, limit), providerErrors };
  releaseCache.set(cacheKey, payload, 2 * 60 * 1000);
  return payload;
}

export async function fetchReleaseDetail(source: string, externalId: string): Promise<ReleaseResult> {
  const cacheKey = `detail|${source}|${externalId}`;
  const cached = releaseCache.get(cacheKey) as ReleaseResult | undefined;
  if (cached) return cached;

  let detail: ReleaseResult;
  if (source === 'deezer') detail = await getDeezerReleaseDetail(externalId);
  else if (source === 'itunes') detail = await getITunesReleaseDetail(externalId);
  else if (source === 'internet_archive') detail = await getInternetArchiveReleaseDetail(externalId);
  else if (source === 'jamendo') detail = await getJamendoReleaseDetail(externalId);
  else throw new Error(`Release lookup not supported for source "${source}".`);

  releaseCache.set(cacheKey, detail, 10 * 60 * 1000);
  return detail;
}

import type { AudioFormat, DownloadOption, TrackResult } from '../types.ts';

interface WikiPage {
  pageid: number;
  title: string;
  imageinfo?: Array<{
    url?: string;
    descriptionurl?: string;
    mime?: string;
    size?: number;
    duration?: number;
    extmetadata?: {
      Artist?: { value?: string };
      LicenseShortName?: { value?: string };
      LicenseUrl?: { value?: string };
      DateTimeOriginal?: { value?: string };
    };
  }>;
}

function stripHtml(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function mimeToFormat(mime?: string, url?: string): AudioFormat | null {
  const m = (mime || '').toLowerCase();
  const u = (url || '').toLowerCase();
  if (m.includes('mpeg') || u.endsWith('.mp3')) return 'mp3';
  if (m.includes('flac') || u.endsWith('.flac')) return 'flac';
  if (m.includes('wav') || u.endsWith('.wav')) return 'wav';
  if (m.includes('ogg') || u.endsWith('.ogg') || u.endsWith('.oga')) return 'ogg';
  if (m.includes('mp4') || u.endsWith('.m4a')) return 'm4a';
  return null;
}

export async function searchWikimediaAudio(query: string, limit = 10): Promise<TrackResult[]> {
  const safeQuery = query.trim();
  if (!safeQuery) return [];

  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: String(Math.min(limit * 2, 24)),
    gsrsearch: `${safeQuery} filetype:audio -speech -interview -pronunciation -spoken -reading -wikipedia -ll-q`,
    prop: 'imageinfo',
    iiprop: 'url|mime|size|duration|extmetadata',
  });

  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
    headers: { 'User-Agent': 'AIMusicHub/1.0 (open-audio discovery)' },
    signal: AbortSignal.timeout(5500),
  });
  if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);

  const data = (await res.json()) as {
    query?: { pages?: Record<string, WikiPage> };
  };
  const pages = Object.values(data.query?.pages || {});

  const tracks: TrackResult[] = [];
  for (const page of pages) {
    if (tracks.length >= limit) break;
    const info = page.imageinfo?.[0];
    if (!info?.url) continue;
    const fmt = mimeToFormat(info.mime, info.url);
    if (!fmt) continue;

    // Only accept clean Wikimedia download host
    if (!info.url.startsWith('https://upload.wikimedia.org/')) continue;

    // Skip tiny voice/pronunciation clips
    if (info.size && info.size < 25000) continue;
    if (info.duration && info.duration < 8) continue;

    const cleanTitle = page.title
      .replace(/^File:/i, '')
      .replace(/\.(mp3|ogg|oga|wav|flac|m4a)$/i, '')
      .replace(/[_]+/g, ' ')
      .trim();

    if (/^(en-us-|en-uk-|de-|fr-|es-|ru-|nl-|pl-)/i.test(cleanTitle)) continue;

    const artist = stripHtml(info.extmetadata?.Artist?.value).slice(0, 60) || 'Wikimedia Contributor';
    const licenseShort = stripHtml(info.extmetadata?.LicenseShortName?.value) || 'Open License';
    const licenseUrl = info.extmetadata?.LicenseUrl?.value;
    const yearMatch = stripHtml(info.extmetadata?.DateTimeOriginal?.value).match(/\b(19|20)\d{2}\b/);

    const option: DownloadOption = {
      format: fmt,
      url: info.url,
      qualityLabel: `${fmt.toUpperCase()} (${licenseShort})`,
    };

    tracks.push({
      id: `wikimedia:${page.pageid}`,
      externalId: String(page.pageid),
      title: cleanTitle || `Audio ${page.pageid}`,
      artist,
      album: 'Wikimedia Open Audio',
      genre: 'Open Music',
      releaseYear: yearMatch ? yearMatch[0] : '—',
      durationSec: info.duration ? Math.round(info.duration) : 0,
      artworkUrl: '',
      source: 'wikimedia',
      previewUrl: info.url,
      officialUrl: info.descriptionurl || info.url,
      downloadable: true,
      licenseLabel: `${licenseShort} · Free`,
      licenseUrl,
      availableFormats: [fmt],
      downloadOptions: [option],
    });
  }

  return tracks;
}

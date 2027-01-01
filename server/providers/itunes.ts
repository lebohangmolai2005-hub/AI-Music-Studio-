import type { ReleaseResult, ReleaseType, TrackResult } from '../types.ts';

interface ITunesItem {
  wrapperType: string;
  collectionType?: string;
  trackId?: number;
  collectionId?: number;
  artistName?: string;
  trackName?: string;
  collectionName?: string;
  primaryGenreName?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  trackCount?: number;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  collectionViewUrl?: string;
}

function upscaleArt(url?: string): string {
  if (!url) return '';
  return url.replace('100x100bb', '600x600bb');
}

function classifyITunesRelease(item: ITunesItem): ReleaseType {
  const title = (item.collectionName || '').toLowerCase();
  const count = item.trackCount || 0;
  if (title.includes(' - single') || count <= 2) return 'single';
  if (title.includes(' - ep') || (count >= 3 && count <= 6)) return 'ep';
  return 'album';
}

export async function searchITunesTracks(query: string, limit = 20): Promise<TrackResult[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${Math.min(limit, 50)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
  if (!res.ok) throw new Error(`iTunes HTTP ${res.status}`);
  const data = (await res.json()) as { results?: ITunesItem[] };

  return (data.results || [])
    .filter((item) => item.trackId && item.trackName)
    .map((item): TrackResult => ({
      id: `itunes:${item.trackId}`,
      externalId: String(item.trackId),
      title: item.trackName || 'Untitled',
      artist: item.artistName || 'Unknown Artist',
      album: item.collectionName || 'Single',
      genre: item.primaryGenreName || 'Music',
      releaseYear: item.releaseDate ? item.releaseDate.slice(0, 4) : '—',
      durationSec: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 0,
      artworkUrl: upscaleArt(item.artworkUrl100),
      source: 'itunes',
      previewUrl: item.previewUrl || null,
      officialUrl: item.trackViewUrl || item.collectionViewUrl || 'https://music.apple.com',
      downloadable: false,
      licenseLabel: 'Preview Only · Official Apple Music',
      availableFormats: [],
      downloadOptions: [],
    }));
}

export async function searchITunesReleases(
  query: string,
  filterType?: ReleaseType | 'all',
  limit = 18
): Promise<ReleaseResult[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=album&limit=${Math.min(limit * 2, 40)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
  if (!res.ok) throw new Error(`iTunes Albums HTTP ${res.status}`);
  const data = (await res.json()) as { results?: ITunesItem[] };

  const mapped = (data.results || [])
    .filter((item) => item.collectionId && item.collectionName)
    .map((item): ReleaseResult => {
      const releaseType = classifyITunesRelease(item);
      return {
        id: `itunes:${item.collectionId}`,
        externalId: String(item.collectionId),
        title: (item.collectionName || 'Untitled').replace(/ - (Single|EP)$/i, ''),
        artist: item.artistName || 'Unknown Artist',
        releaseType,
        releaseYear: item.releaseDate ? item.releaseDate.slice(0, 4) : '—',
        trackCount: item.trackCount || 0,
        genre: item.primaryGenreName || 'Music',
        artworkUrl: upscaleArt(item.artworkUrl100),
        source: 'itunes',
        officialUrl: item.collectionViewUrl || 'https://music.apple.com',
        downloadable: false,
        licenseLabel: 'Preview Only · Official Apple Music',
      };
    });

  if (filterType && filterType !== 'all') {
    return mapped.filter((r) => r.releaseType === filterType).slice(0, limit);
  }
  return mapped.slice(0, limit);
}

export async function getITunesReleaseDetail(collectionId: string): Promise<ReleaseResult> {
  const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(collectionId)}&entity=song`;
  const res = await fetch(url, { signal: AbortSignal.timeout(6500) });
  if (!res.ok) throw new Error(`iTunes Lookup HTTP ${res.status}`);
  const data = (await res.json()) as { results?: ITunesItem[] };
  const items = data.results || [];
  const album = items.find((x) => x.wrapperType === 'collection');
  if (!album) throw new Error('Apple Music / iTunes release not found.');

  const songs = items.filter((x) => x.wrapperType === 'track' && x.trackId);
  const art = upscaleArt(album.artworkUrl100);
  const year = album.releaseDate ? album.releaseDate.slice(0, 4) : '—';
  const cleanAlbumTitle = (album.collectionName || 'Untitled').replace(/ - (Single|EP)$/i, '');

  const tracks: TrackResult[] = songs.map((s) => ({
    id: `itunes:${s.trackId}`,
    externalId: String(s.trackId),
    title: s.trackName || 'Untitled',
    artist: s.artistName || album.artistName || 'Unknown Artist',
    album: cleanAlbumTitle,
    genre: s.primaryGenreName || album.primaryGenreName || 'Music',
    releaseYear: s.releaseDate ? s.releaseDate.slice(0, 4) : year,
    durationSec: s.trackTimeMillis ? Math.round(s.trackTimeMillis / 1000) : 0,
    artworkUrl: art,
    source: 'itunes',
    previewUrl: s.previewUrl || null,
    officialUrl: s.trackViewUrl || album.collectionViewUrl || 'https://music.apple.com',
    downloadable: false,
    licenseLabel: 'Preview Only · Official Apple Music',
    availableFormats: [],
    downloadOptions: [],
  }));

  return {
    id: `itunes:${album.collectionId}`,
    externalId: String(album.collectionId),
    title: cleanAlbumTitle,
    artist: album.artistName || 'Unknown Artist',
    releaseType: classifyITunesRelease(album),
    releaseYear: year,
    trackCount: album.trackCount || tracks.length,
    genre: album.primaryGenreName || 'Music',
    artworkUrl: art,
    source: 'itunes',
    officialUrl: album.collectionViewUrl || 'https://music.apple.com',
    downloadable: false,
    licenseLabel: 'Preview Only · Official Apple Music',
    tracks,
  };
}

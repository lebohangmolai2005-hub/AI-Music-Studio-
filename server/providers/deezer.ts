import type { TrackResult } from '../types.ts';

interface DeezerTrack {
  id: number;
  title: string;
  duration: number;
  link: string;
  preview: string;
  artist: { id: number; name: string };
  album: {
    id: number;
    title: string;
    cover_medium?: string;
    cover_big?: string;
    release_date?: string;
  };
}

function mapDeezerTrack(item: DeezerTrack, genre = 'Music'): TrackResult {
  return {
    id: `deezer:${item.id}`,
    externalId: String(item.id),
    title: item.title,
    artist: item.artist?.name || 'Unknown Artist',
    album: item.album?.title || 'Single',
    genre,
    releaseYear: item.album?.release_date ? item.album.release_date.slice(0, 4) : '—',
    durationSec: item.duration || 0,
    artworkUrl: item.album?.cover_big || item.album?.cover_medium || '',
    source: 'deezer',
    previewUrl: item.preview || null,
    officialUrl: item.link || `https://www.deezer.com/track/${item.id}`,
    downloadable: false,
    licenseLabel: 'Preview Only · Official Stream',
    availableFormats: [],
    downloadOptions: [],
  };
}

export async function searchDeezer(query: string, limit = 20): Promise<TrackResult[]> {
  const url = `https://api.deezer.com/search/track?q=${encodeURIComponent(query)}&limit=${Math.min(limit, 50)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Deezer HTTP ${res.status}`);
  const data = (await res.json()) as { data?: DeezerTrack[]; error?: { message: string } };
  if (data.error) throw new Error(data.error.message);
  return (data.data || []).map((t) => mapDeezerTrack(t));
}

export async function getDeezerTrending(limit = 20): Promise<TrackResult[]> {
  const res = await fetch(`https://api.deezer.com/chart/0/tracks?limit=${Math.min(limit, 50)}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Deezer Chart HTTP ${res.status}`);
  const data = (await res.json()) as { data?: DeezerTrack[] };
  return (data.data || []).map((t) => mapDeezerTrack(t, 'Trending'));
}

export async function getDeezerSimilarByArtist(artistName: string, limit = 20): Promise<TrackResult[]> {
  const artistRes = await fetch(
    `https://api.deezer.com/search/artist?q=${encodeURIComponent(artistName)}&limit=1`,
    { signal: AbortSignal.timeout(10000) }
  );
  if (!artistRes.ok) return searchDeezer(artistName, limit);
  const artistData = (await artistRes.json()) as { data?: { id: number }[] };
  const artistId = artistData.data?.[0]?.id;
  if (!artistId) return searchDeezer(artistName, limit);

  const [topRes, radioRes] = await Promise.all([
    fetch(`https://api.deezer.com/artist/${artistId}/top?limit=${Math.ceil(limit / 2)}`, {
      signal: AbortSignal.timeout(10000),
    }),
    fetch(`https://api.deezer.com/artist/${artistId}/radio?limit=${Math.ceil(limit / 2)}`, {
      signal: AbortSignal.timeout(10000),
    }),
  ]);

  const topJson = topRes.ok ? ((await topRes.json()) as { data?: DeezerTrack[] }) : { data: [] };
  const radioJson = radioRes.ok ? ((await radioRes.json()) as { data?: DeezerTrack[] }) : { data: [] };
  const combined = [...(topJson.data || []), ...(radioJson.data || [])];
  const seen = new Set<number>();
  return combined
    .filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    })
    .slice(0, limit)
    .map((t) => mapDeezerTrack(t));
}

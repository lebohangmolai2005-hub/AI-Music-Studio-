import { env } from '../env.ts';
import type { TrackResult } from '../types.ts';

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getSpotifyToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.token;
  const creds = Buffer.from(`${env.spotifyClientId}:${env.spotifyClientSecret}`).toString('base64');
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${creds}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Spotify Auth HTTP ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { token: data.access_token, expiresAt: Date.now() + (data.expires_in - 60) * 1000 };
  return cachedToken.token;
}

export async function searchSpotify(query: string, limit = 15): Promise<TrackResult[]> {
  if (!env.spotifyClientId || !env.spotifyClientSecret) return [];
  const token = await getSpotifyToken();
  const res = await fetch(
    `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=${Math.min(limit, 50)}`,
    { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) }
  );
  if (!res.ok) throw new Error(`Spotify Search HTTP ${res.status}`);

  const data = (await res.json()) as {
    tracks?: {
      items: Array<{
        id: string;
        name: string;
        duration_ms: number;
        preview_url: string | null;
        external_urls: { spotify: string };
        artists: Array<{ name: string }>;
        album: { name: string; release_date?: string; images: Array<{ url: string }> };
      }>;
    };
  };

  return (data.tracks?.items || []).map((t) => ({
    id: `spotify:${t.id}`,
    externalId: t.id,
    title: t.name,
    artist: t.artists.map((a) => a.name).join(', '),
    album: t.album?.name || 'Single',
    genre: 'Spotify Catalog',
    releaseYear: t.album?.release_date ? t.album.release_date.slice(0, 4) : '—',
    durationSec: Math.round((t.duration_ms || 0) / 1000),
    artworkUrl: t.album?.images?.[0]?.url || '',
    source: 'spotify',
    previewUrl: t.preview_url || null,
    officialUrl: t.external_urls?.spotify || `https://open.spotify.com/track/${encodeURIComponent(t.id)}`,
    downloadable: false,
    licenseLabel: 'Spotify Official Stream',
    availableFormats: [],
    downloadOptions: [],
  }));
}

import { env } from '../env.ts';
import type { AudioFormat, DownloadOption, TrackResult } from '../types.ts';

interface JamendoTrack {
  id: string;
  name: string;
  duration: number;
  artist_name: string;
  album_name: string;
  album_image: string;
  releasedate: string;
  shareurl: string;
  audio: string;
  audiodownload: string;
  audiodownload_allowed: boolean;
  license_ccurl: string;
  musicinfo?: { tags?: { genres?: string[] } };
}

export async function searchJamendo(query: string, limit = 20): Promise<TrackResult[]> {
  if (!env.jamendoClientId) return [];

  const params = new URLSearchParams({
    client_id: env.jamendoClientId,
    format: 'json',
    limit: String(Math.min(limit, 50)),
    search: query,
    include: 'musicinfo',
    imagesize: '500',
    audioformat: 'mp32',
    audiodlformat: 'mp32',
  });

  const res = await fetch(`https://api.jamendo.com/v3.0/tracks/?${params.toString()}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Jamendo HTTP ${res.status}`);
  const data = (await res.json()) as {
    headers: { status: string; error_message?: string };
    results?: JamendoTrack[];
  };
  if (data.headers.status !== 'success') {
    throw new Error(data.headers.error_message || 'Jamendo API error');
  }

  return (data.results || []).map((t) => {
    const downloadOptions: DownloadOption[] = [];
    const availableFormats: AudioFormat[] = [];

    if (t.audiodownload_allowed && t.audiodownload) {
      downloadOptions.push(
        {
          format: 'mp3',
          url: `https://api.jamendo.com/v3.0/tracks/file?client_id=${encodeURIComponent(env.jamendoClientId)}&id=${encodeURIComponent(t.id)}&audioformat=mp32&action=download`,
          qualityLabel: 'MP3 VBR (High Quality)',
        },
        {
          format: 'flac',
          url: `https://api.jamendo.com/v3.0/tracks/file?client_id=${encodeURIComponent(env.jamendoClientId)}&id=${encodeURIComponent(t.id)}&audioformat=flac&action=download`,
          qualityLabel: 'FLAC Lossless',
        },
        {
          format: 'ogg',
          url: `https://api.jamendo.com/v3.0/tracks/file?client_id=${encodeURIComponent(env.jamendoClientId)}&id=${encodeURIComponent(t.id)}&audioformat=ogg&action=download`,
          qualityLabel: 'Ogg Vorbis',
        }
      );
      availableFormats.push('mp3', 'flac', 'ogg');
    }

    const genre = t.musicinfo?.tags?.genres?.[0] || 'Independent';

    return {
      id: `jamendo:${t.id}`,
      externalId: t.id,
      title: t.name,
      artist: t.artist_name,
      album: t.album_name || 'Single',
      genre,
      releaseYear: t.releasedate ? t.releasedate.slice(0, 4) : '—',
      durationSec: t.duration || 0,
      artworkUrl: t.album_image || '',
      source: 'jamendo',
      previewUrl: t.audio || null,
      officialUrl: t.shareurl || `https://www.jamendo.com/track/${encodeURIComponent(t.id)}`,
      downloadable: Boolean(t.audiodownload_allowed && t.audiodownload),
      licenseLabel: t.audiodownload_allowed
        ? 'Creative Commons · Downloadable'
        : 'Jamendo Stream Only',
      licenseUrl: t.license_ccurl,
      availableFormats,
      downloadOptions,
    };
  });
}

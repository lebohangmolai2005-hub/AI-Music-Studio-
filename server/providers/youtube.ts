import { env } from '../env.ts';
import type { TrackResult } from '../types.ts';

export async function searchYouTube(query: string, limit = 10): Promise<TrackResult[]> {
  if (!env.youtubeApiKey) return [];
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoCategoryId: '10',
    maxResults: String(Math.min(limit, 25)),
    q: query,
    key: env.youtubeApiKey,
  });

  const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`YouTube HTTP ${res.status}`);
  const data = (await res.json()) as {
    items?: Array<{
      id: { videoId: string };
      snippet: {
        title: string;
        channelTitle: string;
        publishedAt: string;
        thumbnails: { high?: { url: string }; medium?: { url: string } };
      };
    }>;
  };

  return (data.items || []).map((item) => ({
    id: `youtube:${item.id.videoId}`,
    externalId: item.id.videoId,
    title: item.snippet.title,
    artist: item.snippet.channelTitle.replace(/\s*-\s*Topic$/i, ''),
    album: 'YouTube Music Video',
    genre: 'Music Video',
    releaseYear: item.snippet.publishedAt ? item.snippet.publishedAt.slice(0, 4) : '—',
    durationSec: 0,
    artworkUrl: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || '',
    source: 'youtube',
    previewUrl: null,
    officialUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(item.id.videoId)}`,
    downloadable: false,
    licenseLabel: 'Official YouTube Video',
    availableFormats: [],
    downloadOptions: [],
  }));
}

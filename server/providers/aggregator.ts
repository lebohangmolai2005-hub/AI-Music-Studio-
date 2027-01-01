import { searchCache } from '../cache.ts';
import type { SearchResponse, SourcePlatform, TrackResult } from '../types.ts';
import { getDeezerSimilarByArtist, getDeezerTrending, searchDeezer } from './deezer.ts';
import { searchInternetArchive } from './internetArchive.ts';
import { searchITunesTracks } from './itunes.ts';
import { searchJamendo } from './jamendo.ts';
import { searchSpotify } from './spotify.ts';
import { searchWikimediaAudio } from './wikimedia.ts';
import { searchYouTube } from './youtube.ts';

export interface SearchOptions {
  query: string;
  limit?: number;
  sources?: SourcePlatform[];
  onlyDownloadable?: boolean;
}

export async function searchAllSources(opts: SearchOptions): Promise<SearchResponse> {
  const limit = Math.min(Math.max(opts.limit || 36, 1), 100);
  const sources = opts.sources?.length
    ? opts.sources
    : (['jamendo', 'internet_archive', 'wikimedia', 'deezer', 'itunes', 'spotify', 'youtube'] as SourcePlatform[]);

  const cacheKey = `${opts.query.toLowerCase()}|${limit}|${sources.slice().sort().join(',')}|${Boolean(opts.onlyDownloadable)}`;
  const cached = searchCache.get(cacheKey) as SearchResponse | undefined;
  if (cached) return cached;

  const perSource = Math.max(10, Math.ceil(limit / 2));
  const tasks: Array<{ name: SourcePlatform; promise: Promise<TrackResult[]> }> = [];

  if (sources.includes('jamendo')) {
    tasks.push({ name: 'jamendo', promise: searchJamendo(opts.query, perSource) });
  }
  if (sources.includes('internet_archive')) {
    tasks.push({ name: 'internet_archive', promise: searchInternetArchive(opts.query, Math.min(perSource, 10)) });
  }
  if (sources.includes('wikimedia')) {
    tasks.push({ name: 'wikimedia', promise: searchWikimediaAudio(opts.query, Math.min(perSource, 10)) });
  }
  if (!opts.onlyDownloadable) {
    if (sources.includes('deezer')) {
      tasks.push({ name: 'deezer', promise: searchDeezer(opts.query, perSource) });
    }
    if (sources.includes('itunes')) {
      tasks.push({ name: 'itunes', promise: searchITunesTracks(opts.query, perSource) });
    }
    if (sources.includes('spotify')) {
      tasks.push({ name: 'spotify', promise: searchSpotify(opts.query, perSource) });
    }
    if (sources.includes('youtube')) {
      tasks.push({ name: 'youtube', promise: searchYouTube(opts.query, Math.min(perSource, 10)) });
    }
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.promise));
  const providerErrors: { provider: string; message: string }[] = [];
  const allTracks: TrackResult[] = [];

  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      allTracks.push(...result.value);
    } else {
      providerErrors.push({
        provider: tasks[i].name,
        message: result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
    }
  });

  // Auto-broaden downloadable query if user asked for downloadable tracks and initial query was too specific
  if (opts.onlyDownloadable && allTracks.length < 4 && opts.query.split(/\s+/).length > 1) {
    const firstWord = opts.query.split(/\s+/).find((w) => w.length >= 3);
    if (firstWord) {
      const [iaRetry, wikiRetry] = await Promise.allSettled([
        searchInternetArchive(firstWord, 8),
        searchWikimediaAudio(firstWord, 6),
      ]);
      if (iaRetry.status === 'fulfilled') allTracks.push(...iaRetry.value);
      if (wikiRetry.status === 'fulfilled') allTracks.push(...wikiRetry.value);
    }
  }

  const filtered = opts.onlyDownloadable ? allTracks.filter((t) => t.downloadable) : allTracks;
  filtered.sort((a, b) => Number(b.downloadable) - Number(a.downloadable));

  const seenIds = new Set<string>();
  const deduped: TrackResult[] = [];
  for (const t of filtered) {
    if (seenIds.has(t.id)) continue;
    seenIds.add(t.id);
    deduped.push(t);
    if (deduped.length >= limit) break;
  }

  const response: SearchResponse = { tracks: deduped, providerErrors };
  searchCache.set(cacheKey, response, 90 * 1000);
  return response;
}

export async function findSimilarMusic(artistOrTrack: string, limit = 25): Promise<SearchResponse> {
  const cacheKey = `similar|${artistOrTrack.toLowerCase()}|${limit}`;
  const cached = searchCache.get(cacheKey) as SearchResponse | undefined;
  if (cached) return cached;

  const [deezerRes, itunesRes, jamendoRes, archiveRes, wikiRes] = await Promise.allSettled([
    getDeezerSimilarByArtist(artistOrTrack, limit),
    searchITunesTracks(artistOrTrack, Math.ceil(limit / 2)),
    searchJamendo(artistOrTrack, Math.ceil(limit / 2)),
    searchInternetArchive(artistOrTrack, 8),
    searchWikimediaAudio(artistOrTrack, 6),
  ]);

  const tracks: TrackResult[] = [];
  const providerErrors: { provider: string; message: string }[] = [];

  if (jamendoRes.status === 'fulfilled') tracks.push(...jamendoRes.value);
  if (archiveRes.status === 'fulfilled') tracks.push(...archiveRes.value);
  if (wikiRes.status === 'fulfilled') tracks.push(...wikiRes.value);
  if (deezerRes.status === 'fulfilled') tracks.push(...deezerRes.value);
  else providerErrors.push({ provider: 'deezer', message: String(deezerRes.reason) });
  if (itunesRes.status === 'fulfilled') tracks.push(...itunesRes.value);

  const response: SearchResponse = { tracks: tracks.slice(0, limit), providerErrors };
  searchCache.set(cacheKey, response, 120 * 1000);
  return response;
}

export async function getTrendingMusic(region = 'South Africa', limit = 20): Promise<TrackResult[]> {
  const cacheKey = `trending|${region.toLowerCase()}|${limit}`;
  const cached = searchCache.get(cacheKey) as TrackResult[] | undefined;
  if (cached) return cached;

  let results: TrackResult[] = [];
  if (region && region.toLowerCase() !== 'global') {
    const regional = await searchDeezer(`${region} hits`, limit).catch(() => []);
    if (regional.length >= 5) results = regional;
  }
  if (results.length === 0) results = await getDeezerTrending(limit);
  searchCache.set(cacheKey, results, 5 * 60 * 1000);
  return results;
}

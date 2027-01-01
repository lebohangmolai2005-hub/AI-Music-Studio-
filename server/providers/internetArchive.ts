import { iaMetaCache } from '../cache.ts';
import type { AudioFormat, DownloadOption, TrackResult } from '../types.ts';

interface ArchiveDoc {
  identifier: string;
  title?: string;
  creator?: string | string[];
  subject?: string | string[];
  year?: string | number;
  licenseurl?: string;
}

interface ArchiveFile {
  name: string;
  format?: string;
  length?: string;
}

const FORMAT_MAP: Record<string, AudioFormat> = {
  'VBR MP3': 'mp3',
  MP3: 'mp3',
  '128Kbps MP3': 'mp3',
  '64Kbps MP3': 'mp3',
  Flac: 'flac',
  FLAC: 'flac',
  WAVE: 'wav',
  WAV: 'wav',
  'Columbia Peak WAV': 'wav',
  'Apple Lossless Audio Codec': 'm4a',
  'MPEG-4 Audio': 'm4a',
  'Ogg Vorbis': 'ogg',
};

const NON_MUSIC_RE =
  /\b(otrr|old time radio|dragnet|episode|podcast|audiobook|sermon|lecture|speech|interview|newscast|radio drama|comedy show|storytelling)\b/i;

export async function searchInternetArchive(query: string, limit = 10): Promise<TrackResult[]> {
  const safeQuery = query.replace(/[()"]/g, ' ').trim();
  if (!safeQuery) return [];
  const rows = Math.min(Math.max(limit, 4), 16);

  const fetchDocs = async (qStr: string): Promise<ArchiveDoc[]> => {
    const url =
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(qStr)}` +
      `&fl[]=identifier,title,creator,subject,year,licenseurl&sort[]=downloads+desc&rows=${rows}&page=1&output=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
    if (!res.ok) throw new Error(`Internet Archive HTTP ${res.status}`);
    const data = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
    return (data.response?.docs || []).slice(0, rows);
  };

  // Tier 1: Dedicated music collections on Internet Archive (real songs, live sets, netlabels, 78rpm)
  const musicCollectionQ =
    `mediatype:(audio) AND collection:(audio_music OR netlabels OR etree OR freemusicarchive OR 78rpm OR jamendo) ` +
    `AND (${safeQuery}) ` +
    `AND NOT subject:(podcast OR audiobook OR speech OR sermon OR lecture OR news OR interview OR OTRR OR drama)`;

  // Tier 2: General audio excluding spoken word & old-time radio
  const broadMusicQ =
    `mediatype:(audio) AND (${safeQuery}) ` +
    `AND NOT subject:(podcast OR audiobook OR speech OR sermon OR lecture OR news OR interview OR OTRR OR comedy OR drama OR radio)`;

  let docs = await fetchDocs(musicCollectionQ);
  if (docs.length < 4) {
    const fallbackDocs = await fetchDocs(broadMusicQ);
    const seen = new Set(docs.map((d) => d.identifier));
    for (const d of fallbackDocs) {
      if (!seen.has(d.identifier)) {
        seen.add(d.identifier);
        docs.push(d);
      }
    }
  }

  // Last resort if still empty
  if (docs.length === 0) {
    docs = await fetchDocs(`mediatype:(audio) AND (${safeQuery})`);
  }

  // Filter out obvious old-time radio / spoken episodes
  const filteredDocs = docs.filter((doc) => {
    const subjectStr = Array.isArray(doc.subject) ? doc.subject.join(' ') : doc.subject || '';
    const hay = `${doc.identifier} ${doc.title || ''} ${subjectStr}`;
    return !NON_MUSIC_RE.test(hay);
  });
  const targetDocs = (filteredDocs.length >= 2 ? filteredDocs : docs).slice(0, Math.min(limit, 12));

  const tracks = await Promise.all(
    targetDocs.map(async (doc): Promise<TrackResult | null> => {
      try {
        let files = iaMetaCache.get(doc.identifier) as ArchiveFile[] | undefined;
        if (!files) {
          const metaRes = await fetch(
            `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`,
            { signal: AbortSignal.timeout(4500) }
          );
          if (!metaRes.ok) return null;
          const metaJson = (await metaRes.json()) as { result?: ArchiveFile[] };
          files = metaJson.result || [];
          iaMetaCache.set(doc.identifier, files, 30 * 60 * 1000);
        }

        const optionsByFormat = new Map<AudioFormat, DownloadOption>();
        let durationSec = 0;

        for (const f of files) {
          if (!f.name || f.name.includes('..')) continue;
          const mapped = f.format ? FORMAT_MAP[f.format] : undefined;
          const extMatch = f.name
            .match(/\.(mp3|flac|wav|m4a|ogg)$/i)?.[1]
            ?.toLowerCase() as AudioFormat | undefined;
          const format = mapped || extMatch;
          if (!format) continue;

          if (!durationSec && f.length) {
            const parsed = Number(f.length);
            if (!Number.isNaN(parsed) && parsed > 0) durationSec = Math.round(parsed);
          }

          if (!optionsByFormat.has(format)) {
            optionsByFormat.set(format, {
              format,
              url: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${f.name
                .split('/')
                .map(encodeURIComponent)
                .join('/')}`,
              qualityLabel: f.format || format.toUpperCase(),
            });
          }
        }

        const downloadOptions = Array.from(optionsByFormat.values());
        if (!downloadOptions.length) return null;

        // Skip tiny non-song sound effects / ringtones
        if (durationSec > 0 && durationSec < 12) return null;

        const mp3Option = downloadOptions.find((o) => o.format === 'mp3') || downloadOptions[0];
        const creator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;
        const subject = Array.isArray(doc.subject) ? doc.subject[0] : doc.subject;

        return {
          id: `internet_archive:${doc.identifier}`,
          externalId: doc.identifier,
          title: doc.title || doc.identifier,
          artist: creator || 'Archive Contributor',
          album: 'Internet Archive Music',
          genre: subject || 'Open Music',
          releaseYear: doc.year ? String(doc.year).slice(0, 4) : '—',
          durationSec,
          artworkUrl: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
          source: 'internet_archive',
          previewUrl: mp3Option.url,
          officialUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
          downloadable: true,
          licenseLabel: doc.licenseurl ? 'Creative Commons · Free' : 'Open Archive · Free',
          licenseUrl: doc.licenseurl,
          availableFormats: downloadOptions.map((o) => o.format),
          downloadOptions,
        };
      } catch {
        return null;
      }
    })
  );

  return tracks.filter((t): t is TrackResult => Boolean(t));
}

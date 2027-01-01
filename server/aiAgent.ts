import { GoogleGenAI } from '@google/genai';
import { v4 as uuid } from 'uuid';
import { findDuplicateDownloads, logFileOp } from './bridge.ts';
import { downloadManager } from './downloadManager.ts';
import { env } from './env.ts';
import { findSimilarMusic, getTrendingMusic, searchAllSources } from './providers/aggregator.ts';
import { searchAllReleases } from './providers/releases.ts';
import { store } from './store.ts';
import type {
  AudioFormat,
  ChatMessage,
  DownloadJob,
  MusicProject,
  PendingFileAction,
  Playlist,
  ReleaseResult,
  ReleaseType,
  TrackResult,
} from './types.ts';

const SYSTEM_INSTRUCTION = `You are the AI Music Hub Assistant — a razor-sharp, creative music curator, release finder, and file-management specialist.
Rules:
1. Always call tools before presenting tracks, Singles, EPs, Albums, duplicate scans, or playlists. Deliver EXACTLY what the user asks for — if they ask for 25 songs, request limit=25 or higher and save all matching results into the playlist; if they ask for an album/EP/single, call search_releases with the matching releaseType; if they ask for both songs and a playlist, search first then call create_playlist.
2. You search across 6 live authorised catalogs: Deezer, Apple Music / iTunes, Internet Archive (downloadable PD/CC), Jamendo (downloadable CC), Spotify, and YouTube.
3. Never invent songs or claim a download finished before it has. Only queue direct downloads for tracks marked downloadable=true; for commercial releases (Deezer, Apple Music, Spotify, YouTube), return the full tracklists, previews, and official links transparently.
4. For mutating or bulk file operations (creating folders, moving songs into folders, opening Windows File Explorer, reorganising the library), ALWAYS use the propose_* tools so the user reviews and confirms the action first.
5. For read-only duplicate detection ("find duplicate songs"), call find_duplicate_files immediately and summarize what was found.
6. If a search returns fewer tracks than requested, try a broader keyword search in a second tool call before replying so the user actually gets what they asked for. Keep replies concise, energetic, and helpful.`;

const ASSISTANT_TOOLS = [
  {
    type: 'function' as const,
    name: 'search_music',
    description: 'Search individual tracks across authorised music catalogs.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query (genre, mood, artist, song).' },
        limit: { type: 'number', description: 'Max tracks (1-50).' },
        onlyDownloadable: { type: 'boolean', description: 'Only return downloadable CC/public-domain tracks.' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'search_releases',
    description: 'Search Singles, EPs, and Albums across authorised music catalogs.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Artist, album, EP, or genre query.' },
        releaseType: {
          type: 'string',
          enum: ['all', 'single', 'ep', 'album'],
          description: 'Filter by release type.',
        },
        onlyDownloadable: { type: 'boolean', description: 'Set true to return downloadable releases only.' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'find_similar_tracks',
    description: 'Find tracks similar to an artist or song.',
    parameters: {
      type: 'object',
      properties: {
        artistOrTrack: { type: 'string', description: 'Artist or track name.' },
        limit: { type: 'number' },
      },
      required: ['artistOrTrack'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_trending_music',
    description: 'Get live trending chart tracks for a region such as South Africa or Global.',
    parameters: {
      type: 'object',
      properties: {
        region: { type: 'string' },
        limit: { type: 'number' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'create_playlist',
    description: 'Save discovered tracks into a named playlist and smart folder.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        folderName: { type: 'string' },
        organiseBy: { type: 'string', enum: ['artist', 'genre', 'flat'] },
        maxTracks: { type: 'number' },
      },
      required: ['name'],
    },
  },
  {
    type: 'function' as const,
    name: 'queue_authorised_downloads',
    description: 'Queue legally downloadable tracks (downloadable=true) into the download manager.',
    parameters: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['mp3', 'flac', 'wav', 'm4a', 'ogg'] },
        folderCategory: { type: 'string' },
        limit: { type: 'number' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'find_duplicate_files',
    description: 'Scan downloaded library files using SHA-256 hashing to find duplicates.',
    parameters: { type: 'object', properties: {} },
  },
  {
    type: 'function' as const,
    name: 'propose_create_folder',
    description: 'Propose creating a new folder (or nested subfolder) inside the user music directory. Requires user confirmation.',
    parameters: {
      type: 'object',
      properties: {
        folderName: { type: 'string', description: 'e.g. "My Amapiano Mix" or "Love Songs"' },
      },
      required: ['folderName'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_move_files',
    description: 'Propose moving matching downloaded audio files into a single folder. Requires user confirmation.',
    parameters: {
      type: 'object',
      properties: {
        matchQuery: { type: 'string', description: 'Genre, artist, or keyword to match, e.g. "Amapiano".' },
        targetFolder: { type: 'string', description: 'Destination folder name.' },
      },
      required: ['targetFolder'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_organise_library',
    description: 'Propose reorganising downloaded files by genre/artist, artist, or genre. Requires user confirmation.',
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['genre_artist', 'artist', 'genre'] },
      },
      required: ['mode'],
    },
  },
  {
    type: 'function' as const,
    name: 'propose_open_explorer',
    description: 'Propose opening the downloaded music folder in Windows File Explorer via the paired Desktop Companion.',
    parameters: {
      type: 'object',
      properties: {
        relativePath: { type: 'string', description: 'Optional subfolder path inside the music root.' },
      },
    },
  },
];

function buildConversationHistoryInput(messages: ChatMessage[]) {
  return messages.slice(-10).map((m) => ({
    type: m.role === 'user' ? ('user_input' as const) : ('model_output' as const),
    content: [{ type: 'text' as const, text: m.content }],
  }));
}

export async function runAssistantTurn(
  project: MusicProject,
  userPrompt: string,
  editMessageId?: string
): Promise<{ project: MusicProject; assistantMessage: ChatMessage }> {
  const apiKey = process.env.GEMINI_API_KEY || env.geminiApiKey;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Attach your Gemini API key in Settings > Secrets to enable the AI Music Assistant.'
    );
  }

  if (editMessageId) {
    const idx = project.messages.findIndex((m) => m.id === editMessageId);
    if (idx >= 0) project.messages = project.messages.slice(0, idx);
  }

  project.messages.push({
    id: uuid(),
    role: 'user',
    content: userPrompt,
    createdAt: new Date().toISOString(),
  });

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const stepInput: unknown[] = buildConversationHistoryInput(project.messages);
  let discoveredTracks: TrackResult[] = [];
  let discoveredReleases: ReleaseResult[] = [];
  const lastTracksMsg = [...project.messages]
    .reverse()
    .find((m) => m.role === 'assistant' && m.tracks && m.tracks.length > 0);
  const poolTracks = () => (discoveredTracks.length > 0 ? discoveredTracks : lastTracksMsg?.tracks || []);

  let createdPlaylist: Playlist | undefined;
  const downloadsQueued: DownloadJob[] = [];
  const pendingActions: PendingFileAction[] = [];
  let duplicatesFound: ChatMessage['duplicates'] | undefined;
  const toolTrace: string[] = [];

  for (let step = 0; step < 7; step++) {
    const interaction = await ai.interactions.create({
      model: env.geminiModel,
      input: stepInput as Parameters<typeof ai.interactions.create>[0]['input'],
      system_instruction: SYSTEM_INSTRUCTION,
      tools: ASSISTANT_TOOLS,
      store: false,
    });

    const returnedSteps = interaction.steps ?? [];
    const functionCalls = returnedSteps.filter(
      (s): s is Extract<typeof s, { type: 'function_call' }> => s.type === 'function_call'
    );

    if (functionCalls.length === 0) {
      const assistantMessage: ChatMessage = {
        id: uuid(),
        role: 'assistant',
        content:
          interaction.output_text?.trim() ||
          'Done. Review the results and any pending confirmation requests below.',
        createdAt: new Date().toISOString(),
        tracks: discoveredTracks.length ? discoveredTracks : undefined,
        releases: discoveredReleases.length ? discoveredReleases : undefined,
        playlist: createdPlaylist,
        downloadsQueued: downloadsQueued.length ? downloadsQueued : undefined,
        pendingActions: pendingActions.length ? pendingActions : undefined,
        duplicates: duplicatesFound,
        toolTrace: toolTrace.length ? toolTrace : undefined,
      };
      project.messages.push(assistantMessage);
      project.updatedAt = new Date().toISOString();
      if (project.messages.length <= 2) project.title = userPrompt.slice(0, 48);
      await store.saveProject(project);
      return { project, assistantMessage };
    }

    stepInput.push(...returnedSteps);

    for (const call of functionCalls) {
      const args = (call.arguments || {}) as Record<string, unknown>;
      let output: unknown;

      try {
        if (call.name === 'search_music') {
          const query = String(args.query || '').trim();
          const limit = Math.min(Math.max(Number(args.limit || 25), 1), 50);
          const onlyDownloadable = Boolean(args.onlyDownloadable);
          toolTrace.push(`Searched tracks for "${query}"`);
          const res = await searchAllSources({ query, limit, onlyDownloadable });
          const merged = [...discoveredTracks];
          const seen = new Set(merged.map((t) => t.id));
          for (const t of res.tracks) {
            if (!seen.has(t.id)) {
              seen.add(t.id);
              merged.push(t);
            }
          }
          discoveredTracks = merged;
          output = {
            returnedThisSearch: res.tracks.length,
            totalAccumulated: discoveredTracks.length,
            downloadableCount: discoveredTracks.filter((t) => t.downloadable).length,
            sample: res.tracks.slice(0, 15).map((t) => `${t.artist} - ${t.title} (${t.source})`),
          };
        } else if (call.name === 'search_releases') {
          const query = String(args.query || '').trim();
          const releaseType = (['all', 'single', 'ep', 'album'].includes(String(args.releaseType))
            ? args.releaseType
            : 'all') as ReleaseType | 'all';
          const onlyDownloadable = Boolean(args.onlyDownloadable);
          toolTrace.push(`Searched ${releaseType === 'all' ? 'Singles, EPs & Albums' : releaseType.toUpperCase() + 's'} for "${query}"`);
          const res = await searchAllReleases(query, releaseType, onlyDownloadable, 16);
          const mergedRel = [...discoveredReleases];
          const seenRel = new Set(mergedRel.map((r) => r.id));
          for (const r of res.releases) {
            if (!seenRel.has(r.id)) {
              seenRel.add(r.id);
              mergedRel.push(r);
            }
          }
          discoveredReleases = mergedRel;
          output = {
            count: res.releases.length,
            totalAccumulated: discoveredReleases.length,
            downloadableCount: discoveredReleases.filter((r) => r.downloadable).length,
            releases: res.releases.slice(0, 12).map((r) => `${r.artist} - ${r.title} [${r.releaseType.toUpperCase()}]`),
          };
        } else if (call.name === 'find_similar_tracks') {
          const target = String(args.artistOrTrack || '').trim();
          const limit = Math.min(Math.max(Number(args.limit || 25), 1), 50);
          toolTrace.push(`Found tracks similar to "${target}"`);
          const res = await findSimilarMusic(target, limit);
          const merged = [...discoveredTracks];
          const seen = new Set(merged.map((t) => t.id));
          for (const t of res.tracks) {
            if (!seen.has(t.id)) {
              seen.add(t.id);
              merged.push(t);
            }
          }
          discoveredTracks = merged;
          output = {
            count: res.tracks.length,
            totalAccumulated: discoveredTracks.length,
            sample: res.tracks.slice(0, 12).map((t) => `${t.artist} - ${t.title}`),
          };
        } else if (call.name === 'get_trending_music') {
          const region = String(args.region || 'South Africa');
          const limit = Math.min(Math.max(Number(args.limit || 20), 1), 40);
          toolTrace.push(`Loaded trending music (${region})`);
          const trending = await getTrendingMusic(region, limit);
          const merged = [...discoveredTracks];
          const seen = new Set(merged.map((t) => t.id));
          for (const t of trending) {
            if (!seen.has(t.id)) {
              seen.add(t.id);
              merged.push(t);
            }
          }
          discoveredTracks = merged;
          output = { region, count: trending.length, totalAccumulated: discoveredTracks.length };
        } else if (call.name === 'create_playlist') {
          const currentPool = poolTracks();
          const name = String(args.name || 'AI Curated Playlist').slice(0, 80);
          const maxTracks = Math.min(Math.max(Number(args.maxTracks || currentPool.length || 25), 1), 100);
          const selected = currentPool.slice(0, maxTracks);
          const playlist: Playlist = {
            id: uuid(),
            name,
            description: String(args.description || 'Curated by AI Music Hub'),
            folderName: String(args.folderName || name).slice(0, 64),
            organiseBy: (['artist', 'genre', 'flat'].includes(String(args.organiseBy))
              ? args.organiseBy
              : 'artist') as Playlist['organiseBy'],
            tracks: selected,
            shareId: uuid().slice(0, 10),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          await store.savePlaylist(playlist);
          createdPlaylist = playlist;
          discoveredTracks = selected;
          toolTrace.push(`Created playlist "${playlist.name}" (${selected.length} tracks)`);
          output = { playlistId: playlist.id, name: playlist.name, trackCount: selected.length };
        } else if (call.name === 'queue_authorised_downloads') {
          const currentPool = poolTracks();
          const format = (['mp3', 'flac', 'wav', 'm4a', 'ogg'].includes(String(args.format))
            ? args.format
            : 'mp3') as AudioFormat;
          const folderCategory = args.folderCategory ? String(args.folderCategory) : undefined;
          const limit = Math.min(Math.max(Number(args.limit || 15), 1), 30);
          const candidates = currentPool.filter((t) => t.downloadable).slice(0, limit);
          for (const track of candidates) {
            const { job } = await downloadManager.queueTrack(track, format, folderCategory);
            downloadsQueued.push(job);
          }
          toolTrace.push(`Queued ${downloadsQueued.length} authorised download(s)`);
          output = { queuedCount: downloadsQueued.length };
        } else if (call.name === 'find_duplicate_files') {
          duplicatesFound = await findDuplicateDownloads();
          toolTrace.push(`Scanned library for duplicates (${duplicatesFound.length} group(s) found)`);
          await logFileOp(
            'find_duplicates',
            'ai_assistant',
            `Found ${duplicatesFound.length} duplicate group(s)`,
            'completed'
          );
          output = {
            duplicateGroups: duplicatesFound.length,
            groups: duplicatesFound.map((g) => ({
              files: g.files.map((f) => f.relativePath),
            })),
          };
        } else if (call.name === 'propose_create_folder') {
          const folderName = String(args.folderName || 'New Music Folder').trim();
          const action: PendingFileAction = {
            id: uuid(),
            action: 'create_folder',
            summary: `Create folder "${folderName}"`,
            details: [
              `Creates Music/${folderName} in your library storage.`,
              'Queues the matching folder command for your paired Windows Desktop Companion.',
            ],
            destructive: false,
            payload: { folderName },
            status: 'pending',
            createdAt: new Date().toISOString(),
          };
          await store.savePendingAction(action);
          pendingActions.push(action);
          await logFileOp('create_folder', 'ai_assistant', `Proposed folder "${folderName}"`, 'pending_confirmation', folderName);
          toolTrace.push(`Prepared confirmation to create folder "${folderName}"`);
          output = { awaitingConfirmation: true, actionId: action.id, folderName };
        } else if (call.name === 'propose_move_files') {
          const targetFolder = String(args.targetFolder || 'Collection').trim();
          const matchQuery = String(args.matchQuery || '').trim();
          const downloads = await store.listDownloads();
          const matching = downloads.filter((d) => {
            if (d.status !== 'completed') return false;
            if (!matchQuery) return true;
            return `${d.track.title} ${d.track.artist} ${d.track.genre} ${d.track.album}`
              .toLowerCase()
              .includes(matchQuery.toLowerCase());
          });
          const action: PendingFileAction = {
            id: uuid(),
            action: 'move_files',
            summary: `Move ${matching.length} track(s) into "${targetFolder}"`,
            details: matching.slice(0, 6).map((m) => m.fileName).concat(
              matching.length > 6 ? [`...and ${matching.length - 6} more file(s)`] : []
            ),
            destructive: true,
            payload: { targetFolder, matchQuery },
            status: 'pending',
            createdAt: new Date().toISOString(),
          };
          await store.savePendingAction(action);
          pendingActions.push(action);
          await logFileOp('move_files', 'ai_assistant', action.summary, 'pending_confirmation', targetFolder);
          toolTrace.push(`Prepared confirmation to move ${matching.length} file(s)`);
          output = { awaitingConfirmation: true, actionId: action.id, matchingCount: matching.length };
        } else if (call.name === 'propose_organise_library') {
          const mode = String(args.mode || 'genre_artist');
          const action: PendingFileAction = {
            id: uuid(),
            action: 'organise_library',
            summary: `Reorganise library folders by ${mode.replace('_', ' / ')}`,
            details: ['Moves completed audio files into structured folders matching the selected layout.'],
            destructive: true,
            payload: { mode },
            status: 'pending',
            createdAt: new Date().toISOString(),
          };
          await store.savePendingAction(action);
          pendingActions.push(action);
          toolTrace.push(`Prepared confirmation to reorganise library (${mode})`);
          output = { awaitingConfirmation: true, actionId: action.id, mode };
        } else if (call.name === 'propose_open_explorer') {
          const relativePath = String(args.relativePath || '');
          const preferredDir = await store.getPreferredDesktopDir();
          const action: PendingFileAction = {
            id: uuid(),
            action: 'open_explorer',
            summary: `Open "${relativePath || preferredDir}" in Windows File Explorer`,
            details: ['Sends a secure open-folder command to your paired Windows Desktop Companion.'],
            destructive: false,
            payload: { relativePath },
            status: 'pending',
            createdAt: new Date().toISOString(),
          };
          await store.savePendingAction(action);
          pendingActions.push(action);
          toolTrace.push('Prepared confirmation to open folder in File Explorer');
          output = { awaitingConfirmation: true, actionId: action.id, relativePath };
        } else {
          output = { error: `Unknown tool: ${call.name}` };
        }
      } catch (toolErr) {
        output = { error: toolErr instanceof Error ? toolErr.message : 'Tool error' };
      }

      stepInput.push({
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(output),
      });
    }
  }

  throw new Error('Assistant reached maximum tool-calling steps. Please rephrase your request.');
}

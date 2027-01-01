import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  storageDir: path.resolve(process.env.STORAGE_DIR || './storage'),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-helium',
  jamendoClientId: process.env.JAMENDO_CLIENT_ID || '',
  spotifyClientId: process.env.SPOTIFY_CLIENT_ID || '',
  spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET || '',
  youtubeApiKey: process.env.YOUTUBE_API_KEY || '',
};

export interface ProviderStatusInfo {
  configured: boolean;
  label: string;
  capability: string;
  envHint?: string;
}

export function getProviderStatuses(): Record<string, ProviderStatusInfo> {
  return {
    deezer: {
      configured: true,
      label: 'Deezer Public Catalog',
      capability: 'Live search, regional charts, similar artists & 30s audio previews',
    },
    itunes: {
      configured: true,
      label: 'Apple Music / iTunes Catalog',
      capability: 'Global singles, EPs, albums, 600px artwork & 30s previews',
    },
    internetArchive: {
      configured: true,
      label: 'Internet Archive Audio',
      capability: 'Public-domain & Creative Commons MP3, FLAC, WAV & OGG downloads',
    },
    wikimedia: {
      configured: true,
      label: 'Wikimedia Open Audio',
      capability: 'Public-domain & Creative Commons OGG, MP3, FLAC & WAV direct downloads',
    },
    gemini: {
      configured: Boolean(env.geminiApiKey),
      label: 'AI Music Assistant',
      capability: 'Natural-language curation, follow-ups & tool-driven playlist workflows',
      envHint: 'Managed automatically via runtime Secrets',
    },
    jamendo: {
      configured: Boolean(env.jamendoClientId),
      label: 'Jamendo Creative Commons',
      capability: 'Authorised indie MP3, FLAC & OGG full-track downloads',
      envHint: 'Configure JAMENDO_CLIENT_ID in server environment',
    },
    spotify: {
      configured: Boolean(env.spotifyClientId && env.spotifyClientSecret),
      label: 'Spotify Web API',
      capability: 'Rich catalog metadata & official streaming links',
      envHint: 'Configure SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in server environment',
    },
    youtube: {
      configured: Boolean(env.youtubeApiKey),
      label: 'YouTube Data API v3',
      capability: 'Official music video discovery & links',
      envHint: 'Configure YOUTUBE_API_KEY in server environment',
    },
  };
}

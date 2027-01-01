import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { TrackResult } from '../types/music';

export interface PlayableItem {
  id: string;
  title: string;
  artist: string;
  artworkUrl: string;
  audioUrl: string;
  isLocalDownload?: boolean;
  officialUrl?: string;
}

interface PlayerContextValue {
  queue: PlayableItem[];
  currentIndex: number;
  current: PlayableItem | null;
  playing: boolean;
  buffering: boolean;
  playbackError: string | null;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  volume: number;
  currentTime: number;
  duration: number;
  playTrack: (item: PlayableItem, queueList?: PlayableItem[]) => void;
  playTrackResult: (track: TrackResult, list?: TrackResult[]) => boolean;
  togglePlay: () => void;
  next: () => void;
  prev: () => void;
  seek: (sec: number) => void;
  setVolume: (v: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (item: PlayableItem) => void;
  removeFromQueue: (id: string) => void;
  clearError: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [queue, setQueue] = useState<PlayableItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('off');
  const [volume, setVolumeState] = useState(0.85);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const current = currentIndex >= 0 ? queue[currentIndex] || null : null;

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;
    audio.volume = volume;

    const onTime = () => setCurrentTime(audio.currentTime);
    const onMeta = () => setDuration(audio.duration || 0);
    const onPlay = () => {
      setPlaying(true);
      setPlaybackError(null);
    };
    const onPause = () => setPlaying(false);
    const onWaiting = () => setBuffering(true);
    const onCanPlay = () => {
      setBuffering(false);
      setPlaybackError(null);
    };
    const onError = () => {
      setBuffering(false);
      setPlaying(false);
      setPlaybackError('This audio stream could not play. Try Next or open the official link.');
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('error', onError);
    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('error', onError);
    };
  }, []);

  const next = useCallback(() => {
    if (!queue.length) return;
    setPlaybackError(null);
    if (shuffle && queue.length > 1) {
      let rand = Math.floor(Math.random() * queue.length);
      if (rand === currentIndex) rand = (rand + 1) % queue.length;
      setCurrentIndex(rand);
      return;
    }
    if (currentIndex + 1 < queue.length) setCurrentIndex(currentIndex + 1);
    else if (repeat === 'all') setCurrentIndex(0);
  }, [queue.length, shuffle, currentIndex, repeat]);

  const prev = useCallback(() => {
    if (!queue.length) return;
    setPlaybackError(null);
    if (currentIndex > 0) setCurrentIndex(currentIndex - 1);
    else setCurrentIndex(queue.length - 1);
  }, [queue.length, currentIndex]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      if (repeat === 'one') {
        audio.currentTime = 0;
        void audio.play();
      } else {
        next();
      }
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [repeat, next]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    setCurrentTime(0);
    setDuration(0);
    setBuffering(true);
    setPlaybackError(null);
    audio.src = current.audioUrl;
    audio.play().catch(() => {
      setPlaying(false);
      setBuffering(false);
    });
  }, [current?.id, current?.audioUrl]);

  // Mobile lock-screen / Media Session API integration
  useEffect(() => {
    if (!('mediaSession' in navigator) || !current) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.artist,
        artwork: current.artworkUrl ? [{ src: current.artworkUrl, sizes: '512x512' }] : [],
      });
      navigator.mediaSession.setActionHandler('play', () => {
        void audioRef.current?.play();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        audioRef.current?.pause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', prev);
      navigator.mediaSession.setActionHandler('nexttrack', next);
    } catch {
      // Ignore unsupported browsers
    }
  }, [current, prev, next]);

  const playTrack = useCallback((item: PlayableItem, queueList?: PlayableItem[]) => {
    setPlaybackError(null);
    if (queueList && queueList.length) {
      setQueue(queueList);
      const idx = queueList.findIndex((i) => i.id === item.id);
      setCurrentIndex(idx >= 0 ? idx : 0);
    } else {
      setQueue((prevList) => {
        const idx = prevList.findIndex((i) => i.id === item.id);
        if (idx >= 0) {
          setCurrentIndex(idx);
          return prevList;
        }
        const updated = [...prevList, item];
        setCurrentIndex(updated.length - 1);
        return updated;
      });
    }
  }, []);

  const toPlayable = (t: TrackResult): PlayableItem | null => {
    const url = t.previewUrl || t.downloadOptions[0]?.url;
    if (!url) return null;
    return {
      id: t.id,
      title: t.title,
      artist: t.artist,
      artworkUrl: t.artworkUrl,
      audioUrl: url,
      officialUrl: t.officialUrl,
    };
  };

  const playTrackResult = useCallback(
    (track: TrackResult, list?: TrackResult[]): boolean => {
      const item = toPlayable(track);
      if (!item) return false;
      const items = list
        ? list.map(toPlayable).filter((x): x is PlayableItem => Boolean(x))
        : undefined;
      playTrack(item, items);
      return true;
    },
    [playTrack]
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    if (audio.paused) {
      setPlaybackError(null);
      audio.play().catch(() => {
        setPlaybackError('Could not start playback. Tap Play again or skip to Next.');
      });
    } else {
      audio.pause();
    }
  }, [current]);

  const seek = useCallback((sec: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    audio.currentTime = Math.min(Math.max(sec, 0), audio.duration);
  }, []);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    if (audioRef.current) audioRef.current.volume = v;
  }, []);

  const addToQueue = useCallback((item: PlayableItem) => {
    setQueue((prevList) => (prevList.some((i) => i.id === item.id) ? prevList : [...prevList, item]));
  }, []);

  const removeFromQueue = useCallback(
    (id: string) => {
      setQueue((prevList) => {
        const idx = prevList.findIndex((i) => i.id === id);
        if (idx < 0) return prevList;
        const nextList = prevList.filter((i) => i.id !== id);
        if (idx < currentIndex) setCurrentIndex((c) => Math.max(0, c - 1));
        else if (idx === currentIndex) {
          setCurrentIndex(nextList.length ? Math.min(idx, nextList.length - 1) : -1);
        }
        return nextList;
      });
    },
    [currentIndex]
  );

  return (
    <PlayerContext.Provider
      value={{
        queue,
        currentIndex,
        current,
        playing,
        buffering,
        playbackError,
        shuffle,
        repeat,
        volume,
        currentTime,
        duration,
        playTrack,
        playTrackResult,
        togglePlay,
        next,
        prev,
        seek,
        setVolume,
        toggleShuffle: () => setShuffle((s) => !s),
        cycleRepeat: () => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')),
        addToQueue,
        removeFromQueue,
        clearError: () => setPlaybackError(null),
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};

export const usePlayer = () => {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
};

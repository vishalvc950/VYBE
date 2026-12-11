import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  ListMusic,
  Mic2,
  ChevronDown,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  ExternalLink,
  Gauge,
  RefreshCw,
  Radio,
  Share2,
  Download,
  Check,
  CheckCircle2,
  PlusCircle,
  MoreVertical,
  Speaker,
  Laptop,
  User,
  X,
} from 'lucide-react';
import {
  RepeatMode,
  Track,
  formatDuration,
  getActiveLyricIndex,
} from '../domain/musicLogic';
import { LyricsLookupResult } from '../services/audiusProvider';
import {
  ArtworkImage,
  ClickableArtistNames,
  GlassIconButton,
  GlassSlider,
} from './GlassComponents';
import { QueueTier } from '../domain/twoTierQueue';
import { QueuePanel } from './QueuePanel';

interface NowPlayingProps {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  queueSource: string;
  queueEnded: boolean;
  manualQueue?: Track[];
  contextQueue?: Track[];
  autoplayQueue?: Track[];
  contextSourceLabel?: string;
  autoplayEnabled?: boolean;
  isReplenishingAutoplay?: boolean;
  onToggleAutoplay?: (enabled: boolean) => void;
  onSelectTierItem?: (tier: QueueTier, index: number) => void;
  onMoveTierItem?: (
    fromTier: QueueTier,
    fromIndex: number,
    toTier: QueueTier,
    toIndex: number
  ) => void;
  onRemoveTierItem?: (tier: QueueTier, index: number) => void;
  onClearManualQueue?: () => void;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackSpeed: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  isOfflineDownloaded?: boolean;
  isDownloadingOffline?: boolean;
  onToggleOfflineDownload?: (track: Track) => void;
  onSelectArtist?: (artistName: string) => void;
  reduceMotion: boolean;
  audioStatusNote: string | null;
  lyricsLoading: boolean;
  lyricsResult: LyricsLookupResult | null;
  onRetryLyrics: () => void;
  isFullScreenOpen: boolean;
  onOpenFullScreen: () => void;
  onCloseFullScreen: () => void;
  onTogglePlayPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onCyclePlaybackSpeed: () => void;
  onToggleShuffle: () => void;
  onCycleRepeatMode: () => void;
  onToggleLike: (trackId: string) => void;
  onSelectQueueIndex: (idx: number) => void;
  onMoveQueueItem: (fromIdx: number, toIdx: number) => void;
  onRemoveQueueItem: (idx: number) => void;
  onClearQueue: () => void;
  onRestoreDefaultQueue: () => void;
  isRadioMode: boolean;
  isStartingRadio: boolean;
  onStartSongRadio: () => void;
}

/**
 * Clean Spotify Progress Scrubber matching the reference UI:
 * Thin white rail fill with circular white thumb and smooth seek handling.
 */
const SpotifyScrubber: React.FC<{
  value: number;
  max: number;
  onChange: (newVal: number) => void;
  ariaLabel: string;
}> = ({ value, max, onChange, ariaLabel }) => {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.min(100, Math.max(0, (value / safeMax) * 100));

  return (
    <div className="relative w-full h-5 flex items-center cursor-pointer group select-none">
      <div className="w-full h-1 rounded-full bg-white/20 overflow-hidden">
        <div
          className="h-full bg-white group-hover:bg-[#1ED760] rounded-full transition-colors duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div
        aria-hidden="true"
        style={{ left: `${pct}%` }}
        className="pointer-events-none absolute -translate-x-1/2 w-3 h-3 rounded-full bg-white shadow transition-transform duration-150 group-hover:scale-125"
      />
      <input
        type="range"
        min={0}
        max={safeMax}
        step={0.5}
        value={Math.min(safeMax, Math.max(0, value))}
        aria-label={ariaLabel}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
};

export const DesktopSpotifyPlayerBar: React.FC<{
  track: Track | null;
  queueSource: string;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackSpeed: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  isOfflineDownloaded?: boolean;
  isDownloadingOffline?: boolean;
  onToggleOfflineDownload?: (track: Track) => void;
  onSelectArtist?: (artistName: string) => void;
  isRadioMode: boolean;
  isStartingRadio: boolean;
  onStartSongRadio: () => void;
  onOpenFullScreen: () => void;
  onTogglePlayPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onCyclePlaybackSpeed: () => void;
  onToggleShuffle: () => void;
  onCycleRepeatMode: () => void;
  onToggleLike: (id: string) => void;
}> = ({
  track,
  queueSource,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  isMuted,
  playbackSpeed,
  shuffle,
  repeatMode,
  isLiked,
  isOfflineDownloaded = false,
  isDownloadingOffline = false,
  onToggleOfflineDownload,
  onSelectArtist,
  isRadioMode,
  isStartingRadio,
  onStartSongRadio,
  onOpenFullScreen,
  onTogglePlayPause,
  onPrevious,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onCyclePlaybackSpeed,
  onToggleShuffle,
  onCycleRepeatMode,
  onToggleLike,
}) => {
  if (!track) return null;
  const safeDuration = duration > 0 ? duration : track.durationSeconds;

  return (
    <footer
      role="region"
      aria-label="Spotify Desktop Player Bar"
      className="hidden lg:grid fixed bottom-0 left-0 right-0 z-30 h-[82px] px-5 bg-[#000000] border-t border-[#282828] grid-cols-12 items-center gap-4"
    >
      {/* Left: Track Info + Like + Offline + Radio */}
      <div className="col-span-4 flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenFullScreen}
          aria-label={`Expand Now Playing for ${track.title}`}
          className="relative group shrink-0 rounded overflow-hidden focus-visible:outline-2 focus-visible:outline-[#1ED760]"
        >
          <ArtworkImage
            src={track.artworkUrl}
            title={track.title}
            artist={track.artist}
            ambientColors={track.ambientColors}
            className="w-14 h-14 rounded shadow-md"
          />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onOpenFullScreen}
              className="text-sm font-semibold text-white hover:underline truncate text-left"
            >
              {track.title}
            </button>
          </div>
          <div className="text-xs text-[#B3B3B3] truncate">
            {onSelectArtist ? (
              <ClickableArtistNames
                artistCredit={track.artist}
                onSelectArtist={onSelectArtist}
              />
            ) : (
              track.artist
            )}
          </div>
          {isBuffering && (
            <p className="text-[11px] text-[#1ED760] truncate">Buffering...</p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleLike(track.id)}
            aria-label={isLiked ? `Remove ${track.title} from Liked Songs` : `Save ${track.title} to Liked Songs`}
            className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors ${
              isLiked ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
          >
            {isLiked ? (
              <CheckCircle2 className="w-5 h-5 fill-[#1ED760] text-black" />
            ) : (
              <PlusCircle className="w-5 h-5" />
            )}
          </button>

          {onToggleOfflineDownload && (
            <GlassIconButton
              size="sm"
              label={
                isOfflineDownloaded
                  ? `Remove ${track.title} from offline storage`
                  : `Download ${track.title} for offline streaming`
              }
              active={isOfflineDownloaded}
              onClick={() => onToggleOfflineDownload(track)}
            >
              {isDownloadingOffline ? (
                <RefreshCw className="w-4 h-4 animate-spin text-[#1ED760]" />
              ) : isOfflineDownloaded ? (
                <Check className="w-4 h-4 text-[#1ED760]" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </GlassIconButton>
          )}

          <GlassIconButton
            size="sm"
            label={`Start Song Radio for ${track.title}`}
            active={isRadioMode}
            onClick={onStartSongRadio}
            disabled={isStartingRadio}
          >
            {isStartingRadio ? (
              <RefreshCw className="w-4 h-4 animate-spin text-[#1ED760]" />
            ) : (
              <Radio className="w-4 h-4" />
            )}
          </GlassIconButton>
        </div>
      </div>

      {/* Center: Transport Controls + Progress Bar */}
      <div className="col-span-4 flex flex-col items-center justify-center gap-1 max-w-xl w-full mx-auto">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
            className={`relative w-8 h-8 inline-flex items-center justify-center transition-colors ${
              shuffle ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
          >
            <Shuffle className="w-4 h-4" />
            {shuffle && (
              <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[#1ED760]" />
            )}
          </button>

          <button
            type="button"
            onClick={onPrevious}
            aria-label="Previous track"
            className="w-8 h-8 inline-flex items-center justify-center text-[#B3B3B3] hover:text-white transition-colors"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onTogglePlayPause}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-9 h-9 rounded-full bg-white hover:scale-105 text-black inline-flex items-center justify-center shrink-0 transition-transform active:scale-95"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-black text-black" />
            ) : (
              <Play className="w-4 h-4 fill-black text-black translate-x-[1px]" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next track"
            className="w-8 h-8 inline-flex items-center justify-center text-[#B3B3B3] hover:text-white transition-colors"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeatMode}
            aria-label={`Repeat mode: ${repeatMode}`}
            className={`relative w-8 h-8 inline-flex items-center justify-center transition-colors ${
              repeatMode !== 'off' ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="w-4 h-4" />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
            {repeatMode !== 'off' && (
              <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[#1ED760]" />
            )}
          </button>
        </div>

        <div className="w-full flex items-center gap-2.5">
          <span className="text-[11px] font-mono-tabular text-[#B3B3B3] w-9 text-right shrink-0">
            {formatDuration(currentTime)}
          </span>
          <div className="flex-1">
            <GlassSlider
              value={currentTime}
              max={safeDuration}
              onChange={onSeek}
              ariaLabel="Bottom bar seek playback position"
            />
          </div>
          <span className="text-[11px] font-mono-tabular text-[#B3B3B3] w-9 shrink-0">
            {formatDuration(safeDuration)}
          </span>
        </div>
      </div>

      {/* Right: Queue label, Speed, Volume, Expand Fullscreen */}
      <div className="col-span-4 flex items-center justify-end gap-2.5">
        <span className="hidden xl:inline text-[11px] text-[#B3B3B3] truncate max-w-[130px]">
          {queueSource}
        </span>

        <button
          type="button"
          onClick={onCyclePlaybackSpeed}
          aria-label={`Playback speed ${playbackSpeed}x`}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-mono-tabular bg-[#282828] hover:bg-[#333333] text-[#B3B3B3] hover:text-white transition-colors whitespace-nowrap shrink-0"
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>{playbackSpeed}x</span>
        </button>

        <div className="flex items-center gap-1.5 w-28">
          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="text-[#B3B3B3] hover:text-white p-1 shrink-0"
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="w-4 h-4 text-[#ED3B4C]" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={isMuted ? 0 : Math.round(volume * 100)}
            aria-label="Desktop bar volume"
            onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
            className="w-full accent-[#1ED760] h-1 bg-white/20 rounded-lg cursor-pointer"
          />
        </div>

        <GlassIconButton
          size="sm"
          label="Open Now Playing View"
          onClick={onOpenFullScreen}
        >
          <Maximize2 className="w-4 h-4" />
        </GlassIconButton>
      </div>
    </footer>
  );
};

/**
 * Spotify Mobile Floating Mini-Player matching the Home mockup:
 * Rounded #282828 bar with 40x40 square cover, title, clickable artist,
 * device/radio button, green check_circle save button, Play/Pause, and crisp 2px bottom progress line.
 */
export const FloatingMiniPlayer: React.FC<{
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isLiked: boolean;
  isOfflineDownloaded?: boolean;
  isDownloadingOffline?: boolean;
  onToggleOfflineDownload?: (track: Track) => void;
  isRadioMode?: boolean;
  isStartingRadio?: boolean;
  onStartSongRadio?: () => void;
  onSelectArtist?: (artistName: string) => void;
  onOpenFullScreen: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onToggleLike: (id: string) => void;
}> = ({
  track,
  isPlaying,
  currentTime,
  duration,
  isLiked,
  isRadioMode = false,
  onStartSongRadio,
  onSelectArtist,
  onOpenFullScreen,
  onTogglePlayPause,
  onToggleLike,
}) => {
  if (!track) return null;
  const safeDuration = duration > 0 ? duration : track.durationSeconds;
  const progressPct = Math.min(100, Math.max(0, (currentTime / Math.max(1, safeDuration)) * 100));

  return (
    <div
      role="region"
      aria-label="Mini Player"
      className="mx-2 mb-1.5 rounded-lg bg-[#282828] shadow-lg overflow-hidden"
    >
      <div className="h-14 px-2.5 flex items-center justify-between gap-2.5">
        <div
          onClick={onOpenFullScreen}
          className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
        >
          <ArtworkImage
            src={track.artworkUrl}
            title={track.title}
            artist={track.artist}
            ambientColors={track.ambientColors}
            className="w-10 h-10 rounded flex-shrink-0"
          />
          <div className="min-w-0 flex-1">
            <button
              type="button"
              aria-label={`Open Now Playing for ${track.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onOpenFullScreen();
              }}
              className="block text-left text-xs font-semibold text-white truncate w-full"
            >
              {track.title}
            </button>
            <div className="text-[11px] text-[#B3B3B3] truncate">
              {onSelectArtist ? (
                <ClickableArtistNames
                  artistCredit={track.artist}
                  onSelectArtist={onSelectArtist}
                  className="text-[11px] text-[#B3B3B3] truncate"
                />
              ) : (
                track.artist
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            type="button"
            aria-label="Connect to a device or start radio"
            onClick={() => (onStartSongRadio ? onStartSongRadio() : onOpenFullScreen())}
            className={`w-9 h-9 flex items-center justify-center rounded-full transition-colors ${
              isRadioMode ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
          >
            <Speaker className="w-5 h-5" />
          </button>

          <button
            type="button"
            aria-label={isLiked ? `Remove ${track.title} from Liked Songs` : `Save ${track.title} to Liked Songs`}
            onClick={() => onToggleLike(track.id)}
            className={`w-9 h-9 flex items-center justify-center rounded-full transition-colors ${
              isLiked ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
          >
            {isLiked ? (
              <CheckCircle2 className="w-5 h-5 fill-[#1ED760] text-black" />
            ) : (
              <PlusCircle className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            onClick={onTogglePlayPause}
            className="w-9 h-9 flex items-center justify-center rounded-full text-white hover:bg-white/10 transition-colors"
          >
            {isPlaying ? (
              <Pause className="w-6 h-6 fill-white text-white" />
            ) : (
              <Play className="w-6 h-6 fill-white text-white translate-x-[1px]" />
            )}
          </button>
        </div>
      </div>

      {/* Thin Spotify Progress Line at Bottom */}
      <div className="w-full h-[2px] bg-white/20">
        <div
          className="h-full bg-white transition-[width] duration-150"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
};

export const NowPlayingCanvas: React.FC<NowPlayingProps> = (props) => {
  const {
    currentTrack,
    queue,
    currentIndex,
    queueSource,
    manualQueue = [],
    contextQueue = [],
    autoplayQueue = [],
    contextSourceLabel,
    autoplayEnabled = true,
    isReplenishingAutoplay = false,
    onToggleAutoplay,
    onSelectTierItem,
    onMoveTierItem,
    onRemoveTierItem,
    onClearManualQueue,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    isMuted,
    playbackSpeed,
    shuffle,
    repeatMode,
    isLiked,
    isOfflineDownloaded = false,
    isDownloadingOffline = false,
    onToggleOfflineDownload,
    onSelectArtist,
    reduceMotion,
    audioStatusNote,
    lyricsLoading,
    lyricsResult,
    onRetryLyrics,
    isFullScreenOpen,
    onOpenFullScreen,
    onCloseFullScreen,
    onTogglePlayPause,
    onPrevious,
    onNext,
    onSeek,
    onVolumeChange,
    onToggleMute,
    onCyclePlaybackSpeed,
    onToggleShuffle,
    onCycleRepeatMode,
    onToggleLike,
    onSelectQueueIndex,
    onMoveQueueItem,
    onRemoveQueueItem,
    onClearQueue,
    onRestoreDefaultQueue,
    isRadioMode,
    isStartingRadio,
    onStartSongRadio,
  } = props;

  const totalTwoTierUpcoming =
    manualQueue.length +
    contextQueue.length +
    (autoplayEnabled || isRadioMode ? autoplayQueue.length : 0);

  const [rightPanelTab, setRightPanelTab] = useState<'lyrics' | 'upnext' | 'related'>('lyrics');
  const [isMobileLyricsExpanded, setIsMobileLyricsExpanded] = useState(false);
  const [isMobileQueueOpen, setIsMobileQueueOpen] = useState(false);
  const [showMoreOptionsMenu, setShowMoreOptionsMenu] = useState(false);
  const [showDevicesMenu, setShowDevicesMenu] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const activeFullLyricRef = useRef<HTMLButtonElement | null>(null);

  const syncedLines =
    lyricsResult?.status === 'synced' ? lyricsResult.syncedLines : [];
  const activeLyricIdx =
    syncedLines.length > 0 ? getActiveLyricIndex(syncedLines, currentTime) : -1;

  const plainLines = useMemo(() => {
    if (lyricsResult?.status === 'plain' && lyricsResult.plainText) {
      return lyricsResult.plainText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    }
    return [];
  }, [lyricsResult]);

  const upcomingEntries = useMemo(
    () =>
      queue
        .map((track, idx) => ({ track, idx }))
        .filter((entry) => entry.idx > currentIndex),
    [queue, currentIndex]
  );

  const relatedEntries = useMemo(() => {
    if (!currentTrack) return [];
    const primaryArtistToken = currentTrack.artist.split(',')[0].trim().toLowerCase();
    const sorted = [...upcomingEntries].sort((a, b) => {
      const aSameArtist = a.track.artist.toLowerCase().includes(primaryArtistToken) ? 1 : 0;
      const bSameArtist = b.track.artist.toLowerCase().includes(primaryArtistToken) ? 1 : 0;
      return bSameArtist - aSameArtist;
    });
    return sorted.slice(0, 8);
  }, [currentTrack, upcomingEntries]);

  useEffect(() => {
    if (activeLyricIdx < 0) return;
    if ((isFullScreenOpen || isMobileLyricsExpanded) && activeFullLyricRef.current) {
      activeFullLyricRef.current.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    }
  }, [activeLyricIdx, isFullScreenOpen, isMobileLyricsExpanded, reduceMotion]);

  useEffect(() => {
    if (!isFullScreenOpen) {
      setShowMoreOptionsMenu(false);
      setShowDevicesMenu(false);
      setIsMobileLyricsExpanded(false);
      setIsMobileQueueOpen(false);
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (showMoreOptionsMenu) {
        event.stopImmediatePropagation();
        setShowMoreOptionsMenu(false);
      } else if (showDevicesMenu) {
        event.stopImmediatePropagation();
        setShowDevicesMenu(false);
      } else if (isMobileLyricsExpanded) {
        event.stopImmediatePropagation();
        setIsMobileLyricsExpanded(false);
      } else if (isMobileQueueOpen) {
        event.stopImmediatePropagation();
        setIsMobileQueueOpen(false);
      } else {
        event.stopImmediatePropagation();
        onCloseFullScreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [
    isFullScreenOpen,
    showMoreOptionsMenu,
    showDevicesMenu,
    isMobileLyricsExpanded,
    isMobileQueueOpen,
    onCloseFullScreen,
  ]);

  if (!currentTrack) {
    return (
      <aside className="hidden lg:flex lg:sticky lg:top-20 rounded-xl p-6 bg-[#181818] border border-[#282828] flex-col items-center justify-center text-center">
        <p className="font-display text-base font-bold text-white mb-1">
          No Track Active
        </p>
        <p className="text-xs text-[#B3B3B3] mb-4">
          Select a song from Home, Search, or Your Library.
        </p>
        <button
          type="button"
          onClick={onRestoreDefaultQueue}
          className="px-5 py-2 rounded-full text-xs font-bold bg-[#1ED760] hover:bg-[#1FDF64] text-black transition-colors"
        >
          Load Queue
        </button>
      </aside>
    );
  }

  const safeDuration = duration > 0 ? duration : currentTrack.durationSeconds;

  let previewPrimaryLine = 'Tap to open full lyrics view';
  let previewSecondaryLine = `${currentTrack.title} — ${currentTrack.artist}`;
  if (lyricsLoading) {
    previewPrimaryLine = 'Synchronizing lyrics...';
    previewSecondaryLine = `${currentTrack.title} · ${currentTrack.artist}`;
  } else if (syncedLines.length > 0) {
    const idx = activeLyricIdx >= 0 ? activeLyricIdx : 0;
    previewPrimaryLine = syncedLines[idx]?.text || previewPrimaryLine;
    previewSecondaryLine =
      syncedLines[idx + 1]?.text ||
      syncedLines[0]?.text ||
      currentTrack.artist;
  } else if (plainLines.length > 0) {
    const approxIdx = Math.min(
      plainLines.length - 1,
      Math.floor((currentTime / Math.max(1, safeDuration)) * plainLines.length)
    );
    previewPrimaryLine = plainLines[approxIdx] || plainLines[0];
    previewSecondaryLine = plainLines[approxIdx + 1] || plainLines[1] || currentTrack.artist;
  }

  const handleShareTrack = () => {
    const shareText = `${currentTrack.title} — ${currentTrack.artist}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
    setCopiedShareLink(true);
    setTimeout(() => setCopiedShareLink(false), 2200);
  };

  const renderFullLyricsList = () => {
    if (lyricsLoading) {
      return (
        <div className="py-10 text-center space-y-2">
          <RefreshCw className="w-5 h-5 text-white animate-spin mx-auto" />
          <p className="text-xs text-white/80">Loading lyrics...</p>
        </div>
      );
    }

    if (lyricsResult?.status === 'rate_limited' || lyricsResult?.status === 'error') {
      return (
        <div className="py-8 text-center space-y-3 px-3">
          <p className="text-xs text-white/80">
            {lyricsResult.errorMessage || 'Lyrics lookup temporarily unavailable.'}
          </p>
          <button
            type="button"
            onClick={onRetryLyrics}
            className="px-4 py-1.5 rounded-full text-xs font-bold bg-white text-black"
          >
            Retry Lyrics
          </button>
        </div>
      );
    }

    if (lyricsResult?.status === 'synced' && syncedLines.length > 0) {
      return (
        <div className="space-y-2.5 py-1">
          {syncedLines.map((line, i) => {
            const isActive = i === activeLyricIdx;
            return (
              <button
                key={`${line.time}-${i}`}
                ref={isActive ? activeFullLyricRef : null}
                type="button"
                onClick={() => onSeek(line.time)}
                className={`w-full text-left px-3 py-2 rounded-lg transition-all duration-200 ${
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                <span className="font-display text-base font-bold leading-snug block">
                  {line.text}
                </span>
              </button>
            );
          })}
        </div>
      );
    }

    if (plainLines.length > 0) {
      return (
        <div className="space-y-2.5 py-2 px-1">
          {plainLines.map((line, idx) => (
            <p key={idx} className="font-display text-base font-bold text-white/90 leading-snug">
              {line}
            </p>
          ))}
        </div>
      );
    }

    return (
      <div className="py-8 text-center space-y-1.5 px-3">
        <Mic2 className="w-5 h-5 text-white/60 mx-auto" />
        <p className="text-sm font-bold text-white">
          Lyrics aren&apos;t available for &ldquo;{currentTrack.title}&rdquo; yet
        </p>
        <p className="text-xs text-white/70">
          Switch to Queue to see what&apos;s coming up next.
        </p>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Right Now Playing Panel (Spotify Dark Surface) */}
      <aside className="hidden lg:flex lg:sticky lg:top-20 rounded-xl p-4 bg-[#181818] border border-[#282828] flex-col gap-4 min-w-0">
        {/* Panel Top Header */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#B3B3B3] block">
              Playing from playlist
            </span>
            <span className="text-xs font-bold text-white truncate block">
              {queueSource}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenFullScreen}
              aria-label="Open Full-Screen Now Playing"
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-[#B3B3B3] hover:text-white hover:bg-white/10 transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Square Album Art */}
        <div
          onClick={onOpenFullScreen}
          className="w-full aspect-square rounded-lg overflow-hidden shadow-[0_12px_32px_rgba(0,0,0,0.6)] bg-[#282828] cursor-pointer"
        >
          <ArtworkImage
            src={currentTrack.artworkUrl}
            title={currentTrack.title}
            artist={currentTrack.artist}
            ambientColors={currentTrack.ambientColors}
            className="w-full h-full"
          />
        </div>

        {/* Track Title, Clickable Artist, Green Checkmark */}
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-xl font-bold text-white tracking-tight truncate">
              {currentTrack.title}
            </h2>
            <div className="text-sm text-[#B3B3B3] truncate mt-0.5">
              {onSelectArtist ? (
                <ClickableArtistNames
                  artistCredit={currentTrack.artist}
                  onSelectArtist={onSelectArtist}
                  className="text-sm text-[#B3B3B3] truncate"
                />
              ) : (
                currentTrack.artist
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onToggleLike(currentTrack.id)}
            aria-label={isLiked ? 'Saved to Liked Songs' : 'Add to Liked Songs'}
            className={`w-9 h-9 rounded-full inline-flex items-center justify-center flex-shrink-0 transition-colors ${
              isLiked ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
          >
            {isLiked ? (
              <CheckCircle2 className="w-6 h-6 fill-[#1ED760] text-black" />
            ) : (
              <PlusCircle className="w-6 h-6" />
            )}
          </button>
        </div>

        {/* Progress Scrubber */}
        <div className="flex flex-col gap-1">
          <SpotifyScrubber
            value={currentTime}
            max={safeDuration}
            onChange={onSeek}
            ariaLabel="Seek playback position"
          />
          <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#B3B3B3]">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(safeDuration)}</span>
          </div>
        </div>

        {/* Playback Controls */}
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label="Shuffle"
            className={`relative w-9 h-9 inline-flex items-center justify-center transition-colors ${
              shuffle ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
          >
            <Shuffle className="w-5 h-5" />
            {shuffle && (
              <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[#1ED760]" />
            )}
          </button>

          <button
            type="button"
            onClick={onPrevious}
            aria-label="Previous"
            className="w-10 h-10 inline-flex items-center justify-center text-white hover:scale-105 active:scale-90 transition-transform"
          >
            <SkipBack className="w-6 h-6 fill-white" />
          </button>

          <button
            type="button"
            onClick={onTogglePlayPause}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-14 h-14 rounded-full bg-white text-black inline-flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition-transform"
          >
            {isPlaying ? (
              <Pause className="w-7 h-7 fill-black text-black" />
            ) : (
              <Play className="w-7 h-7 fill-black text-black translate-x-[1px]" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next"
            className="w-10 h-10 inline-flex items-center justify-center text-white hover:scale-105 active:scale-90 transition-transform"
          >
            <SkipForward className="w-6 h-6 fill-white" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeatMode}
            aria-label="Repeat"
            className={`relative w-9 h-9 inline-flex items-center justify-center transition-colors ${
              repeatMode !== 'off' ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="w-5 h-5" />
            ) : (
              <Repeat className="w-5 h-5" />
            )}
            {repeatMode !== 'off' && (
              <span className="absolute bottom-0.5 w-1 h-1 rounded-full bg-[#1ED760]" />
            )}
          </button>
        </div>

        {/* Spotify Lyrics Preview Card */}
        <button
          type="button"
          onClick={() => {
            setRightPanelTab('lyrics');
            onOpenFullScreen();
          }}
          className="w-full text-left rounded-xl bg-[#4B2C5E] hover:bg-[#57346D] transition-colors p-4 flex flex-col gap-2"
        >
          <div className="flex items-center justify-between w-full">
            <span className="font-display text-sm font-bold text-white">Lyrics</span>
            <Maximize2 className="w-4 h-4 text-white/80" />
          </div>
          <p className="font-display text-sm font-bold text-white leading-snug line-clamp-2">
            {previewPrimaryLine}
            <br />
            <span className="text-white/80 font-semibold">{previewSecondaryLine}</span>
          </p>
        </button>

        {/* Compact Up Next Preview */}
        <div className="rounded-xl bg-[#282828]/70 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-display text-xs font-bold text-white">
              Next in queue ({totalTwoTierUpcoming || upcomingEntries.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setRightPanelTab('upnext');
                onOpenFullScreen();
              }}
              className="text-xs font-semibold text-[#B3B3B3] hover:text-white"
            >
              Open queue
            </button>
          </div>

          {upcomingEntries.slice(0, 2).map(({ track: upTrack, idx }) => (
            <button
              key={`side-up-${upTrack.id}-${idx}`}
              type="button"
              onClick={() => onSelectQueueIndex(idx)}
              className="w-full flex items-center gap-2.5 p-1.5 -mx-1.5 rounded-lg hover:bg-white/[0.06] text-left transition-colors"
            >
              <ArtworkImage
                src={upTrack.artworkUrl}
                title={upTrack.title}
                artist={upTrack.artist}
                ambientColors={upTrack.ambientColors}
                className="w-9 h-9 rounded shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">{upTrack.title}</p>
                <p className="text-[11px] text-[#B3B3B3] truncate">{upTrack.artist}</p>
              </div>
              <span className="text-[11px] font-mono-tabular text-[#B3B3B3] shrink-0">
                {formatDuration(upTrack.durationSeconds)}
              </span>
            </button>
          ))}
        </div>

        {audioStatusNote && (
          <p className="text-[11px] text-[#1ED760] bg-[#1ED760]/10 border border-[#1ED760]/30 rounded-lg px-2.5 py-1.5 text-center">
            {audioStatusNote}
          </p>
        )}
      </aside>

      {/* Full-Screen Spotify Now Playing View (Matches Spotify UI - Now Playing Reference) */}
      {isFullScreenOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Now Playing"
            className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-gradient-to-b from-[#3A2E5C] via-[#1C1828] to-[#121212] text-white"
          >
          {/* Spotify Now Playing Header */}
          <header className="relative w-full pt-safe px-4 sm:px-6 py-4 flex items-center justify-between max-w-6xl mx-auto shrink-0">
            <button
              type="button"
              aria-label="Collapse player"
              onClick={() => {
                setShowMoreOptionsMenu(false);
                setShowDevicesMenu(false);
                setIsMobileLyricsExpanded(false);
                setIsMobileQueueOpen(false);
                onCloseFullScreen();
              }}
              className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-colors"
            >
              <ChevronDown className="w-7 h-7" />
            </button>

            <div className="flex flex-col items-center text-center min-w-0 px-2">
              <span className="text-[10px] font-medium uppercase tracking-widest text-[#B3B3B3]">
                Playing from playlist
              </span>
              <span className="text-xs font-bold text-white truncate max-w-[220px] sm:max-w-xs">
                {queueSource}
              </span>
            </div>

            <div className="relative">
              <button
                type="button"
                aria-label="More options"
                aria-expanded={showMoreOptionsMenu}
                aria-haspopup="menu"
                onClick={() => {
                  setShowDevicesMenu(false);
                  setShowMoreOptionsMenu((prev) => !prev);
                }}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  showMoreOptionsMenu
                    ? 'bg-white/15 text-white'
                    : 'text-white hover:bg-white/10'
                }`}
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {showMoreOptionsMenu && (
                <div
                  role="menu"
                  aria-label="Track options"
                  className="absolute right-0 mt-2 w-56 rounded-lg bg-[#282828] border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.75)] py-1.5 z-30"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleLike(currentTrack.id);
                      setShowMoreOptionsMenu(false);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-sm text-white hover:bg-white/10 transition-colors"
                  >
                    {isLiked ? (
                      <CheckCircle2 className="w-4 h-4 text-[#1ED760] shrink-0" />
                    ) : (
                      <PlusCircle className="w-4 h-4 text-[#B3B3B3] shrink-0" />
                    )}
                    <span>{isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onStartSongRadio();
                      setShowMoreOptionsMenu(false);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-sm text-white hover:bg-white/10 transition-colors"
                  >
                    <Radio
                      className={`w-4 h-4 shrink-0 ${
                        isRadioMode ? 'text-[#1ED760]' : 'text-[#B3B3B3]'
                      }`}
                    />
                    <span>{isRadioMode ? 'Song Radio Active' : 'Start Song Radio'}</span>
                  </button>

                  {onToggleOfflineDownload && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onToggleOfflineDownload(currentTrack);
                        setShowMoreOptionsMenu(false);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-sm text-white hover:bg-white/10 transition-colors"
                    >
                      <Download
                        className={`w-4 h-4 shrink-0 ${
                          isOfflineDownloaded ? 'text-[#1ED760]' : 'text-[#B3B3B3]'
                        }`}
                      />
                      <span>
                        {isOfflineDownloaded ? 'Remove Offline Copy' : 'Download Offline'}
                      </span>
                    </button>
                  )}

                  {onSelectArtist && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const primaryArtist = currentTrack.artist.split(',')[0].trim();
                        setShowMoreOptionsMenu(false);
                        onCloseFullScreen();
                        onSelectArtist(primaryArtist);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-sm text-white hover:bg-white/10 transition-colors"
                    >
                      <User className="w-4 h-4 text-[#B3B3B3] shrink-0" />
                      <span className="truncate">Go to Artist</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleShareTrack();
                      setShowMoreOptionsMenu(false);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-sm text-white hover:bg-white/10 transition-colors"
                  >
                    <Share2 className="w-4 h-4 text-[#B3B3B3] shrink-0" />
                    <span>{copiedShareLink ? 'Copied Track Link' : 'Share Track'}</span>
                  </button>

                  <div className="my-1 border-t border-white/10" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setRightPanelTab('upnext');
                      setIsMobileQueueOpen(true);
                      setShowMoreOptionsMenu(false);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left text-sm text-white hover:bg-white/10 transition-colors"
                  >
                    <ListMusic className="w-4 h-4 text-[#B3B3B3] shrink-0" />
                    <span>View Queue</span>
                  </button>
                </div>
              )}
            </div>
          </header>

          {/* Main Layout: Exact Mobile Spotify Stack + Balanced 2-Column Desktop Expansion */}
          <div className="flex-1 w-full max-w-6xl mx-auto px-6 pb-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left / Primary Mobile Now Playing Column */}
            <div className="lg:col-span-6 w-full max-w-md mx-auto flex flex-col justify-between gap-6">
              {/* Large Square Album Art */}
              <div className="w-full aspect-square rounded-lg overflow-hidden shadow-[0_16px_40px_rgba(0,0,0,0.65)] bg-[#282828] mt-1">
                <ArtworkImage
                  src={currentTrack.artworkUrl}
                  title={currentTrack.title}
                  artist={currentTrack.artist}
                  ambientColors={currentTrack.ambientColors}
                  className="w-full h-full"
                />
              </div>

              {/* Track Title, Clickable Artist, Liked Checkmark */}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h1 className="font-display text-[28px] leading-[1.25] text-white font-bold tracking-tight truncate">
                    {currentTrack.title}
                  </h1>
                  <div className="text-sm text-[#B3B3B3] truncate mt-0.5">
                    {onSelectArtist ? (
                      <ClickableArtistNames
                        artistCredit={currentTrack.artist}
                        onSelectArtist={(name) => {
                          onCloseFullScreen();
                          onSelectArtist(name);
                        }}
                        className="text-sm text-[#B3B3B3] truncate"
                      />
                    ) : (
                      currentTrack.artist
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={isLiked ? 'Saved to Liked Songs' : 'Add to Liked Songs'}
                  onClick={() => onToggleLike(currentTrack.id)}
                  className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                    isLiked ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
                  }`}
                >
                  {isLiked ? (
                    <CheckCircle2 className="w-7 h-7 fill-[#1ED760] text-black" />
                  ) : (
                    <PlusCircle className="w-7 h-7" />
                  )}
                </button>
              </div>

              {/* Spotify Progress Scrubber */}
              <div className="flex flex-col gap-1.5">
                <SpotifyScrubber
                  value={currentTime}
                  max={safeDuration}
                  onChange={onSeek}
                  ariaLabel="Full-screen seek playback position"
                />
                <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#B3B3B3]">
                  <span>{formatDuration(currentTime)}</span>
                  <span>{formatDuration(safeDuration)}</span>
                </div>
              </div>

              {/* Spotify Playback Controls */}
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  aria-label="Shuffle"
                  onClick={onToggleShuffle}
                  className={`relative w-10 h-10 flex items-center justify-center transition-colors ${
                    shuffle ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
                  }`}
                >
                  <Shuffle className="w-6 h-6" />
                  {shuffle && (
                    <span className="absolute bottom-1 w-1 h-1 rounded-full bg-[#1ED760]" />
                  )}
                </button>

                <button
                  type="button"
                  aria-label="Previous"
                  onClick={onPrevious}
                  className="w-12 h-12 flex items-center justify-center text-white active:scale-90 transition-transform"
                >
                  <SkipBack className="w-8 h-8 fill-white" />
                </button>

                <button
                  type="button"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  onClick={onTogglePlayPause}
                  className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center shadow-lg hover:scale-[1.03] active:scale-95 transition-transform"
                >
                  {isPlaying ? (
                    <Pause className="w-8 h-8 fill-black text-black" />
                  ) : (
                    <Play className="w-8 h-8 fill-black text-black translate-x-[2px]" />
                  )}
                </button>

                <button
                  type="button"
                  aria-label="Next"
                  onClick={onNext}
                  className="w-12 h-12 flex items-center justify-center text-white active:scale-90 transition-transform"
                >
                  <SkipForward className="w-8 h-8 fill-white" />
                </button>

                <button
                  type="button"
                  aria-label="Repeat"
                  onClick={onCycleRepeatMode}
                  className={`relative w-10 h-10 flex items-center justify-center transition-colors ${
                    repeatMode !== 'off' ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
                  }`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="w-6 h-6" />
                  ) : (
                    <Repeat className="w-6 h-6" />
                  )}
                  {repeatMode !== 'off' && (
                    <span className="absolute bottom-1 w-1 h-1 rounded-full bg-[#1ED760]" />
                  )}
                </button>
              </div>

              {/* Bottom Utility Row */}
              <div className="relative flex items-center justify-between px-1">
                <button
                  type="button"
                  aria-label="Devices"
                  aria-expanded={showDevicesMenu}
                  onClick={() => {
                    setShowMoreOptionsMenu(false);
                    setShowDevicesMenu((prev) => !prev);
                  }}
                  className={`flex items-center gap-1.5 transition-colors ${
                    showDevicesMenu || isRadioMode
                      ? 'text-[#1ED760]'
                      : 'text-[#B3B3B3] hover:text-white'
                  }`}
                >
                  <Speaker className="w-5 h-5" />
                  {isRadioMode && <span className="text-xs font-semibold">Radio On</span>}
                </button>

                <div className="flex items-center gap-5">
                  {onToggleOfflineDownload && (
                    <button
                      type="button"
                      aria-label={isOfflineDownloaded ? 'Downloaded offline' : 'Download offline'}
                      onClick={() => onToggleOfflineDownload(currentTrack)}
                      className={`transition-colors ${
                        isOfflineDownloaded ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
                      }`}
                    >
                      {isDownloadingOffline ? (
                        <RefreshCw className="w-5 h-5 animate-spin text-[#1ED760]" />
                      ) : isOfflineDownloaded ? (
                        <Check className="w-5 h-5" />
                      ) : (
                        <Download className="w-5 h-5" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Share"
                    onClick={handleShareTrack}
                    className="text-[#B3B3B3] hover:text-white transition-colors"
                  >
                    {copiedShareLink ? (
                      <Check className="w-5 h-5 text-[#1ED760]" />
                    ) : (
                      <Share2 className="w-5 h-5" />
                    )}
                  </button>

                  <button
                    type="button"
                    aria-label="Queue"
                    onClick={() => {
                      setShowDevicesMenu(false);
                      setRightPanelTab('upnext');
                      setIsMobileQueueOpen((prev) => !prev);
                    }}
                    className={`transition-colors ${
                      isMobileQueueOpen || rightPanelTab === 'upnext'
                        ? 'text-[#1ED760]'
                        : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    <ListMusic className="w-5 h-5" />
                  </button>
                </div>

                {/* Connect & Playback Output Popover */}
                {showDevicesMenu && (
                  <div
                    role="dialog"
                    aria-label="Playback and output controls"
                    className="absolute left-0 right-0 bottom-10 rounded-xl bg-[#282828] border border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.8)] p-4 z-30 space-y-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-bold uppercase tracking-wider text-[#B3B3B3]">
                        Playback &amp; Output
                      </span>
                      <button
                        type="button"
                        aria-label="Close playback and output controls"
                        onClick={() => setShowDevicesMenu(false)}
                        className="text-[#B3B3B3] hover:text-white p-1"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-lg bg-[#181818] px-3 py-2.5 border border-[#1ED760]/30">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Laptop className="w-4 h-4 text-[#1ED760] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#1ED760] truncate">
                            This Browser · Web Audio
                          </p>
                          <p className="text-[11px] text-[#B3B3B3] truncate">
                            {currentTrack.audioSpec}
                          </p>
                        </div>
                      </div>
                      <span className="w-2 h-2 rounded-full bg-[#1ED760] shrink-0" />
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={onToggleMute}
                        aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                        className="text-[#B3B3B3] hover:text-white shrink-0"
                      >
                        {isMuted || volume === 0 ? (
                          <VolumeX className="w-4 h-4 text-[#ED3B4C]" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={isMuted ? 0 : Math.round(volume * 100)}
                        aria-label="Output volume"
                        onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                        className="flex-1 accent-[#1ED760] h-1 bg-white/20 rounded-lg cursor-pointer"
                      />
                      <span className="text-[11px] font-mono-tabular text-[#B3B3B3] w-8 text-right">
                        {isMuted ? 0 : Math.round(volume * 100)}%
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                      <button
                        type="button"
                        onClick={onCyclePlaybackSpeed}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#181818] text-white hover:bg-white/10 transition-colors"
                      >
                        <Gauge className="w-3.5 h-3.5 text-[#B3B3B3]" />
                        <span>Speed {playbackSpeed}x</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onStartSongRadio();
                          setShowDevicesMenu(false);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                          isRadioMode
                            ? 'bg-[#1ED760] text-black'
                            : 'bg-[#181818] text-white hover:bg-white/10'
                        }`}
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>{isRadioMode ? 'Song Radio On' : 'Start Song Radio'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Spotify Lyrics Preview Card (Mobile Only — Desktop uses the dedicated right panel) */}
              <button
                type="button"
                aria-label="Expand full-screen lyrics"
                onClick={() => {
                  setShowMoreOptionsMenu(false);
                  setShowDevicesMenu(false);
                  setRightPanelTab('lyrics');
                  setIsMobileLyricsExpanded(true);
                }}
                className="lg:hidden w-full text-left rounded-xl bg-[#4B2C5E] hover:bg-[#57346D] transition-colors p-4 flex flex-col gap-2 cursor-pointer"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-display text-sm font-bold text-white">Lyrics</span>
                  <Maximize2 className="w-4 h-4 text-white/80" />
                </div>
                <p className="font-display text-base font-bold text-white leading-snug">
                  {previewPrimaryLine}
                  <br />
                  <span className="text-white/85">{previewSecondaryLine}</span>
                </p>
              </button>

              {/* Mobile Inline Queue Sheet when Queue button tapped */}
              {isMobileQueueOpen && (
                <div className="lg:hidden rounded-xl bg-[#181818] border border-[#282828] p-4 h-[420px] flex flex-col">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#282828]">
                    <span className="font-display text-sm font-bold text-white">Up Next</span>
                    <button
                      type="button"
                      aria-label="Close Queue"
                      onClick={() => setIsMobileQueueOpen(false)}
                      className="text-[#B3B3B3] hover:text-white p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0">
                    <QueuePanel
                      queue={queue}
                      currentIndex={currentIndex}
                      queueSource={queueSource}
                      currentTrack={currentTrack}
                      manualQueue={manualQueue}
                      contextQueue={contextQueue}
                      autoplayQueue={autoplayQueue}
                      contextSourceLabel={contextSourceLabel}
                      autoplayEnabled={autoplayEnabled}
                      isReplenishingAutoplay={isReplenishingAutoplay}
                      onToggleAutoplay={onToggleAutoplay}
                      onSelectTierItem={onSelectTierItem}
                      onMoveTierItem={onMoveTierItem}
                      onRemoveTierItem={onRemoveTierItem}
                      onClearManualQueue={onClearManualQueue}
                      isPlaying={isPlaying}
                      shuffle={shuffle}
                      repeatMode={repeatMode}
                      reduceMotion={reduceMotion}
                      isRadioMode={isRadioMode}
                      isStartingRadio={isStartingRadio}
                      onStartSongRadio={onStartSongRadio}
                      onSelectArtist={
                        onSelectArtist
                          ? (name) => {
                              onCloseFullScreen();
                              onSelectArtist(name);
                            }
                          : undefined
                      }
                      onSelectQueueIndex={onSelectQueueIndex}
                      onMoveQueueItem={onMoveQueueItem}
                      onRemoveQueueItem={onRemoveQueueItem}
                      onClearQueue={onClearQueue}
                      onToggleShuffle={onToggleShuffle}
                      onCycleRepeatMode={onCycleRepeatMode}
                      onRestoreDefaultQueue={onRestoreDefaultQueue}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Full-Screen Spotify Lyrics Overlay */}
            {isMobileLyricsExpanded && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Full-screen Lyrics"
                className="lg:hidden fixed inset-0 z-[80] flex flex-col bg-[#4B2C5E] text-white"
              >
                <header className="pt-safe px-5 py-4 flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-bold text-white truncate">
                      {currentTrack.title}
                    </p>
                    <p className="text-xs text-white/75 truncate">{currentTrack.artist}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close full-screen lyrics"
                    onClick={() => setIsMobileLyricsExpanded(false)}
                    className="w-10 h-10 rounded-full bg-black/25 hover:bg-black/40 flex items-center justify-center text-white shrink-0 transition-colors"
                  >
                    <Minimize2 className="w-5 h-5" />
                  </button>
                </header>

                <div className="flex-1 overflow-y-auto px-5 py-4">
                  {renderFullLyricsList()}
                </div>

                <footer className="px-6 pt-3 pb-6 pb-safe bg-[#3C224C] border-t border-white/10 space-y-3 shrink-0">
                  <div className="flex flex-col gap-1">
                    <SpotifyScrubber
                      value={currentTime}
                      max={safeDuration}
                      onChange={onSeek}
                      ariaLabel="Lyrics seek playback position"
                    />
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-white/75">
                      <span>{formatDuration(currentTime)}</span>
                      <span>{formatDuration(safeDuration)}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      aria-label={isLiked ? 'Saved to Liked Songs' : 'Add to Liked Songs'}
                      onClick={() => onToggleLike(currentTrack.id)}
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                        isLiked ? 'text-[#1ED760]' : 'text-white/80 hover:text-white'
                      }`}
                    >
                      {isLiked ? (
                        <CheckCircle2 className="w-6 h-6 fill-[#1ED760] text-black" />
                      ) : (
                        <PlusCircle className="w-6 h-6" />
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      onClick={onTogglePlayPause}
                      className="w-14 h-14 rounded-full bg-white text-black flex items-center justify-center shadow-lg active:scale-95 transition-transform"
                    >
                      {isPlaying ? (
                        <Pause className="w-7 h-7 fill-black text-black" />
                      ) : (
                        <Play className="w-7 h-7 fill-black text-black translate-x-[2px]" />
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label="Share"
                      onClick={handleShareTrack}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white/80 hover:text-white transition-colors"
                    >
                      {copiedShareLink ? (
                        <Check className="w-5 h-5 text-[#1ED760]" />
                      ) : (
                        <Share2 className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </footer>
              </div>
            )}

            {/* Desktop Right Column: Synchronized Lyrics, Queue & Related */}
            <div className="hidden lg:flex lg:col-span-6 flex-col rounded-xl bg-[#181818]/90 border border-[#282828] p-5 h-[660px] overflow-hidden">
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-[#282828] shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRightPanelTab('lyrics')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                      rightPanelTab === 'lyrics'
                        ? 'bg-[#1ED760] text-black'
                        : 'bg-[#282828] text-white hover:bg-[#333333]'
                    }`}
                  >
                    Lyrics
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanelTab('upnext')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                      rightPanelTab === 'upnext'
                        ? 'bg-[#1ED760] text-black'
                        : 'bg-[#282828] text-white hover:bg-[#333333]'
                    }`}
                  >
                    Queue ({totalTwoTierUpcoming || upcomingEntries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanelTab('related')}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                      rightPanelTab === 'related'
                        ? 'bg-[#1ED760] text-black'
                        : 'bg-[#282828] text-white hover:bg-[#333333]'
                    }`}
                  >
                    Related
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCyclePlaybackSpeed}
                    className="px-2.5 py-1 rounded-full text-xs font-mono-tabular bg-[#282828] text-[#B3B3B3] hover:text-white"
                  >
                    {playbackSpeed}x
                  </button>
                  <div className="flex items-center gap-1.5 w-24">
                    <button
                      type="button"
                      onClick={onToggleMute}
                      aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                      className="text-[#B3B3B3] hover:text-white"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4 text-[#ED3B4C]" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={isMuted ? 0 : Math.round(volume * 100)}
                      aria-label="Full-screen volume"
                      onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                      className="w-full accent-[#1ED760] h-1 bg-white/20 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-hidden">
                {rightPanelTab === 'lyrics' ? (
                  <div className="h-full rounded-xl bg-[#4B2C5E] p-5 overflow-y-auto">
                    {renderFullLyricsList()}
                  </div>
                ) : rightPanelTab === 'upnext' ? (
                  <QueuePanel
                    queue={queue}
                    currentIndex={currentIndex}
                    queueSource={queueSource}
                    currentTrack={currentTrack}
                    manualQueue={manualQueue}
                    contextQueue={contextQueue}
                    autoplayQueue={autoplayQueue}
                    contextSourceLabel={contextSourceLabel}
                    autoplayEnabled={autoplayEnabled}
                    isReplenishingAutoplay={isReplenishingAutoplay}
                    onToggleAutoplay={onToggleAutoplay}
                    onSelectTierItem={onSelectTierItem}
                    onMoveTierItem={onMoveTierItem}
                    onRemoveTierItem={onRemoveTierItem}
                    onClearManualQueue={onClearManualQueue}
                    isPlaying={isPlaying}
                    shuffle={shuffle}
                    repeatMode={repeatMode}
                    reduceMotion={reduceMotion}
                    isRadioMode={isRadioMode}
                    isStartingRadio={isStartingRadio}
                    onStartSongRadio={onStartSongRadio}
                    onSelectArtist={
                      onSelectArtist
                        ? (name) => {
                            onCloseFullScreen();
                            onSelectArtist(name);
                          }
                        : undefined
                    }
                    onSelectQueueIndex={onSelectQueueIndex}
                    onMoveQueueItem={onMoveQueueItem}
                    onRemoveQueueItem={onRemoveQueueItem}
                    onClearQueue={onClearQueue}
                    onToggleShuffle={onToggleShuffle}
                    onCycleRepeatMode={onCycleRepeatMode}
                    onRestoreDefaultQueue={onRestoreDefaultQueue}
                  />
                ) : (
                  <div className="h-full overflow-y-auto space-y-2 pr-1">
                    {relatedEntries.map(({ track: relTrack, idx }) => (
                      <button
                        key={`rel-${relTrack.id}-${idx}`}
                        type="button"
                        onClick={() => onSelectQueueIndex(idx)}
                        className="w-full p-2 rounded-lg hover:bg-[#282828] flex items-center gap-3 text-left transition-colors group"
                      >
                        <ArtworkImage
                          src={relTrack.artworkUrl}
                          title={relTrack.title}
                          artist={relTrack.artist}
                          ambientColors={relTrack.ambientColors}
                          className="w-11 h-11 rounded shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white group-hover:text-[#1ED760] truncate">
                            {relTrack.title}
                          </p>
                          <p className="text-xs text-[#B3B3B3] truncate">{relTrack.artist}</p>
                        </div>
                        <span className="text-xs font-mono-tabular text-[#B3B3B3] shrink-0">
                          {formatDuration(relTrack.durationSeconds)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {currentTrack.permissions.allowExternalOpen && (
                <div className="pt-3 mt-2 border-t border-[#282828] flex items-center justify-between text-xs text-[#B3B3B3]">
                  <span>{currentTrack.audioSpec}</span>
                  <a
                    href={currentTrack.permalinkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-white hover:underline"
                  >
                    <span>Source</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>,
          document.body
        )}
    </>
  );
};

import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  ListX,
  Shuffle,
  Repeat,
  Repeat1,
  Radio,
  RefreshCw,
  Play,
  GripVertical,
  Sparkles,
} from 'lucide-react';
import { RepeatMode, Track, formatDuration } from '../domain/musicLogic';
import { QueueTier } from '../domain/twoTierQueue';
import { extractTrackVibeProfile } from '../domain/vibeEngine';
import {
  ArtworkImage,
  ClickableArtistNames,
  EqualizerGlyph,
  GlassIconButton,
} from './GlassComponents';

interface DragPayload {
  tier: QueueTier;
  index: number;
}

interface SwipeableQueueRowProps {
  track: Track;
  tier: QueueTier;
  index: number;
  totalInTier: number;
  displayOrder: number;
  isDragging: boolean;
  isDropTarget: boolean;
  onSelectArtist?: (artistName: string) => void;
  onSelect: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  onDragStart: (e: React.DragEvent, payload: DragPayload) => void;
  onDragOver: (e: React.DragEvent, payload: DragPayload) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent, payload: DragPayload) => void;
  onDragEnd: () => void;
}

const SWIPE_REMOVE_THRESHOLD = 76;
const MAX_SWIPE_DISTANCE = 112;

const SwipeableQueueRow: React.FC<SwipeableQueueRowProps> = ({
  track,
  tier,
  index,
  totalInTier,
  displayOrder,
  isDragging,
  isDropTarget,
  onSelectArtist,
  onSelect,
  onMoveUp,
  onMoveDown,
  onRemove,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}) => {
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const pointerStartRef = useRef<{ x: number; y: number; active: boolean; lockedHorizontal: boolean }>({
    x: 0,
    y: 0,
    active: false,
    lockedHorizontal: false,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('[data-drag-handle="true"]')) {
      return;
    }
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      active: true,
      lockedHorizontal: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start.active) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!start.lockedHorizontal) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        start.active = false;
        setIsSwiping(false);
        setSwipeOffset(0);
        return;
      }
      if (dx < -10 && Math.abs(dx) > Math.abs(dy)) {
        start.lockedHorizontal = true;
        setIsSwiping(true);
      } else {
        return;
      }
    }

    const clamped = Math.max(-MAX_SWIPE_DISTANCE, Math.min(0, dx));
    setSwipeOffset(clamped);
  };

  const finishSwipe = () => {
    const start = pointerStartRef.current;
    if (!start.active) return;
    start.active = false;

    if (swipeOffset <= -SWIPE_REMOVE_THRESHOLD) {
      setSwipeOffset(-MAX_SWIPE_DISTANCE);
      setIsSwiping(false);
      onRemove();
      return;
    }

    setIsSwiping(false);
    setSwipeOffset(0);
  };

  const revealRatio = Math.min(1, Math.abs(swipeOffset) / SWIPE_REMOVE_THRESHOLD);

  return (
    <div
      data-testid={`queue-row-${tier}-${index}`}
      draggable
      onDragStart={(e) => onDragStart(e, { tier, index })}
      onDragOver={(e) => onDragOver(e, { tier, index })}
      onDragLeave={onDragLeave}
      onDrop={(e) => onDrop(e, { tier, index })}
      onDragEnd={onDragEnd}
      className={`relative overflow-hidden rounded-lg select-none transition-opacity ${
        isDragging ? 'opacity-40' : 'opacity-100'
      }`}
    >
      {/* Drop indicator bar */}
      {isDropTarget && (
        <div
          aria-hidden="true"
          className="absolute top-0 left-2 right-2 h-0.5 rounded-full bg-[#1ED760] z-20"
        />
      )}

      {/* Swipe-to-Remove Red Backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-end pr-4 rounded-lg bg-gradient-to-l from-[#ED3B4C]/90 via-[#ED3B4C]/55 to-transparent pointer-events-none"
        style={{ opacity: revealRatio }}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
          <Trash2 className="w-3.5 h-3.5" />
          <span>{swipeOffset <= -SWIPE_REMOVE_THRESHOLD ? 'Release to Remove' : 'Remove'}</span>
        </span>
      </div>

      {/* Foreground Draggable + Swipeable Row */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
        style={{
          transform: `translateX(${swipeOffset}px)`,
          transition: isSwiping ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          touchAction: 'pan-y',
        }}
        className="group relative z-10 flex items-center gap-2 p-2 rounded-lg bg-[#181818] hover:bg-[#282828] transition-colors min-w-0"
      >
        {/* Drag Handle */}
        <div
          data-drag-handle="true"
          title="Drag to reorder"
          aria-hidden="true"
          className="flex items-center justify-center w-5 h-8 text-[#727272] group-hover:text-white cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical className="w-3.5 h-3.5" />
        </div>

        {/* Playable Track Info */}
        <button
          type="button"
          onClick={onSelect}
          aria-label={`Play queue item ${track.title}`}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
        >
          <span className="w-4 text-center text-[11px] font-mono-tabular text-[#B3B3B3] group-hover:text-[#1ED760] shrink-0">
            <span className="group-hover:hidden">{displayOrder}</span>
            <Play className="w-3.5 h-3.5 mx-auto hidden group-hover:inline fill-[#1ED760] text-[#1ED760]" />
          </span>
          <ArtworkImage
            src={track.artworkUrl}
            title={track.title}
            artist={track.artist}
            ambientColors={track.ambientColors}
            className="w-9 h-9 rounded shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white group-hover:text-[#1ED760] truncate transition-colors">
              {track.title}
            </p>
            <div className="text-[11px] text-[#B3B3B3] truncate">
              {onSelectArtist ? (
                <ClickableArtistNames
                  artistCredit={track.artist}
                  onSelectArtist={onSelectArtist}
                />
              ) : (
                track.artist
              )}
            </div>
          </div>
        </button>

        {/* Duration + Accessible Reorder & Remove Controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          <span className="hidden sm:inline text-[11px] font-mono-tabular text-[#B3B3B3] mr-1 group-hover:hidden">
            {formatDuration(track.durationSeconds)}
          </span>
          <button
            type="button"
            disabled={index === 0}
            onClick={onMoveUp}
            aria-label={`Move ${track.title} up in ${tier} queue`}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[#B3B3B3] hover:text-white hover:bg-white/[0.08] disabled:opacity-25 disabled:pointer-events-none"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={index === totalInTier - 1}
            onClick={onMoveDown}
            aria-label={`Move ${track.title} down in ${tier} queue`}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[#B3B3B3] hover:text-white hover:bg-white/[0.08] disabled:opacity-25 disabled:pointer-events-none"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${track.title} from queue`}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[#B3B3B3] hover:text-[#ED3B4C] hover:bg-[#ED3B4C]/15"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface QueuePanelProps {
  queue: Track[];
  currentIndex: number;
  queueSource?: string;
  currentTrack?: Track | null;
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
  shuffle: boolean;
  repeatMode: RepeatMode;
  reduceMotion: boolean;
  isRadioMode?: boolean;
  isStartingRadio?: boolean;
  onStartSongRadio?: () => void;
  onSelectArtist?: (artistName: string) => void;
  onSelectQueueIndex: (index: number) => void;
  onMoveQueueItem: (fromIndex: number, toIndex: number) => void;
  onRemoveQueueItem: (index: number) => void;
  onClearQueue: () => void;
  onToggleShuffle: () => void;
  onCycleRepeatMode: () => void;
  onRestoreDefaultQueue: () => void;
}

export const QueuePanel: React.FC<QueuePanelProps> = ({
  queue,
  currentIndex,
  queueSource,
  currentTrack: propCurrentTrack,
  manualQueue: propManualQueue,
  contextQueue: propContextQueue,
  autoplayQueue: propAutoplayQueue,
  contextSourceLabel,
  autoplayEnabled = true,
  isReplenishingAutoplay = false,
  onToggleAutoplay,
  onSelectTierItem,
  onMoveTierItem,
  onRemoveTierItem,
  onClearManualQueue,
  isPlaying,
  shuffle,
  repeatMode,
  reduceMotion,
  isRadioMode = false,
  isStartingRadio = false,
  onStartSongRadio,
  onSelectArtist,
  onSelectQueueIndex,
  onMoveQueueItem,
  onRemoveQueueItem,
  onClearQueue,
  onToggleShuffle,
  onCycleRepeatMode,
  onRestoreDefaultQueue,
}) => {
  const [dragSource, setDragSource] = useState<DragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<DragPayload | null>(null);

  const hasTwoTierProps =
    propManualQueue !== undefined &&
    propContextQueue !== undefined &&
    propAutoplayQueue !== undefined;

  const currentTrack =
    propCurrentTrack !== undefined ? propCurrentTrack : queue[currentIndex] || null;
  const manualQueue = propManualQueue ?? [];
  const contextQueue = propContextQueue ?? [];
  const autoplayQueue = hasTwoTierProps
    ? propAutoplayQueue ?? []
    : queue.slice(Math.max(0, currentIndex + 1));

  const effectiveAutoplayActive = autoplayEnabled || isRadioMode;
  const totalUpcomingCount =
    manualQueue.length +
    contextQueue.length +
    (effectiveAutoplayActive ? autoplayQueue.length : 0);

  const resolvedContextLabel =
    contextSourceLabel && contextSourceLabel.trim()
      ? contextSourceLabel
      : queueSource && queueSource.trim()
      ? queueSource
      : 'Current Playlist';

  const activeVibeLabel = currentTrack
    ? extractTrackVibeProfile(currentTrack).label
    : null;

  const handleSelectItem = (tier: QueueTier, index: number) => {
    if (onSelectTierItem) {
      onSelectTierItem(tier, index);
      return;
    }
    const flatIdx = currentIndex + 1 + index;
    onSelectQueueIndex(flatIdx);
  };

  const handleMoveItem = (
    fromTier: QueueTier,
    fromIndex: number,
    toTier: QueueTier,
    toIndex: number
  ) => {
    if (onMoveTierItem) {
      onMoveTierItem(fromTier, fromIndex, toTier, toIndex);
      return;
    }
    const flatFrom = currentIndex + 1 + fromIndex;
    const flatTo = currentIndex + 1 + toIndex;
    onMoveQueueItem(flatFrom, flatTo);
  };

  const handleRemoveItem = (tier: QueueTier, index: number) => {
    if (onRemoveTierItem) {
      onRemoveTierItem(tier, index);
      return;
    }
    onRemoveQueueItem(currentIndex + 1 + index);
  };

  const handleDragStart = (e: React.DragEvent, payload: DragPayload) => {
    setDragSource(payload);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('application/json', JSON.stringify(payload));
    } catch {
      // Fallback to local drag state
    }
  };

  const handleDragOver = (e: React.DragEvent, target: DragPayload) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (
      !dropTarget ||
      dropTarget.tier !== target.tier ||
      dropTarget.index !== target.index
    ) {
      setDropTarget(target);
    }
  };

  const handleDragLeave = () => {
    setDropTarget(null);
  };

  const handleDrop = (e: React.DragEvent, target: DragPayload) => {
    e.preventDefault();
    let source = dragSource;
    if (!source) {
      try {
        const raw = e.dataTransfer.getData('application/json');
        if (raw) source = JSON.parse(raw) as DragPayload;
      } catch {
        // Ignore parse failures
      }
    }
    if (source) {
      if (source.tier !== target.tier || source.index !== target.index) {
        handleMoveItem(source.tier, source.index, target.tier, target.index);
      }
    }
    setDragSource(null);
    setDropTarget(null);
  };

  const handleDragEnd = () => {
    setDragSource(null);
    setDropTarget(null);
  };

  const handleDropIntoEmptySection = (e: React.DragEvent, targetTier: QueueTier) => {
    e.preventDefault();
    if (!dragSource) return;
    handleMoveItem(dragSource.tier, dragSource.index, targetTier, 0);
    setDragSource(null);
    setDropTarget(null);
  };

  return (
    <div className="flex flex-col h-full min-w-0 overflow-hidden">
      {/* Compact Spotify Queue Header */}
      <div className="pb-3 border-b border-[#282828] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <h3 className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Queue
          </h3>

          <div className="flex items-center gap-1 shrink-0">
            {onStartSongRadio && (
              <button
                type="button"
                onClick={onStartSongRadio}
                disabled={isStartingRadio}
                aria-label="Start Song Radio for current track"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isRadioMode
                    ? 'bg-[#1ED760] text-black'
                    : 'bg-[#282828] hover:bg-[#333333] text-white'
                }`}
              >
                {isStartingRadio ? (
                  <RefreshCw className={`w-3.5 h-3.5 animate-spin ${isRadioMode ? 'text-black' : 'text-[#1ED760]'}`} />
                ) : (
                  <Radio className={`w-3.5 h-3.5 ${isRadioMode ? 'text-black' : 'text-[#1ED760]'}`} />
                )}
                <span>Radio</span>
              </button>
            )}

            <GlassIconButton
              size="sm"
              label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
              active={shuffle}
              onClick={onToggleShuffle}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </GlassIconButton>

            <GlassIconButton
              size="sm"
              label={`Repeat mode: ${repeatMode}`}
              active={repeatMode !== 'off'}
              onClick={onCycleRepeatMode}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-3.5 h-3.5" />
              ) : (
                <Repeat className="w-3.5 h-3.5" />
              )}
            </GlassIconButton>

            {totalUpcomingCount > 0 && (
              <button
                type="button"
                onClick={onClearQueue}
                aria-label="Clear all upcoming tracks"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-[#B3B3B3] hover:text-white hover:bg-[#282828] transition-colors whitespace-nowrap shrink-0"
              >
                <ListX className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-[#B3B3B3] min-w-0">
          <span className="truncate">
            Drag handle to reorder · Swipe left to remove
          </span>
          <span className="font-mono-tabular text-white whitespace-nowrap shrink-0">
            {totalUpcomingCount} up next
          </span>
        </div>
      </div>

      {!currentTrack && totalUpcomingCount === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-12 px-4">
          <p className="text-sm font-medium text-white mb-1">
            Your playback queue is empty
          </p>
          <p className="text-xs text-[#B3B3B3] mb-4 max-w-xs">
            Select any track from Home, Search, or Your Library, or restore the default session.
          </p>
          <button
            type="button"
            onClick={onRestoreDefaultQueue}
            className="px-4 py-2 rounded-full text-xs font-bold bg-[#1ED760] hover:bg-[#1FDF64] text-black whitespace-nowrap shrink-0 transition-colors"
          >
            Restore Queue
          </button>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto pr-1 space-y-5 pt-3 min-h-0">
          {/* 1. NOW PLAYING SECTION */}
          {currentTrack && (
            <section aria-label="Now Playing" className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h4 className="text-xs font-bold tracking-wide uppercase text-[#B3B3B3]">
                  Now Playing
                </h4>
              </div>
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#282828] border border-[#1ED760]/30 min-w-0">
                <ArtworkImage
                  src={currentTrack.artworkUrl}
                  title={currentTrack.title}
                  artist={currentTrack.artist}
                  ambientColors={currentTrack.ambientColors}
                  className="w-11 h-11 rounded shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <EqualizerGlyph
                      isPlaying={isPlaying}
                      reduceMotion={reduceMotion}
                    />
                    <p className="text-sm font-semibold text-[#1ED760] truncate">
                      {currentTrack.title}
                    </p>
                  </div>
                  <div className="text-xs text-[#B3B3B3] truncate mt-0.5">
                    {onSelectArtist ? (
                      <ClickableArtistNames
                        artistCredit={currentTrack.artist}
                        onSelectArtist={onSelectArtist}
                      />
                    ) : (
                      currentTrack.artist
                    )}
                  </div>
                </div>
                <span className="text-xs font-mono-tabular text-[#B3B3B3] shrink-0">
                  {formatDuration(currentTrack.durationSeconds)}
                </span>
              </div>
            </section>
          )}

          {/* 2. NEXT IN QUEUE */}
          {(manualQueue.length > 0 || dragSource) && (
            <section
              aria-label="Next in Queue"
              onDragOver={(e) => {
                if (manualQueue.length === 0) e.preventDefault();
              }}
              onDrop={(e) => {
                if (manualQueue.length === 0) handleDropIntoEmptySection(e, 'manual');
              }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between gap-2 px-1 pb-1 border-b border-[#282828]">
                <div className="flex items-center gap-2 min-w-0">
                  <h4 className="text-xs font-bold tracking-wide uppercase text-white truncate">
                    Next in Queue
                  </h4>
                  <span className="text-[11px] font-mono-tabular text-[#B3B3B3] shrink-0">
                    · {manualQueue.length}
                  </span>
                </div>
                {manualQueue.length > 0 && onClearManualQueue && (
                  <button
                    type="button"
                    onClick={onClearManualQueue}
                    className="text-[11px] font-semibold text-[#B3B3B3] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Clear queue
                  </button>
                )}
              </div>

              {manualQueue.length === 0 ? (
                <div className="py-4 px-3 rounded-xl border border-dashed border-[#1ED760]/40 bg-[#1ED760]/[0.05] text-center text-xs text-[#1ED760]">
                  Drop here to play next in manual queue
                </div>
              ) : (
                <div className="space-y-1">
                  {manualQueue.map((item, idx) => (
                    <SwipeableQueueRow
                      key={`manual-${item.id}-${idx}`}
                      track={item}
                      tier="manual"
                      index={idx}
                      totalInTier={manualQueue.length}
                      displayOrder={idx + 1}
                      isDragging={
                        dragSource?.tier === 'manual' && dragSource.index === idx
                      }
                      isDropTarget={
                        dropTarget?.tier === 'manual' && dropTarget.index === idx
                      }
                      onSelectArtist={onSelectArtist}
                      onSelect={() => handleSelectItem('manual', idx)}
                      onMoveUp={() => handleMoveItem('manual', idx, 'manual', idx - 1)}
                      onMoveDown={() => handleMoveItem('manual', idx, 'manual', idx + 1)}
                      onRemove={() => handleRemoveItem('manual', idx)}
                      onDragStart={handleDragStart}
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onDragEnd={handleDragEnd}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 3. NEXT FROM CONTEXT */}
          {contextQueue.length > 0 && (
            <section aria-label={`Next From: ${resolvedContextLabel}`} className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1 pb-1 border-b border-[#282828]">
                <h4 className="text-xs font-bold tracking-wide uppercase text-[#B3B3B3] truncate">
                  Next From: <span className="text-white">{resolvedContextLabel}</span>
                </h4>
                <span className="text-[11px] font-mono-tabular text-[#B3B3B3] shrink-0">
                  {contextQueue.length}
                </span>
              </div>
              <div className="space-y-1">
                {contextQueue.map((item, idx) => (
                  <SwipeableQueueRow
                    key={`context-${item.id}-${idx}`}
                    track={item}
                    tier="context"
                    index={idx}
                    totalInTier={contextQueue.length}
                    displayOrder={manualQueue.length + idx + 1}
                    isDragging={
                      dragSource?.tier === 'context' && dragSource.index === idx
                    }
                    isDropTarget={
                      dropTarget?.tier === 'context' && dropTarget.index === idx
                    }
                    onSelectArtist={onSelectArtist}
                    onSelect={() => handleSelectItem('context', idx)}
                    onMoveUp={() => handleMoveItem('context', idx, 'context', idx - 1)}
                    onMoveDown={() => handleMoveItem('context', idx, 'context', idx + 1)}
                    onRemove={() => handleRemoveItem('context', idx)}
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onDragEnd={handleDragEnd}
                  />
                ))}
              </div>
            </section>
          )}

          {/* 4. NEXT FROM AUTOPLAY */}
          <section aria-label="Next From: Autoplay" className="space-y-2.5 pb-2">
            <div className="flex items-center justify-between gap-3 px-1 pb-2 border-b border-[#282828]">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 text-[#1ED760] shrink-0" />
                  <h4 className="text-xs font-bold tracking-wide uppercase text-white truncate">
                    Next From: Autoplay
                  </h4>
                  {effectiveAutoplayActive && autoplayQueue.length > 0 && (
                    <span className="text-[11px] font-mono-tabular text-[#B3B3B3] shrink-0">
                      · {autoplayQueue.length}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#B3B3B3] truncate mt-0.5">
                  {activeVibeLabel
                    ? `Vibe-matched · ${activeVibeLabel}`
                    : 'Autoplay similar content'}
                </p>
              </div>

              {onToggleAutoplay && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoplayEnabled}
                  aria-label="Autoplay similar content"
                  onClick={() => onToggleAutoplay(!autoplayEnabled)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    autoplayEnabled ? 'bg-[#1ED760]' : 'bg-[#535353]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      autoplayEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              )}
            </div>

            {!effectiveAutoplayActive ? (
              <div className="py-5 px-4 rounded-xl bg-[#181818] border border-[#282828] text-center space-y-1.5">
                <p className="text-xs font-medium text-white">
                  Autoplay similar content is off
                </p>
                <p className="text-[11px] text-[#B3B3B3]">
                  Enable the toggle above for continuous recommendations after your queue finishes.
                </p>
              </div>
            ) : autoplayQueue.length === 0 ? (
              <div className="py-5 px-4 rounded-xl bg-[#181818] border border-[#282828] text-center space-y-2">
                {isReplenishingAutoplay || isStartingRadio ? (
                  <div className="inline-flex items-center gap-2 text-xs text-[#1ED760]">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Fetching related tracks matched to your session…</span>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-[#B3B3B3]">
                      Similar songs will replenish automatically as your queue plays.
                    </p>
                    {onStartSongRadio && (
                      <button
                        type="button"
                        onClick={onStartSongRadio}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#282828] hover:bg-[#333333] text-white transition-colors"
                      >
                        <Radio className="w-3.5 h-3.5 text-[#1ED760]" />
                        <span>Load Related Tracks Now</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                {autoplayQueue.map((item, idx) => (
                  <SwipeableQueueRow
                    key={`autoplay-${item.id}-${idx}`}
                    track={item}
                    tier="autoplay"
                    index={idx}
                    totalInTier={autoplayQueue.length}
                    displayOrder={manualQueue.length + contextQueue.length + idx + 1}
                    isDragging={
                      dragSource?.tier === 'autoplay' && dragSource.index === idx
                    }
                    isDropTarget={
                      dropTarget?.tier === 'autoplay' && dropTarget.index === idx
                    }
                    onSelectArtist={onSelectArtist}
                    onSelect={() => handleSelectItem('autoplay', idx)}
                    onMoveUp={() => handleMoveItem('autoplay', idx, 'autoplay', idx - 1)}
                    onMoveDown={() => handleMoveItem('autoplay', idx, 'autoplay', idx + 1)}
                    onRemove={() => handleRemoveItem('autoplay', idx)}
                    onDragStart={handleDragStart}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onDragEnd={handleDragEnd}
                  />
                ))}
                {isReplenishingAutoplay && (
                  <div className="flex items-center justify-center gap-2 py-2 text-[11px] text-[#1ED760]">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Replenishing more related tracks…</span>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

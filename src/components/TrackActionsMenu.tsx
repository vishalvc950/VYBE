import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  EyeOff,
  Heart,
  ListEnd,
  ListPlus,
  MoreVertical,
  Radio,
  RefreshCw,
  User,
} from 'lucide-react';
import { Track, parseArtistNames } from '../domain/musicLogic';

export interface TrackActionsExtraItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  danger?: boolean;
  onClick: () => void;
}

interface TrackActionsMenuProps {
  track: Track;
  isLiked?: boolean;
  isOffline?: boolean;
  isDownloading?: boolean;
  onToggleLike?: (trackId: string) => void;
  onPlayNext?: (track: Track) => void;
  onAddToQueue?: (track: Track) => void;
  onStartSongRadio?: (track: Track) => void;
  onToggleOfflineDownload?: (track: Track) => void;
  onSelectArtist?: (artistName: string) => void;
  onDislike?: (track: Track) => void;
  extraItems?: TrackActionsExtraItem[];
  className?: string;
}

export const TrackActionsMenu: React.FC<TrackActionsMenuProps> = ({
  track,
  isLiked = false,
  isOffline = false,
  isDownloading = false,
  onToggleLike,
  onPlayNext,
  onAddToQueue,
  onStartSongRadio,
  onToggleOfflineDownload,
  onSelectArtist,
  onDislike,
  extraItems,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const primaryArtist = parseArtistNames(track.artist)[0] || track.artist;

  const updateMenuPosition = () => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 224;
    const estimatedHeight = 320;
    const margin = 10;

    let left = rect.right - menuWidth;
    if (left < margin) {
      left = margin;
    } else if (left + menuWidth > window.innerWidth - margin) {
      left = window.innerWidth - menuWidth - margin;
    }

    const spaceBelow = window.innerHeight - rect.bottom;
    const shouldFlipUp = spaceBelow < estimatedHeight && rect.top > spaceBelow;
    let top = shouldFlipUp
      ? Math.max(margin, rect.top - estimatedHeight - 6)
      : rect.bottom + 6;

    // Refine with actual rendered height once menu mounts
    if (menuRef.current) {
      const realHeight = menuRef.current.offsetHeight;
      if (shouldFlipUp) {
        top = Math.max(margin, rect.top - realHeight - 6);
      } else if (top + realHeight > window.innerHeight - margin) {
        top = Math.max(margin, window.innerHeight - realHeight - margin);
      }
    }

    setCoords({ top, left });
  };

  useEffect(() => {
    if (!isOpen) return;

    updateMenuPosition();
    const rafId = window.requestAnimationFrame(updateMenuPosition);

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (buttonRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    };

    const handleViewportChange = () => {
      setIsOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [isOpen]);

  const handleAction = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsOpen(false);
    fn();
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`More options for ${track.title}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className={`w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1ED760] ${
          isOpen
            ? 'bg-[#282828] text-white'
            : 'text-[#B3B3B3] hover:text-white hover:bg-white/[0.08]'
        } ${className}`}
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Options for ${track.title}`}
            onClick={(e) => e.stopPropagation()}
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-[120] w-56 rounded-xl bg-[#282828] border border-[#3E3E3E] shadow-[0_16px_40px_rgba(0,0,0,0.85)] py-1.5 text-left"
          >
            {/* Compact Track Context Header */}
            <div className="px-3.5 py-2 border-b border-white/[0.08] mb-1">
              <p className="text-xs font-bold text-white truncate">{track.title}</p>
              <p className="text-[11px] text-[#B3B3B3] truncate">{track.artist}</p>
            </div>

            {onToggleLike && (
              <button
                type="button"
                role="menuitem"
                onClick={handleAction(() => onToggleLike(track.id))}
                className="w-full px-3.5 py-2 text-xs font-medium text-white/90 hover:bg-white/[0.08] hover:text-white flex items-center gap-2.5 transition-colors"
              >
                <Heart
                  className={`w-4 h-4 shrink-0 ${
                    isLiked ? 'fill-[#1ED760] text-[#1ED760]' : 'text-[#B3B3B3]'
                  }`}
                />
                <span>{isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}</span>
              </button>
            )}

            {onPlayNext && (
              <button
                type="button"
                role="menuitem"
                onClick={handleAction(() => onPlayNext(track))}
                className="w-full px-3.5 py-2 text-xs font-medium text-white/90 hover:bg-white/[0.08] hover:text-white flex items-center gap-2.5 transition-colors"
              >
                <ListEnd className="w-4 h-4 shrink-0 text-[#1ED760]" />
                <span>Play Next</span>
              </button>
            )}

            {onAddToQueue && (
              <button
                type="button"
                role="menuitem"
                onClick={handleAction(() => onAddToQueue(track))}
                className="w-full px-3.5 py-2 text-xs font-medium text-white/90 hover:bg-white/[0.08] hover:text-white flex items-center gap-2.5 transition-colors"
              >
                <ListPlus className="w-4 h-4 shrink-0 text-[#B3B3B3]" />
                <span>Add to Queue</span>
              </button>
            )}

            {onStartSongRadio && (
              <button
                type="button"
                role="menuitem"
                onClick={handleAction(() => onStartSongRadio(track))}
                className="w-full px-3.5 py-2 text-xs font-medium text-white/90 hover:bg-white/[0.08] hover:text-white flex items-center gap-2.5 transition-colors"
              >
                <Radio className="w-4 h-4 shrink-0 text-[#1ED760]" />
                <span>Start Song Radio</span>
              </button>
            )}

            {onToggleOfflineDownload && (
              <button
                type="button"
                role="menuitem"
                onClick={handleAction(() => onToggleOfflineDownload(track))}
                className="w-full px-3.5 py-2 text-xs font-medium text-white/90 hover:bg-white/[0.08] hover:text-white flex items-center gap-2.5 transition-colors"
              >
                {isDownloading ? (
                  <RefreshCw className="w-4 h-4 shrink-0 animate-spin text-[#1ED760]" />
                ) : isOffline ? (
                  <Check className="w-4 h-4 shrink-0 text-[#1ED760]" />
                ) : (
                  <Download className="w-4 h-4 shrink-0 text-[#B3B3B3]" />
                )}
                <span>
                  {isDownloading
                    ? 'Downloading...'
                    : isOffline
                    ? 'Remove Offline Copy'
                    : 'Download Offline'}
                </span>
              </button>
            )}

            {onSelectArtist && primaryArtist && (
              <button
                type="button"
                role="menuitem"
                onClick={handleAction(() => onSelectArtist(primaryArtist))}
                className="w-full px-3.5 py-2 text-xs font-medium text-white/90 hover:bg-white/[0.08] hover:text-white flex items-center gap-2.5 transition-colors"
              >
                <User className="w-4 h-4 shrink-0 text-[#B3B3B3]" />
                <span className="truncate">Go to {primaryArtist}</span>
              </button>
            )}

            {extraItems &&
              extraItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={handleAction(item.onClick)}
                  className={`w-full px-3.5 py-2 text-xs font-medium flex items-center gap-2.5 transition-colors ${
                    item.danger
                      ? 'text-[#ED3B4C] hover:bg-[#ED3B4C]/10'
                      : 'text-white/90 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </button>
              ))}

            {onDislike && (
              <div className="mt-1 pt-1 border-t border-white/[0.08]">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleAction(() => onDislike(track))}
                  className="w-full px-3.5 py-2 text-xs font-medium text-[#ED3B4C] hover:bg-[#ED3B4C]/10 flex items-center gap-2.5 transition-colors"
                >
                  <EyeOff className="w-4 h-4 shrink-0" />
                  <span>Not Interested / Hide</span>
                </button>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
};

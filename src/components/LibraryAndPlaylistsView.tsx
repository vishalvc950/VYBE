import React, { useRef, useState } from 'react';
import {
  Heart,
  FolderOpen,
  Plus,
  Play,
  Trash2,
  Disc,
  User,
  Clock,
  RefreshCw,
  Check,
  CheckCircle2,
  PlusCircle,
  Music,
  Download,
} from 'lucide-react';
import {
  Playlist,
  SortOption,
  Track,
  formatDuration,
  filterAndSortTracks,
  parseArtistNames,
} from '../domain/musicLogic';
import {
  ArtworkImage,
  ClickableArtistNames,
  EqualizerGlyph,
  GlassIconButton,
  GlassSurface,
} from './GlassComponents';
import { TrackActionsExtraItem, TrackActionsMenu } from './TrackActionsMenu';

interface LibraryAndPlaylistsViewProps {
  allTracks: Track[];
  likedTrackIds: string[];
  offlineTrackIds?: string[];
  downloadingTrackIds?: string[];
  recentlyPlayedIds: string[];
  playlists: Playlist[];
  currentTrackId: string | null;
  isPlaying: boolean;
  reduceMotion: boolean;
  onPlayTrack: (track: Track) => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onToggleOfflineDownload?: (track: Track) => void;
  onSelectArtist?: (artistName: string) => void;
  onCreatePlaylist: (name: string, description: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onImportLocalFiles: (files: FileList) => void;
  onRescanMediaStore: () => void;
}

type LibrarySubTab = 'liked' | 'offline' | 'local' | 'playlists' | 'recent' | 'albums' | 'artists';

export const LibraryAndPlaylistsView: React.FC<LibraryAndPlaylistsViewProps> = ({
  allTracks,
  likedTrackIds,
  offlineTrackIds = [],
  downloadingTrackIds = [],
  recentlyPlayedIds,
  playlists,
  currentTrackId,
  isPlaying,
  reduceMotion,
  onPlayTrack,
  onPlayPlaylist,
  onPlayNext,
  onAddToQueue,
  onToggleLike,
  onToggleOfflineDownload,
  onSelectArtist,
  onCreatePlaylist,
  onDeletePlaylist,
  onAddTrackToPlaylist,
  onRemoveTrackFromPlaylist,
  onImportLocalFiles,
  onRescanMediaStore,
}) => {
  const [subTab, setSubTab] = useState<LibrarySubTab>('liked');
  const [sortBy, setSortBy] = useState<SortOption>('punjabi-first');
  const [filterText, setFilterText] = useState('');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    playlists[0]?.id || null
  );
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const likedTracks = filterAndSortTracks(
    allTracks.filter((t) => likedTrackIds.includes(t.id)),
    filterText,
    'all',
    sortBy
  );

  const offlineTracks = filterAndSortTracks(
    allTracks.filter((t) => offlineTrackIds.includes(t.id)),
    filterText,
    'all',
    sortBy
  );

  const localTracks = filterAndSortTracks(
    allTracks.filter((t) => t.origin === 'local'),
    filterText,
    'all',
    sortBy
  );

  const recentTracks = recentlyPlayedIds
    .map((id) => allTracks.find((t) => t.id === id))
    .filter((t): t is Track => Boolean(t));

  const albumGroups = React.useMemo(() => {
    const map = new Map<
      string,
      { album: string; artist: string; tracks: Track[]; artworkUrl: string; ambientColors: [string, string] }
    >();
    for (const t of allTracks) {
      const existing = map.get(t.album);
      if (existing) {
        existing.tracks.push(t);
      } else {
        map.set(t.album, {
          album: t.album,
          artist: t.artist,
          tracks: [t],
          artworkUrl: t.artworkUrl,
          ambientColors: t.ambientColors,
        });
      }
    }
    return Array.from(map.values());
  }, [allTracks]);

  const artistGroups = React.useMemo(() => {
    const map = new Map<
      string,
      { artist: string; tracks: Track[]; artworkUrl: string; ambientColors: [string, string] }
    >();
    for (const t of allTracks) {
      const primary = parseArtistNames(t.artist)[0] || t.artist;
      const existing = map.get(primary);
      if (existing) {
        existing.tracks.push(t);
      } else {
        map.set(primary, {
          artist: primary,
          tracks: [t],
          artworkUrl: t.artworkUrl,
          ambientColors: t.ambientColors,
        });
      }
    }
    return Array.from(map.values());
  }, [allTracks]);

  const handleCreatePlaylistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlaylistName.trim();
    if (!trimmed) {
      setPlaylistError('Please enter a playlist name before creating.');
      return;
    }
    setPlaylistError(null);
    onCreatePlaylist(trimmed, newPlaylistDesc.trim() || 'Custom curated session.');
    setNewPlaylistName('');
    setNewPlaylistDesc('');
  };

  const handleTriggerMediaStoreScan = () => {
    onRescanMediaStore();
    setScanMessage('MediaStore index refreshed · Verified local audio files without duplicates.');
    setTimeout(() => setScanMessage(null), 4000);
  };

  const renderTrackRow = (track: Track, extraMenuItems?: TrackActionsExtraItem[]) => {
    const isActive = currentTrackId === track.id;
    const isLiked = likedTrackIds.includes(track.id);
    const isOffline = offlineTrackIds.includes(track.id);
    const isDownloading = downloadingTrackIds.includes(track.id);

    return (
      <div
        key={track.id}
        className={`group h-16 px-2.5 sm:px-3 rounded-lg flex items-center justify-between gap-2.5 sm:gap-3 transition-colors ${
          isActive ? 'bg-[#282828]' : 'hover:bg-[#282828]/70'
        }`}
      >
        <button
          type="button"
          onClick={() => onPlayTrack(track)}
          aria-label={`Play ${track.title} by ${track.artist}`}
          className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left"
        >
          <ArtworkImage
            src={track.artworkUrl}
            title={track.title}
            artist={track.artist}
            ambientColors={track.ambientColors}
            className="w-11 h-11 sm:w-12 sm:h-12 rounded shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              {isActive && (
                <EqualizerGlyph isPlaying={isPlaying} reduceMotion={reduceMotion} />
              )}
              <p
                className={`text-sm font-semibold truncate ${
                  isActive ? 'text-[#1ED760]' : 'text-white'
                }`}
              >
                {track.title}
              </p>
              {isOffline && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono-tabular font-semibold bg-[#1ED760]/15 text-[#1ED760] shrink-0">
                  OFFLINE
                </span>
              )}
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
              <span className="hidden sm:inline">
                {' '}
                · {track.album}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <span className="hidden sm:inline text-xs font-mono-tabular text-[#B3B3B3] mr-1">
            {formatDuration(track.durationSeconds)}
          </span>

          <GlassIconButton
            size="sm"
            label={isLiked ? `Remove ${track.title} from Liked` : `Add ${track.title} to Liked`}
            active={isLiked}
            onClick={() => onToggleLike(track.id)}
            className="hidden sm:inline-flex"
          >
            {isLiked ? (
              <CheckCircle2 className="w-4 h-4 text-[#1ED760] fill-[#1ED760]/20" />
            ) : (
              <PlusCircle className="w-4 h-4" />
            )}
          </GlassIconButton>

          <TrackActionsMenu
            track={track}
            isLiked={isLiked}
            isOffline={isOffline}
            isDownloading={isDownloading}
            onToggleLike={onToggleLike}
            onPlayNext={onPlayNext}
            onAddToQueue={onAddToQueue}
            onToggleOfflineDownload={onToggleOfflineDownload}
            onSelectArtist={onSelectArtist}
            extraItems={extraMenuItems}
          />
        </div>
      </div>
    );
  };

  const activePlaylist =
    playlists.find((p) => p.id === selectedPlaylistId) || playlists[0] || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Your Library
          </h1>
          <p className="text-sm text-[#B3B3B3]">
            Liked songs, playlists, offline downloads, and local audio files
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportLocalFiles(e.target.files);
                setSubTab('local');
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold bg-[#1ED760] hover:bg-[#1FDF64] text-black transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Import Local Audio</span>
          </button>
        </div>
      </div>

      {/* Category Filter Chips & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Library sections"
          className="flex flex-wrap items-center gap-2"
        >
          {(
            [
              { id: 'liked', label: `Liked Songs (${likedTrackIds.length})` },
              { id: 'offline', label: `Offline (${offlineTracks.length})` },
              { id: 'local', label: `Local Files (${localTracks.length})` },
              { id: 'playlists', label: `Playlists (${playlists.length})` },
              { id: 'recent', label: `History (${recentTracks.length})` },
              { id: 'albums', label: `Albums (${albumGroups.length})` },
              { id: 'artists', label: `Artists (${artistGroups.length})` },
            ] as Array<{ id: LibrarySubTab; label: string }>
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`h-8 px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1ED760] text-black'
                    : 'bg-[#282828] text-white hover:bg-[#333333]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {(subTab === 'liked' || subTab === 'offline' || subTab === 'local') && (
          <div className="flex items-center gap-2">
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter library..."
              aria-label="Filter library tracks"
              className="h-9 px-3.5 rounded-full bg-[#282828] border border-transparent focus:border-[#535353] text-xs text-white placeholder-[#B3B3B3] focus:outline-none"
            />
            <select
              aria-label="Sort library tracks by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-9 px-3 rounded-full bg-[#282828] border border-transparent text-xs text-white focus:outline-none"
            >
              <option value="punjabi-first">Sort: Recommended</option>
              <option value="title">Sort: Title</option>
              <option value="artist">Sort: Artist</option>
              <option value="duration">Sort: Duration</option>
            </select>
          </div>
        )}
      </div>

      {/* Sub-tab Content */}
      {subTab === 'liked' && (
        <GlassSurface level={1} className="rounded-xl p-4 space-y-1.5">
          {likedTracks.length === 0 ? (
            <div className="py-12 text-center">
              <Heart className="w-8 h-8 text-[#B3B3B3] mx-auto mb-2 opacity-60" />
              <p className="text-sm font-semibold text-white">No Liked Songs Yet</p>
              <p className="text-xs text-[#B3B3B3] mt-1">
                Tap the save icon on any song to keep it in your Liked Songs.
              </p>
            </div>
          ) : (
            likedTracks.map((t) => renderTrackRow(t))
          )}
        </GlassSurface>
      )}

      {subTab === 'offline' && (
        <GlassSurface level={1} className="rounded-xl p-4 space-y-1.5">
          {offlineTracks.length === 0 ? (
            <div className="py-12 text-center">
              <Download className="w-8 h-8 text-[#B3B3B3] mx-auto mb-2 opacity-60" />
              <p className="text-sm font-semibold text-white">No Offline Downloads Yet</p>
              <p className="text-xs text-[#B3B3B3] mt-1">
                Save songs for offline playback from any track menu or Now Playing.
              </p>
            </div>
          ) : (
            offlineTracks.map((t) => renderTrackRow(t))
          )}
        </GlassSurface>
      )}

      {subTab === 'local' && (
        <div className="space-y-4">
          <GlassSurface level={2} className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Local Audio Files
              </h3>
              <p className="text-xs text-[#B3B3B3] mt-0.5">
                Import .mp3, .flac, .wav, or .ogg audio directly from your device for offline playback.
              </p>
              {scanMessage && (
                <p className="text-xs text-[#1ED760] mt-1.5 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  <span>{scanMessage}</span>
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleTriggerMediaStoreScan}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#282828] hover:bg-[#333333] text-white whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#1ED760]" />
                <span>Rescan</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold bg-[#1ED760] hover:bg-[#1FDF64] text-black whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Select Files</span>
              </button>
            </div>
          </GlassSurface>

          <GlassSurface level={1} className="rounded-xl p-4 space-y-1.5">
            {localTracks.length === 0 ? (
              <div className="py-12 text-center">
                <Music className="w-8 h-8 text-[#B3B3B3] mx-auto mb-2 opacity-60" />
                <p className="text-sm font-semibold text-white">No Local Audio Found</p>
                <p className="text-xs text-[#B3B3B3] mt-1">
                  Import audio files from your device to listen offline.
                </p>
              </div>
            ) : (
              localTracks.map((t) => renderTrackRow(t))
            )}
          </GlassSurface>
        </div>
      )}

      {subTab === 'playlists' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Create Playlist Form + Playlist Cards */}
          <div className="lg:col-span-5 space-y-4">
            <GlassSurface level={2} className="rounded-xl p-4">
              <h3 className="font-display text-sm font-semibold text-white mb-3">
                Create New Playlist
              </h3>
              <form onSubmit={handleCreatePlaylistSubmit} className="space-y-3" noValidate>
                <div>
                  <label htmlFor="playlist-name-input" className="block text-xs text-[#B3B3B3] mb-1">
                    Playlist Title
                  </label>
                  <input
                    id="playlist-name-input"
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => {
                      setNewPlaylistName(e.target.value);
                      if (playlistError) setPlaylistError(null);
                    }}
                    placeholder="e.g., Late Night Chill"
                    className="w-full h-10 px-3.5 rounded-lg bg-[#282828] border border-transparent focus:border-[#535353] text-xs text-white placeholder-[#727272] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="playlist-desc-input" className="block text-xs text-[#B3B3B3] mb-1">
                    Description (Optional)
                  </label>
                  <input
                    id="playlist-desc-input"
                    type="text"
                    value={newPlaylistDesc}
                    onChange={(e) => setNewPlaylistDesc(e.target.value)}
                    placeholder="Mood, notes, or vibe..."
                    className="w-full h-10 px-3.5 rounded-lg bg-[#282828] border border-transparent focus:border-[#535353] text-xs text-white placeholder-[#727272] focus:outline-none"
                  />
                </div>
                {playlistError && (
                  <p role="alert" className="text-xs text-[#ED3B4C]">
                    {playlistError}
                  </p>
                )}
                <button
                  type="submit"
                  className="w-full h-10 rounded-full text-xs font-bold bg-[#1ED760] hover:bg-[#1FDF64] text-black inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Playlist</span>
                </button>
              </form>
            </GlassSurface>

            <div className="space-y-2">
              {playlists.map((pl) => {
                const isSelected = activePlaylist?.id === pl.id;
                return (
                  <div
                    key={pl.id}
                    className={`p-3.5 rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#282828] ring-1 ring-[#1ED760]/50'
                        : 'bg-[#181818] hover:bg-[#282828] border border-[#1F1F1F]'
                    }`}
                    onClick={() => setSelectedPlaylistId(pl.id)}
                  >
                    <div className="min-w-0 flex-1">
                      <h4 className="font-display text-sm font-semibold text-white truncate">
                        {pl.name}
                      </h4>
                      <p className="text-xs text-[#B3B3B3] truncate">{pl.description}</p>
                      <p className="text-[11px] font-mono-tabular text-[#B3B3B3] mt-1">
                        {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'} · {pl.createdAt}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <GlassIconButton
                        size="sm"
                        label={`Play playlist ${pl.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayPlaylist(pl);
                        }}
                      >
                        <Play className="w-4 h-4 text-[#1ED760] fill-[#1ED760]" />
                      </GlassIconButton>
                      {playlists.length > 1 && (
                        <GlassIconButton
                          size="sm"
                          label={`Delete playlist ${pl.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeletePlaylist(pl.id);
                          }}
                        >
                          <Trash2 className="w-4 h-4 text-[#B3B3B3] hover:text-[#ED3B4C]" />
                        </GlassIconButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Active Playlist Details & Track Management */}
          <div className="lg:col-span-7">
            {activePlaylist ? (
              <GlassSurface level={1} className="rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#282828]">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      {activePlaylist.name}
                    </h3>
                    <p className="text-xs text-[#B3B3B3] mt-0.5">
                      {activePlaylist.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayPlaylist(activePlaylist)}
                    disabled={activePlaylist.trackIds.length === 0}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-[#1ED760] hover:bg-[#1FDF64] text-black disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-black" />
                    <span>Play</span>
                  </button>
                </div>

                <div className="space-y-1">
                  {activePlaylist.trackIds.length === 0 ? (
                    <p className="text-xs text-[#B3B3B3] py-6 text-center">
                      This playlist is empty. Add tracks below.
                    </p>
                  ) : (
                    activePlaylist.trackIds
                      .map((id) => allTracks.find((t) => t.id === id))
                      .filter((t): t is Track => Boolean(t))
                      .map((track) =>
                        renderTrackRow(track, [
                          {
                            id: 'remove-from-playlist',
                            label: `Remove from ${activePlaylist.name}`,
                            icon: <Trash2 className="w-4 h-4 text-[#ED3B4C]" />,
                            danger: true,
                            onClick: () =>
                              onRemoveTrackFromPlaylist(activePlaylist.id, track.id),
                          },
                        ])
                      )
                  )}
                </div>

                {/* Quick Add Tracks */}
                <div className="pt-4 border-t border-[#282828]">
                  <h4 className="text-xs font-semibold text-[#B3B3B3] mb-2">
                    Add Songs to “{activePlaylist.name}”
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {allTracks
                      .filter((t) => !activePlaylist.trackIds.includes(t.id))
                      .slice(0, 4)
                      .map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onAddTrackToPlaylist(activePlaylist.id, t.id)}
                          aria-label={`Add ${t.title} to playlist ${activePlaylist.name}`}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#282828]/60 hover:bg-[#282828] text-left transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {t.title}
                            </p>
                            <p className="text-[11px] text-[#B3B3B3] truncate">{t.artist}</p>
                          </div>
                          <Plus className="w-4 h-4 text-[#1ED760] shrink-0" />
                        </button>
                      ))}
                  </div>
                </div>
              </GlassSurface>
            ) : null}
          </div>
        </div>
      )}

      {subTab === 'recent' && (
        <GlassSurface level={1} className="rounded-xl p-4 space-y-1.5">
          <div className="flex items-center justify-between px-2 pb-2 border-b border-[#282828]">
            <span className="text-xs font-medium text-[#B3B3B3] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#1ED760]" />
              <span>Recently Played</span>
            </span>
          </div>
          {recentTracks.length === 0 ? (
            <p className="text-xs text-[#B3B3B3] py-8 text-center">
              No tracks played in this session yet.
            </p>
          ) : (
            recentTracks.map((t) => renderTrackRow(t))
          )}
        </GlassSurface>
      )}

      {subTab === 'albums' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {albumGroups.map((grp) => (
            <GlassSurface
              key={grp.album}
              level={2}
              className="rounded-xl p-4 flex flex-col justify-between gap-3 hover:bg-[#282828] transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <ArtworkImage
                  src={grp.artworkUrl}
                  title={grp.album}
                  artist={grp.artist}
                  ambientColors={grp.ambientColors}
                  className="w-16 h-16 rounded-md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#1ED760]">
                    <Disc className="w-3.5 h-3.5" />
                    <span>{grp.tracks.length} tracks</span>
                  </div>
                  <h3 className="font-display text-base font-bold text-white truncate mt-0.5">
                    {grp.album}
                  </h3>
                  <div className="text-xs text-[#B3B3B3] truncate">
                    {onSelectArtist ? (
                      <ClickableArtistNames
                        artistCredit={grp.artist}
                        onSelectArtist={onSelectArtist}
                      />
                    ) : (
                      grp.artist
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPlayTrack(grp.tracks[0])}
                className="w-full py-2 rounded-full text-xs font-bold bg-[#282828] hover:bg-[#1ED760] hover:text-black text-white inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play Album</span>
              </button>
            </GlassSurface>
          ))}
        </div>
      )}

      {subTab === 'artists' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {artistGroups.map((grp) => (
            <GlassSurface
              key={grp.artist}
              level={2}
              className="rounded-xl p-4 flex items-center justify-between gap-3 hover:bg-[#282828] transition-colors"
            >
              <button
                type="button"
                onClick={() =>
                  onSelectArtist ? onSelectArtist(grp.artist) : onPlayTrack(grp.tracks[0])
                }
                className="flex items-center gap-3 min-w-0 flex-1 text-left group"
              >
                <ArtworkImage
                  src={grp.artworkUrl}
                  title={grp.artist}
                  artist={grp.artist}
                  ambientColors={grp.ambientColors}
                  className="w-14 h-14 rounded-full"
                />
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold text-white group-hover:underline truncate">
                    {grp.artist}
                  </h3>
                  <p className="text-xs text-[#B3B3B3] flex items-center gap-1 mt-0.5">
                    <User className="w-3 h-3 text-[#1ED760]" />
                    <span>{grp.tracks.length} songs</span>
                  </p>
                </div>
              </button>
              <GlassIconButton
                size="sm"
                label={`Play top track by ${grp.artist}`}
                onClick={() => onPlayTrack(grp.tracks[0])}
              >
                <Play className="w-4 h-4 text-[#1ED760] fill-[#1ED760]" />
              </GlassIconButton>
            </GlassSurface>
          ))}
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  Disc,
  Download,
  Music2,
  Pause,
  Play,
  PlusCircle,
  Radio,
  RefreshCw,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import {
  SpotifyArtistAlbum,
  SpotifyArtistRemoteMeta,
  Track,
  buildSpotifyArtistProfileData,
  formatDuration,
  normalizeSearchText,
} from '../domain/musicLogic';
import { fetchAlbumTracksById } from '../services/audiusProvider';
import {
  ArtworkImage,
  ClickableArtistNames,
  EqualizerGlyph,
  GlassIconButton,
} from './GlassComponents';
import { TrackActionsMenu } from './TrackActionsMenu';

interface ArtistProfileViewProps {
  artistName: string;
  artistRemoteTracks: Track[];
  artistRemoteAlbums?: SpotifyArtistAlbum[];
  artistRemoteMeta?: SpotifyArtistRemoteMeta;
  allKnownTracks: Track[];
  isLoadingArtist: boolean;
  currentTrack: Track | null;
  isPlaying: boolean;
  reduceMotion: boolean;
  likedTrackIds: string[];
  offlineTrackIds: Set<string>;
  downloadingTrackIds: Set<string>;
  isFollowing: boolean;
  onToggleFollow: (artistName: string) => void;
  onBack: () => void;
  onPlayTrackFromArtist: (track: Track, contextTracks: Track[], label: string) => void;
  onTogglePlayPause: () => void;
  onStartSongRadio: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onToggleLike: (trackId: string) => void;
  onToggleOfflineDownload: (track: Track) => void;
  onDownloadAllOffline: (tracks: Track[]) => void;
  onSelectArtist: (artistName: string) => void;
}

function formatTotalAlbumDuration(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '';
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.round(totalSeconds % 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs} hr ${remMins} min`;
  }
  return `${mins} min ${secs} sec`;
}

export const ArtistProfileView: React.FC<ArtistProfileViewProps> = ({
  artistName,
  artistRemoteTracks,
  artistRemoteAlbums = [],
  artistRemoteMeta,
  allKnownTracks,
  isLoadingArtist,
  currentTrack,
  isPlaying,
  reduceMotion,
  likedTrackIds,
  offlineTrackIds,
  downloadingTrackIds,
  isFollowing,
  onToggleFollow,
  onBack,
  onPlayTrackFromArtist,
  onTogglePlayPause,
  onStartSongRadio,
  onAddToQueue,
  onToggleLike,
  onToggleOfflineDownload,
  onDownloadAllOffline,
  onSelectArtist,
}) => {
  const [songsTab, setSongsTab] = useState<'popular' | 'all'>('popular');
  const [showAllSongsList, setShowAllSongsList] = useState(false);
  const [artistSongQuery, setArtistSongQuery] = useState('');
  const [songSortBy, setSongSortBy] = useState<'popular' | 'newest' | 'title' | 'album'>('popular');

  const [discographyFilter, setDiscographyFilter] = useState<
    'all' | 'Album' | 'Single & EP' | 'Appears On'
  >('all');
  const [showAllAlbumsGrid, setShowAllAlbumsGrid] = useState(false);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [onDemandAlbumTracks, setOnDemandAlbumTracks] = useState<Record<string, Track[]>>({});
  const [loadingAlbumId, setLoadingAlbumId] = useState<string | null>(null);

  useEffect(() => {
    setSongsTab('popular');
    setShowAllSongsList(false);
    setArtistSongQuery('');
    setSongSortBy('popular');
    setDiscographyFilter('all');
    setShowAllAlbumsGrid(false);
    setSelectedAlbumId(null);
  }, [artistName]);

  const profile = useMemo(
    () =>
      buildSpotifyArtistProfileData(
        artistName,
        artistRemoteTracks,
        allKnownTracks,
        artistRemoteAlbums,
        artistRemoteMeta
      ),
    [artistName, artistRemoteTracks, allKnownTracks, artistRemoteAlbums, artistRemoteMeta]
  );

  const enrichedAlbums = useMemo(() => {
    return profile.albums.map((alb) => {
      const extra = onDemandAlbumTracks[alb.id];
      if (!extra || extra.length <= alb.tracks.length) return alb;
      const totalDur = extra.reduce((acc, t) => acc + (t.durationSeconds || 0), 0);
      return {
        ...alb,
        tracks: extra,
        totalDurationSeconds: totalDur,
        releaseType: extra.length >= 2 && alb.releaseType === 'Single & EP' ? 'Album' : alb.releaseType,
        subType: extra.length >= 6 ? 'Album' : extra.length >= 2 ? 'EP' : alb.subType,
      };
    });
  }, [profile.albums, onDemandAlbumTracks]);

  const albumCategoryCounts = useMemo(() => {
    const albumsOnly = enrichedAlbums.filter(
      (a) => a.releaseType === 'Album' || a.subType === 'Album' || a.subType === 'EP'
    );
    const singlesAndEps = enrichedAlbums.filter(
      (a) => a.releaseType === 'Single & EP' || a.subType === 'EP' || a.subType === 'Single'
    );
    const appearsOn = enrichedAlbums.filter((a) => a.releaseType === 'Appears On');
    return {
      all: enrichedAlbums.length,
      Album: albumsOnly.length,
      'Single & EP': singlesAndEps.length,
      'Appears On': appearsOn.length,
    };
  }, [enrichedAlbums]);

  const filteredAlbums = useMemo(() => {
    if (discographyFilter === 'all') return enrichedAlbums;
    if (discographyFilter === 'Album') {
      return enrichedAlbums.filter(
        (alb) => alb.releaseType === 'Album' || alb.subType === 'Album' || alb.subType === 'EP'
      );
    }
    if (discographyFilter === 'Single & EP') {
      return enrichedAlbums.filter(
        (alb) =>
          alb.releaseType === 'Single & EP' || alb.subType === 'EP' || alb.subType === 'Single'
      );
    }
    return enrichedAlbums.filter((alb) => alb.releaseType === 'Appears On');
  }, [enrichedAlbums, discographyFilter]);

  const visibleAlbums = showAllAlbumsGrid
    ? filteredAlbums
    : filteredAlbums.slice(0, 8);

  const activeSelectedAlbum = useMemo(() => {
    if (selectedAlbumId) {
      return enrichedAlbums.find((a) => a.id === selectedAlbumId) || null;
    }
    const firstMultiTrackAlbum = enrichedAlbums.find(
      (a) => a.releaseType === 'Album' && a.tracks.length >= 2
    );
    return firstMultiTrackAlbum || null;
  }, [selectedAlbumId, enrichedAlbums]);

  const handleSelectAlbumCard = async (album: SpotifyArtistAlbum) => {
    if (activeSelectedAlbum?.id === album.id && selectedAlbumId === album.id) {
      setSelectedAlbumId(null);
      return;
    }
    setSelectedAlbumId(album.id);

    if (album.tracks.length <= 1 && !onDemandAlbumTracks[album.id]) {
      setLoadingAlbumId(album.id);
      const fetched = await fetchAlbumTracksById(
        album.saavnAlbumId,
        album.title,
        profile.name
      );
      setLoadingAlbumId(null);
      if (fetched.length > album.tracks.length) {
        setOnDemandAlbumTracks((prev) => ({
          ...prev,
          [album.id]: fetched,
        }));
      }
    }
  };

  const handleJumpToAlbumByName = (albumTitle: string) => {
    const norm = normalizeSearchText(albumTitle);
    const match = enrichedAlbums.find((a) => normalizeSearchText(a.title) === norm);
    if (match) {
      setDiscographyFilter('all');
      setShowAllAlbumsGrid(true);
      handleSelectAlbumCard(match);
      const el = document.getElementById('artist-discography-section');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const displayedSongs = useMemo(() => {
    const basePool =
      songsTab === 'all' || artistSongQuery.trim().length > 0
        ? profile.allTracks
        : profile.topTracks;

    const normQ = normalizeSearchText(artistSongQuery);
    const filtered = normQ
      ? basePool.filter((t) =>
          normalizeSearchText(`${t.title} ${t.album} ${t.artist}`).includes(normQ)
        )
      : [...basePool];

    if (songSortBy === 'newest') {
      filtered.sort((a, b) => (b.releaseYear || 0) - (a.releaseYear || 0));
    } else if (songSortBy === 'title') {
      filtered.sort((a, b) => a.title.localeCompare(b.title));
    } else if (songSortBy === 'album') {
      filtered.sort((a, b) => (a.album || '').localeCompare(b.album || ''));
    }

    if (artistSongQuery.trim().length > 0 || showAllSongsList) {
      return filtered;
    }
    return songsTab === 'all' ? filtered.slice(0, 15) : filtered.slice(0, 6);
  }, [
    profile.allTracks,
    profile.topTracks,
    songsTab,
    artistSongQuery,
    songSortBy,
    showAllSongsList,
  ]);

  const totalMatchingSongsCount = useMemo(() => {
    const basePool =
      songsTab === 'all' || artistSongQuery.trim().length > 0
        ? profile.allTracks
        : profile.topTracks;
    const normQ = normalizeSearchText(artistSongQuery);
    if (!normQ) return basePool.length;
    return basePool.filter((t) =>
      normalizeSearchText(`${t.title} ${t.album} ${t.artist}`).includes(normQ)
    ).length;
  }, [profile.allTracks, profile.topTracks, songsTab, artistSongQuery]);

  const isArtistCurrentlyPlaying =
    Boolean(currentTrack) &&
    profile.allTracks.some((t) => t.id === currentTrack?.id) &&
    isPlaying;

  const allTopSavedOffline =
    profile.topTracks.length > 0 &&
    profile.topTracks.slice(0, 5).every((t) => offlineTrackIds.has(t.id));

  const handlePlayArtistCatalog = (shuffleStart = false) => {
    const pool = profile.allTracks.length > 0 ? profile.allTracks : profile.topTracks;
    if (pool.length === 0) return;
    if (!shuffleStart && isArtistCurrentlyPlaying) {
      onTogglePlayPause();
      return;
    }
    const ordered = shuffleStart
      ? [...pool].sort(() => Math.random() - 0.5)
      : pool;
    onPlayTrackFromArtist(
      ordered[0],
      ordered,
      `${profile.name} · Artist Catalog`
    );
  };

  return (
    <div className="space-y-5">
      {/* Spotify Artist Hero Banner */}
      <div className="rounded-2xl overflow-hidden bg-[#181818] border border-[#1F1F1F]">
        <div className="relative w-full h-64 sm:h-72 bg-[#282828] overflow-hidden">
          <ArtworkImage
            src={profile.heroArtworkUrl || ''}
            title={profile.name}
            artist={profile.name}
            ambientColors={profile.ambientColors}
            className="w-full h-full object-cover opacity-85"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121212] via-[#121212]/45 to-transparent"
          />

          {/* Top Bar Over Hero */}
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2 z-10">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 text-[11px] font-mono-tabular font-semibold text-white">
                <Music2 className="w-3 h-3 text-[#1ED760]" />
                <span>{profile.allTracks.length} Songs</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 text-[11px] font-mono-tabular font-semibold text-white">
                <Disc className="w-3 h-3 text-[#1ED760]" />
                <span>{enrichedAlbums.length} Releases</span>
              </span>
            </div>
          </div>

          {/* Bottom-Left Artist Identity */}
          <div className="absolute bottom-4 left-4 right-4 z-10 space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <BadgeCheck className="w-4 h-4 text-[#3D91F4] fill-[#3D91F4]/20 shrink-0" />
              <span>Verified Artist</span>
            </div>
            <h1
              className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white truncate"
              style={{ textWrap: 'balance' }}
            >
              {profile.name}
            </h1>
          </div>
        </div>

        {/* Artist Stats & Spotify Action Bar */}
        <div className="px-4 sm:px-5 py-4 bg-[#121212] space-y-4">
          <p className="text-xs sm:text-sm text-[#B3B3B3]">
            {profile.monthlyListenersText}
            {profile.followersText ? ` · ${profile.followersText}` : ''} · {profile.primaryGenre}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Left Group: Follow + Secondary Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onToggleFollow(profile.name)}
                className={`px-4 py-1.5 rounded-full border text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  isFollowing
                    ? 'border-[#1ED760] text-[#1ED760] bg-[#1ED760]/10'
                    : 'border-[#535353] text-white hover:border-white'
                }`}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </button>

              {profile.topTracks[0] && (
                <button
                  type="button"
                  onClick={() => onStartSongRadio(profile.topTracks[0])}
                  aria-label={`Start ${profile.name} Radio`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#282828] hover:bg-[#333333] text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Radio className="w-3.5 h-3.5 text-[#1ED760]" />
                  <span>Artist Radio</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onDownloadAllOffline(profile.topTracks.slice(0, 5))}
                aria-label={`Download ${profile.name} top songs for offline streaming`}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  allTopSavedOffline
                    ? 'bg-[#1ED760]/15 text-[#1ED760] border border-[#1ED760]/40'
                    : 'bg-[#282828] hover:bg-[#333333] text-white'
                }`}
              >
                {allTopSavedOffline ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Saved Offline</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-[#B3B3B3]" />
                    <span>Download Top 5</span>
                  </>
                )}
              </button>
            </div>

            {/* Right Group: Green Shuffle + 48px Green Play CTA */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handlePlayArtistCatalog(true)}
                aria-label={`Shuffle ${profile.name} Songs`}
                title={`Shuffle all ${profile.allTracks.length} songs`}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#1ED760] hover:bg-white/[0.08] transition-colors"
              >
                <Shuffle className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => handlePlayArtistCatalog(false)}
                aria-label={isArtistCurrentlyPlaying ? `Pause ${profile.name}` : `Play ${profile.name}`}
                className="w-12 h-12 rounded-full bg-[#1ED760] hover:bg-[#1FDF64] text-black shadow-lg inline-flex items-center justify-center shrink-0 transition-transform active:scale-95"
              >
                {isArtistCurrentlyPlaying ? (
                  <Pause className="w-6 h-6 fill-black text-black" />
                ) : (
                  <Play className="w-6 h-6 fill-black text-black translate-x-[1px]" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Section 1: Popular & All Songs */}
      <section className="rounded-2xl p-4 sm:p-5 space-y-4 bg-[#181818] border border-[#1F1F1F]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSongsTab('popular');
                setShowAllSongsList(false);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-colors ${
                songsTab === 'popular'
                  ? 'bg-[#1ED760] text-black'
                  : 'bg-[#282828] text-white hover:bg-[#333333]'
              }`}
            >
              Popular
            </button>
            <button
              type="button"
              onClick={() => {
                setSongsTab('all');
                setShowAllSongsList(true);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-colors ${
                songsTab === 'all'
                  ? 'bg-[#1ED760] text-black'
                  : 'bg-[#282828] text-white hover:bg-[#333333]'
              }`}
            >
              All Songs ({profile.allTracks.length})
            </button>
            {isLoadingArtist && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#1ED760] pl-1">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Syncing full catalog & albums...</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
            <div className="relative min-w-[190px] sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#B3B3B3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={artistSongQuery}
                onChange={(e) => setArtistSongQuery(e.target.value)}
                placeholder={`Filter ${profile.name} songs...`}
                aria-label={`Filter ${profile.name} songs`}
                className="w-full h-8 pl-8 pr-7 rounded-full bg-[#282828] border border-transparent focus:border-[#535353] text-xs text-white placeholder-[#B3B3B3] outline-none"
              />
              {artistSongQuery && (
                <button
                  type="button"
                  onClick={() => setArtistSongQuery('')}
                  aria-label="Clear artist song filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#B3B3B3] hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              value={songSortBy}
              onChange={(e) =>
                setSongSortBy(e.target.value as 'popular' | 'newest' | 'title' | 'album')
              }
              aria-label="Sort artist songs"
              className="h-8 px-2.5 rounded-full bg-[#282828] border border-transparent text-xs font-semibold text-white outline-none cursor-pointer"
            >
              <option value="popular">Sort: Popular</option>
              <option value="newest">Sort: Newest</option>
              <option value="title">Sort: Title A–Z</option>
              <option value="album">Sort: Album</option>
            </select>
          </div>
        </div>

        {displayedSongs.length > 0 ? (
          <div className="space-y-1">
            {displayedSongs.map((track, idx) => {
              const isActive = currentTrack?.id === track.id;
              const isLiked = likedTrackIds.includes(track.id);
              const isOffline = offlineTrackIds.has(track.id);
              const isDownloading = downloadingTrackIds.has(track.id);

              return (
                <div
                  key={track.id}
                  className={`group h-16 px-2.5 sm:px-3 rounded-lg flex items-center justify-between gap-2.5 sm:gap-3 transition-colors ${
                    isActive
                      ? 'bg-[#282828]'
                      : 'hover:bg-[#282828]/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        onPlayTrackFromArtist(
                          track,
                          profile.allTracks,
                          `${profile.name} · Songs`
                        )
                      }
                      aria-label={`Play ${track.title} by ${track.artist}`}
                      className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left"
                    >
                      <span className="w-6 flex items-center justify-center text-xs font-mono-tabular text-[#B3B3B3] shrink-0">
                        {isActive ? (
                          <EqualizerGlyph isPlaying={isPlaying} reduceMotion={reduceMotion} />
                        ) : (
                          <>
                            <span className="group-hover:hidden">{idx + 1}</span>
                            <Play className="w-3.5 h-3.5 hidden group-hover:inline fill-white text-white" />
                          </>
                        )}
                      </span>

                      <ArtworkImage
                        src={track.artworkUrl}
                        title={track.title}
                        artist={track.artist}
                        ambientColors={track.ambientColors}
                        className="w-11 h-11 rounded shadow shrink-0"
                      />

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-semibold truncate transition-colors ${
                            isActive ? 'text-[#1ED760]' : 'text-white'
                          }`}
                        >
                          {track.title}
                        </p>
                        <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
                          {isOffline && (
                            <span className="px-1.5 py-0.2 rounded bg-[#1ED760]/15 text-[9px] font-mono-tabular font-semibold text-[#1ED760] shrink-0">
                              OFFLINE
                            </span>
                          )}
                          <ClickableArtistNames
                            artist={track.artist}
                            onSelectArtist={onSelectArtist}
                            className="text-xs text-[#B3B3B3] truncate"
                          />
                        </div>
                      </div>
                    </button>
                  </div>

                  {/* Clickable Album Name & Year */}
                  <div className="hidden md:flex w-36 lg:w-48 shrink-0 items-center justify-between gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleJumpToAlbumByName(track.album)}
                      title={`View album ${track.album}`}
                      className="text-xs text-[#B3B3B3] hover:text-white hover:underline truncate text-left transition-colors"
                    >
                      {track.album}
                    </button>
                    {track.releaseYear && (
                      <span className="text-[10px] font-mono-tabular text-[#727272] shrink-0">
                        {track.releaseYear}
                      </span>
                    )}
                  </div>

                  {/* Right Actions */}
                  <div className="flex items-center justify-end gap-1 shrink-0">
                    <span className="hidden xl:inline text-xs font-mono-tabular text-[#B3B3B3] w-10 text-right mr-1">
                      {formatDuration(track.durationSeconds)}
                    </span>

                    <GlassIconButton
                      size="sm"
                      label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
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
                      onAddToQueue={onAddToQueue}
                      onStartSongRadio={onStartSongRadio}
                      onToggleOfflineDownload={onToggleOfflineDownload}
                      onSelectArtist={onSelectArtist}
                    />
                  </div>
                </div>
              );
            })}

            <div className="pt-2 pl-2 flex flex-wrap items-center justify-between gap-2">
              {totalMatchingSongsCount > displayedSongs.length ? (
                <button
                  type="button"
                  onClick={() => {
                    setSongsTab('all');
                    setShowAllSongsList(true);
                  }}
                  className="text-xs font-bold text-[#B3B3B3] hover:text-white transition-colors"
                >
                  See all {profile.allTracks.length} songs by {profile.name}
                </button>
              ) : showAllSongsList && profile.allTracks.length > 6 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSongsTab('popular');
                    setShowAllSongsList(false);
                  }}
                  className="text-xs font-bold text-[#B3B3B3] hover:text-white transition-colors"
                >
                  Show less
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#B3B3B3] py-4 text-center">
            {artistSongQuery
              ? `No songs matching "${artistSongQuery}" for ${profile.name}.`
              : `Loading songs for ${profile.name}...`}
          </p>
        )}
      </section>

      {/* Section 2: Discography */}
      <section className="rounded-2xl p-4 sm:p-5 space-y-4 bg-[#181818] border border-[#1F1F1F]">
        <div id="artist-discography-section" className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
              Discography
            </h2>
            <p className="text-xs text-[#B3B3B3]">
              Studio Albums, EPs & Singles by {profile.name}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${albumCategoryCounts.all})` },
                { id: 'Album', label: `Albums & EPs (${albumCategoryCounts.Album})` },
                { id: 'Single & EP', label: `Singles (${albumCategoryCounts['Single & EP']})` },
                ...(albumCategoryCounts['Appears On'] > 0
                  ? [
                      {
                        id: 'Appears On' as const,
                        label: `Appears On (${albumCategoryCounts['Appears On']})`,
                      },
                    ]
                  : []),
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setDiscographyFilter(tab.id);
                  setShowAllAlbumsGrid(false);
                }}
                className={`h-7 px-3 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                  discographyFilter === tab.id
                    ? 'bg-white text-black'
                    : 'bg-[#282828] text-white hover:bg-[#333333]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {visibleAlbums.length > 0 ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {visibleAlbums.map((album) => {
                const isSelected = activeSelectedAlbum?.id === album.id;
                const badgeLabel =
                  album.subType ||
                  (album.releaseType === 'Album'
                    ? 'Album'
                    : album.releaseType === 'Appears On'
                    ? 'Appears On'
                    : 'Single');

                return (
                  <div
                    key={album.id}
                    className={`group p-3 rounded-xl transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'bg-[#282828] ring-1 ring-[#1ED760]/60'
                        : 'bg-[#121212] hover:bg-[#282828]'
                    }`}
                  >
                    <div className="w-full text-left">
                      <div className="relative aspect-square w-full rounded-md overflow-hidden mb-3 shadow-md">
                        <button
                          type="button"
                          onClick={() => handleSelectAlbumCard(album)}
                          className="w-full h-full block"
                        >
                          <ArtworkImage
                            src={album.artworkUrl || ''}
                            title={album.title}
                            artist={album.artist}
                            ambientColors={album.ambientColors}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </button>

                        <button
                          type="button"
                          aria-label={`Play album ${album.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayTrackFromArtist(
                              album.tracks[0],
                              album.tracks,
                              `${album.title} · ${profile.name}`
                            );
                          }}
                          className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[#1ED760] hover:bg-[#1FDF64] text-black shadow-lg inline-flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200"
                        >
                          <Play className="w-4 h-4 fill-black text-black translate-x-[1px]" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSelectAlbumCard(album)}
                        className="text-left w-full"
                      >
                        <p className="text-sm font-bold text-white truncate">
                          {album.title}
                        </p>
                        <p className="text-[11px] text-[#B3B3B3] truncate mt-0.5">
                          {album.year} · {badgeLabel} · {album.tracks.length}{' '}
                          {album.tracks.length === 1 ? 'song' : 'songs'}
                        </p>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredAlbums.length > 8 && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowAllAlbumsGrid((prev) => !prev)}
                  className="text-xs font-bold text-[#B3B3B3] hover:text-white transition-colors"
                >
                  {showAllAlbumsGrid
                    ? 'Show fewer releases'
                    : `Show all ${filteredAlbums.length} releases`}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="py-6 text-center space-y-2">
            <p className="text-xs text-[#B3B3B3]">
              {isLoadingArtist
                ? `Discovering studio albums & EPs for ${profile.name}...`
                : `No releases in this category.`}
            </p>
            {discographyFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setDiscographyFilter('all')}
                className="text-xs font-bold text-[#1ED760] hover:underline"
              >
                Show all releases ({enrichedAlbums.length})
              </button>
            )}
          </div>
        )}

        {/* Expanded Album Tracklist Inspector */}
        {activeSelectedAlbum && (
          <div className="mt-4 p-4 sm:p-5 rounded-xl bg-[#121212] border border-[#282828] space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-3.5 border-b border-[#282828]">
              <div className="flex items-center gap-4 min-w-0">
                <ArtworkImage
                  src={activeSelectedAlbum.artworkUrl || ''}
                  title={activeSelectedAlbum.title}
                  artist={activeSelectedAlbum.artist}
                  ambientColors={activeSelectedAlbum.ambientColors}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-md shadow-lg shrink-0 object-cover"
                />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#282828] text-[10px] font-mono-tabular font-bold uppercase tracking-wider text-[#1ED760]">
                      {activeSelectedAlbum.subType || activeSelectedAlbum.releaseType}
                    </span>
                    <span className="text-xs font-mono-tabular text-[#B3B3B3]">
                      {activeSelectedAlbum.year} · {activeSelectedAlbum.tracks.length}{' '}
                      {activeSelectedAlbum.tracks.length === 1 ? 'song' : 'songs'}
                      {activeSelectedAlbum.totalDurationSeconds
                        ? ` · ${formatTotalAlbumDuration(activeSelectedAlbum.totalDurationSeconds)}`
                        : ''}
                    </span>
                    {loadingAlbumId === activeSelectedAlbum.id && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#1ED760]">
                        <RefreshCw className="w-3 h-3 animate-spin" />
                        <span>Loading full tracklist...</span>
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-white truncate">
                    {activeSelectedAlbum.title}
                  </h3>
                  <ClickableArtistNames
                    artist={activeSelectedAlbum.artist}
                    onSelectArtist={onSelectArtist}
                    className="text-xs text-[#B3B3B3] truncate"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onPlayTrackFromArtist(
                      activeSelectedAlbum.tracks[0],
                      activeSelectedAlbum.tracks,
                      activeSelectedAlbum.title
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-[#1ED760] hover:bg-[#1FDF64] text-black transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-black" />
                  <span>Play {activeSelectedAlbum.subType || 'Album'}</span>
                </button>

                {activeSelectedAlbum.tracks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const shuffled = [...activeSelectedAlbum.tracks].sort(
                        () => Math.random() - 0.5
                      );
                      onPlayTrackFromArtist(
                        shuffled[0],
                        shuffled,
                        `${activeSelectedAlbum.title} · Shuffled`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#282828] hover:bg-[#333333] text-white transition-colors"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-[#1ED760]" />
                    <span>Shuffle</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onDownloadAllOffline(activeSelectedAlbum.tracks)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#282828] hover:bg-[#333333] text-white transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#B3B3B3]" />
                  <span>Download All ({activeSelectedAlbum.tracks.length})</span>
                </button>
              </div>
            </div>

            <div className="space-y-1 max-h-[420px] overflow-y-auto pr-1">
              {activeSelectedAlbum.tracks.map((albTrack, i) => {
                const isTrackActive = currentTrack?.id === albTrack.id;
                const isTrackOffline = offlineTrackIds.has(albTrack.id);
                const isTrackLiked = likedTrackIds.includes(albTrack.id);

                return (
                  <div
                    key={albTrack.id}
                    className={`flex items-center justify-between gap-3 p-2.5 rounded-lg transition-colors ${
                      isTrackActive ? 'bg-[#282828]' : 'hover:bg-[#282828]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onPlayTrackFromArtist(
                          albTrack,
                          activeSelectedAlbum.tracks,
                          activeSelectedAlbum.title
                        )
                      }
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <span className="w-6 text-center text-xs font-mono-tabular text-[#B3B3B3] shrink-0">
                        {isTrackActive ? (
                          <EqualizerGlyph isPlaying={isPlaying} reduceMotion={reduceMotion} />
                        ) : (
                          i + 1
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p
                            className={`text-sm font-semibold truncate ${
                              isTrackActive ? 'text-[#1ED760]' : 'text-white'
                            }`}
                          >
                            {albTrack.title}
                          </p>
                          {isTrackOffline && (
                            <span className="px-1.5 py-0.2 rounded bg-[#1ED760]/15 text-[8px] font-mono-tabular font-semibold text-[#1ED760] shrink-0">
                              OFFLINE
                            </span>
                          )}
                        </div>
                        <ClickableArtistNames
                          artist={albTrack.artist}
                          onSelectArtist={onSelectArtist}
                          className="text-xs text-[#B3B3B3] truncate"
                        />
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="hidden sm:inline text-xs font-mono-tabular text-[#B3B3B3] w-10 text-right mr-1">
                        {formatDuration(albTrack.durationSeconds)}
                      </span>

                      <GlassIconButton
                        size="sm"
                        label={isTrackLiked ? `Unlike ${albTrack.title}` : `Like ${albTrack.title}`}
                        active={isTrackLiked}
                        onClick={() => onToggleLike(albTrack.id)}
                        className="hidden sm:inline-flex"
                      >
                        {isTrackLiked ? (
                          <CheckCircle2 className="w-4 h-4 text-[#1ED760] fill-[#1ED760]/20" />
                        ) : (
                          <PlusCircle className="w-4 h-4" />
                        )}
                      </GlassIconButton>

                      <TrackActionsMenu
                        track={albTrack}
                        isLiked={isTrackLiked}
                        isOffline={isTrackOffline}
                        isDownloading={downloadingTrackIds.has(albTrack.id)}
                        onToggleLike={onToggleLike}
                        onAddToQueue={onAddToQueue}
                        onStartSongRadio={onStartSongRadio}
                        onToggleOfflineDownload={onToggleOfflineDownload}
                        onSelectArtist={onSelectArtist}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Section 3: Fans Also Like */}
      {profile.relatedArtists.length > 0 && (
        <section className="rounded-2xl p-4 sm:p-5 space-y-3.5 bg-[#181818] border border-[#1F1F1F]">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
              Fans Also Like
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {profile.relatedArtists.map((rel) => (
              <button
                key={rel.name}
                type="button"
                onClick={() => onSelectArtist(rel.name)}
                className="group p-3 rounded-xl bg-[#121212] hover:bg-[#282828] flex flex-col items-center text-center transition-colors"
              >
                <ArtworkImage
                  src={rel.artworkUrl || ''}
                  title={rel.name}
                  artist={rel.name}
                  ambientColors={rel.ambientColors}
                  className="w-20 h-20 rounded-full mb-2.5 shadow-md group-hover:scale-105 transition-transform object-cover"
                />
                <p className="text-xs sm:text-sm font-bold text-white group-hover:underline truncate w-full">
                  {rel.name}
                </p>
                <p className="text-[11px] text-[#B3B3B3] truncate w-full mt-0.5">
                  Artist
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

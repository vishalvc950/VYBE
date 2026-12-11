import {
  INITIAL_TRACKS,
  Track,
  TrackOrigin,
  areSameSongTitle,
  deduplicateTracks,
  detectTrackRegionPriority,
  getCanonicalSongTitleKey,
  levenshteinDistance,
  normalizeSearchText,
  normalizedLevenshteinSimilarity,
} from './musicLogic';
import { SessionVibeFeedback, scoreVibeSimilarity } from './vibeEngine';

// ============================================================================
// PHASE 2 — STRICT SONG IDENTITY & METADATA MODEL
// ============================================================================

export type RecordingVariantType =
  | 'original'
  | 'remix'
  | 'live'
  | 'cover'
  | 'instrumental'
  | 'slowed-lofi';

export type CanonicalMood =
  | 'Melancholic'
  | 'Romantic'
  | 'Dreamy'
  | 'Relaxed'
  | 'Energetic'
  | 'Euphoric'
  | 'Aggressive'
  | 'Peaceful'
  | 'Nostalgic'
  | 'Dark'
  | 'Playful';

export type GenreHierarchyNode =
  | 'punjabi-hiphop'
  | 'punjabi-pop-bhangra'
  | 'punjabi-romantic-melodic'
  | 'punjabi-sad-emotional'
  | 'punjabi-sufi-folk'
  | 'punjabi-chill-lofi'
  | 'hindi-indie-acoustic'
  | 'hindi-romantic-ballad'
  | 'hindi-sad-melancholic'
  | 'hindi-pop-dance'
  | 'hindi-hiphop-rap'
  | 'hindi-sufi-folk'
  | 'hindi-lofi-chill'
  | 'indian-classical-instrumental'
  | 'south-indian-film'
  | 'global-pop'
  | 'global-rock-anthemic'
  | 'global-hiphop-rnb'
  | 'global-electronic-edm'
  | 'global-indie-acoustic'
  | 'unknown';

export type ArrangementStyle =
  | 'acoustic-indie'
  | 'trap-hiphop-808'
  | 'punjabi-pop-bhangra'
  | 'bollywood-melodic'
  | 'bollywood-dance'
  | 'sufi-folk-traditional'
  | 'electronic-dance'
  | 'rock-anthemic'
  | 'lofi-chill'
  | 'classical-instrumental'
  | 'contemporary-pop'
  | 'unknown';

export type CandidateSourceType =
  | 'saavn-reco'
  | 'seed-artist'
  | 'collaborator-artist'
  | 'related-artist'
  | 'same-album'
  | 'style-mood-catalog'
  | 'catalog-fallback';

export interface NormalizedTrackIdentity {
  id: string;
  provider: TrackOrigin;
  providerTrackId: string;
  title: string;
  normalizedTitle: string;
  baseSongTitle: string;
  artists: string[];
  primaryArtist: string;
  featuredArtists: string[];
  musicDirectors: string[];
  album: string;
  normalizedAlbum: string;
  durationMs: number;
  releaseDate: string | null;
  releaseYear: number | null;
  genres: string[];
  genreFamily: 'punjabi' | 'hindi-indian' | 'south-indian' | 'global' | 'unknown';
  subgenre: GenreHierarchyNode;
  language: string | null;
  languageConfidence: 'verified' | 'inferred' | 'unknown';
  isExplicit: boolean | null;
  isLive: boolean;
  isRemix: boolean;
  isCover: boolean;
  isInstrumental: boolean;
  isOfficialAudio: boolean;
  isMusicTrack: boolean;
  variantType: RecordingVariantType;
  moods: CanonicalMood[];
  moodConfidence: 'verified' | 'inferred' | 'unknown';
  arrangementStyle: ArrangementStyle;
  // Audio features are ONLY populated when genuinely provided by the source; NEVER fabricated
  bpm: number | null;
  key: string | null;
  energy: number | null;
  danceability: number | null;
  acousticness: number | null;
  valence: number | null;
  loudness: number | null;
  metadataConfidence: number; // 0.0 .. 1.0
  sourceMetadata: Record<string, unknown>;
}

// ============================================================================
// PHASE 8 — USER TASTE PROFILE & RESPONSIBLE PERSONALIZATION
// ============================================================================

export interface UserTasteProfile {
  likedTrackIds: Set<string>;
  dislikedTrackIds: Set<string>;
  fastSkipCounts: Map<string, number>; // trackId -> count of skips < 15s
  completedPlayCounts: Map<string, number>; // trackId -> count
  artistPlayCounts: Map<string, number>; // normalized primaryArtist -> count
  artistSkipCounts: Map<string, number>; // normalized primaryArtist -> count
  preferredLanguages: Set<string>;
}

export function createEmptyUserTasteProfile(
  likedTrackIds: Iterable<string> = []
): UserTasteProfile {
  return {
    likedTrackIds: new Set(likedTrackIds),
    dislikedTrackIds: new Set(),
    fastSkipCounts: new Map(),
    completedPlayCounts: new Map(),
    artistPlayCounts: new Map(),
    artistSkipCounts: new Map(),
    preferredLanguages: new Set(),
  };
}

export const createEmptyTasteProfile = createEmptyUserTasteProfile;

// ============================================================================
// PHASE 5 & 7 — CONFIGURABLE WEIGHTS & THRESHOLDS
// ============================================================================

export interface RadioSimilarityWeights {
  genreAndStyle: number;
  moodAndEmotional: number;
  vocalAndArrangement: number;
  tempoAndEnergy: number;
  artistAffinity: number;
  listenerCoOccurrence: number;
  userPreference: number;
}

export const DEFAULT_SIMILARITY_WEIGHTS: RadioSimilarityWeights = {
  genreAndStyle: 0.25,
  moodAndEmotional: 0.20,
  vocalAndArrangement: 0.15,
  tempoAndEnergy: 0.15,
  artistAffinity: 0.10,
  listenerCoOccurrence: 0.10,
  userPreference: 0.05,
};

export interface RadioQueueUtilityWeights {
  seedSimilarity: number;
  previousTrackCompatibility: number;
  appropriateNovelty: number;
}

export const DEFAULT_QUEUE_UTILITY_WEIGHTS: RadioQueueUtilityWeights = {
  seedSimilarity: 0.75,
  previousTrackCompatibility: 0.15,
  appropriateNovelty: 0.10,
};

export interface RadioConfidenceThresholds {
  highConfidence: number;
  mediumConfidence: number;
  minRelevance: number;
}

export const DEFAULT_RADIO_THRESHOLDS: RadioConfidenceThresholds = {
  highConfidence: 68,
  mediumConfidence: 52,
  minRelevance: 44,
};

// ============================================================================
// PHASE 12 — OBSERVABILITY & DIAGNOSTIC STRUCTURES
// ============================================================================

export type RadioRejectionReason =
  | 'accepted'
  | 'same_recording'
  | 'in_queue'
  | 'already_played'
  | 'unplayable'
  | 'not_music'
  | 'malformed'
  | 'duplicate'
  | 'alternate_version_spam'
  | 'explicit_disliked'
  | 'incompatible_language_or_style'
  | 'below_relevance_threshold';

export interface CandidateDiagnosticEntry {
  seedTitle: string;
  seedArtist: string;
  candidateId: string;
  candidateTitle: string;
  candidateArtist: string;
  candidateLanguage: string | null;
  candidateSubgenre: GenreHierarchyNode;
  candidateSource: CandidateSourceType;
  sourceQualityWeight: number;
  identityMatchConfidence: number;
  genreStyleSimilarity: number;
  moodSimilarity: number;
  vocalArrangementSimilarity: number;
  tempoEnergySimilarity: number | null;
  artistAffinity: number;
  listenerCoOccurrence: number;
  userPreferenceScore: number | null;
  rawSimilarityScore: number;
  confidenceAdjustedScore: number;
  previousTrackCompatibility?: number;
  noveltyScore?: number;
  finalQueueUtilityScore?: number;
  metadataConfidence: number;
  confidenceTier: 'high' | 'medium' | 'low';
  discoveryTier: 'close_match' | 'adjacent_style' | 'discovery' | 'rejected';
  decision: 'accepted' | 'rejected';
  rejectionReason: RadioRejectionReason;
  finalQueuePosition: number | null;
}

export interface RadioDiagnosticReport {
  sessionId: string;
  timestamp: string;
  seedTrack: {
    id: string;
    title: string;
    artist: string;
    language: string | null;
    subgenre: GenreHierarchyNode;
    moods: CanonicalMood[];
    arrangementStyle: ArrangementStyle;
  };
  totalCandidatesEvaluated: number;
  acceptedCount: number;
  rejectedCount: number;
  candidates: CandidateDiagnosticEntry[];
}

let latestRadioDiagnosticReport: RadioDiagnosticReport | null = null;

export function getLatestRadioDiagnostics(): RadioDiagnosticReport | null {
  return latestRadioDiagnosticReport;
}

// ============================================================================
// ARTIST PEER GRAPH & GENRE / SUBGENRE TAXONOMY
// ============================================================================

const ARTIST_STYLE_PROFILES: Record<
  string,
  {
    language: 'punjabi' | 'hindi' | 'english' | 'urdu';
    subgenre: GenreHierarchyNode;
    arrangement: ArrangementStyle;
    moods: CanonicalMood[];
    peers: string[];
  }
> = {
  'cheema y': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Aggressive', 'Dark'],
    peers: [
      'Gur Sidhu',
      'Navaan Sandhu',
      'Prem Dhillon',
      'Sidhu Moose Wala',
      'Shubh',
      'Karan Aujla',
      'Arjan Dhillon',
      'Jassa Dhillon',
      'Wazir Patar',
      'Sukha',
      'Tegi Pannu Manni Sandhu',
      'Chani Nattan',
      'Dhanda Nyoliwala',
    ],
  },
  'gur sidhu': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Aggressive', 'Dark'],
    peers: [
      'Cheema Y',
      'Jassa Dhillon',
      'Navaan Sandhu',
      'Prem Dhillon',
      'Arjan Dhillon',
      'Shubh',
      'Karan Aujla',
      'Sidhu Moose Wala',
      'Wazir Patar',
      'Sukha',
      'Tegi Pannu Manni Sandhu',
      'Dhanda Nyoliwala',
    ],
  },
  'prem dhillon': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Aggressive', 'Dark'],
    peers: [
      'Sidhu Moose Wala',
      'Navaan Sandhu',
      'Cheema Y',
      'Gur Sidhu',
      'Shubh',
      'Karan Aujla',
      'Arjan Dhillon',
      'Jassa Dhillon',
      'Wazir Patar',
      'Sukha',
    ],
  },
  'jassa dhillon': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Dark', 'Euphoric'],
    peers: [
      'Gur Sidhu',
      'Cheema Y',
      'Navaan Sandhu',
      'Prem Dhillon',
      'Arjan Dhillon',
      'Karan Aujla',
      'Shubh',
      'Sukha',
    ],
  },
  'wazir patar': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Aggressive', 'Dark'],
    peers: [
      'Sidhu Moose Wala',
      'Navaan Sandhu',
      'Cheema Y',
      'Gur Sidhu',
      'Arjan Dhillon',
      'Prem Dhillon',
      'Shubh',
      'Karan Aujla',
    ],
  },
  sukha: {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Dark', 'Euphoric'],
    peers: [
      'Tegi Pannu Manni Sandhu',
      'Navaan Sandhu',
      'Shubh',
      'Karan Aujla',
      'Cheema Y',
      'Gur Sidhu',
      'Chani Nattan',
      'Prem Dhillon',
    ],
  },
  'dhanda nyoliwala': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Aggressive', 'Dark'],
    peers: [
      'Navaan Sandhu',
      'Cheema Y',
      'Gur Sidhu',
      'Shubh',
      'Karan Aujla',
      'Sidhu Moose Wala',
      'Prem Dhillon',
      'Arjan Dhillon',
    ],
  },
  'chani nattan': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Aggressive', 'Dark'],
    peers: [
      'Shubh',
      'Navaan Sandhu',
      'Sukha',
      'Karan Aujla',
      'Cheema Y',
      'Gur Sidhu',
      'Prem Dhillon',
      'Wazir Patar',
    ],
  },
  mxrci: {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Aggressive', 'Dark'],
    peers: [
      'Arjan Dhillon',
      'Karan Aujla',
      'Navaan Sandhu',
      'Cheema Y',
      'Gur Sidhu',
      'Prem Dhillon',
      'Shubh',
    ],
  },
  ikky: {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Euphoric', 'Dark'],
    peers: [
      'Karan Aujla',
      'Navaan Sandhu',
      'Shubh',
      'Cheema Y',
      'Gur Sidhu',
      'Arjan Dhillon',
      'Prem Dhillon',
    ],
  },
  'manni sandhu': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Dark', 'Euphoric'],
    peers: [
      'Tegi Pannu Manni Sandhu',
      'Navaan Sandhu',
      'Sukha',
      'Karan Aujla',
      'Shubh',
      'Cheema Y',
      'Gur Sidhu',
    ],
  },
  'afsana khan': {
    language: 'punjabi',
    subgenre: 'punjabi-sad-emotional',
    arrangement: 'bollywood-melodic',
    moods: ['Melancholic', 'Romantic', 'Nostalgic'],
    peers: [
      'B Praak',
      'Jaani',
      'Amrinder Gill',
      'Hustinder',
      'Gurnam Bhullar',
      'Harnoor',
      'Arijit Singh',
      'Vishal Mishra',
    ],
  },
  'harrdy sandhu': {
    language: 'punjabi',
    subgenre: 'punjabi-pop-bhangra',
    arrangement: 'punjabi-pop-bhangra',
    moods: ['Energetic', 'Playful', 'Euphoric'],
    peers: [
      'Diljit Dosanjh',
      'Guru Randhawa',
      'Gippy Grewal',
      'Ammy Virk',
      'Jassie Gill',
      'Sunanda Sharma',
    ],
  },
  'gippy grewal': {
    language: 'punjabi',
    subgenre: 'punjabi-pop-bhangra',
    arrangement: 'punjabi-pop-bhangra',
    moods: ['Energetic', 'Playful', 'Euphoric'],
    peers: [
      'Diljit Dosanjh',
      'Ammy Virk',
      'Harrdy Sandhu',
      'Guru Randhawa',
      'Sunanda Sharma',
      'Jassie Gill',
    ],
  },
  'navaan sandhu': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Euphoric', 'Dark'],
    peers: [
      'Karan Aujla',
      'Shubh',
      'Arjan Dhillon',
      'Prem Dhillon',
      'Cheema Y',
      'Gur Sidhu',
      'Wazir Patar',
      'Sukha',
      'Tegi Pannu Manni Sandhu',
      'Sidhu Moose Wala',
      'Gurinder Gill',
      'Chani Nattan',
      'Dhanda Nyoliwala',
    ],
  },
  'karan aujla': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Euphoric', 'Playful'],
    peers: [
      'Shubh',
      'Diljit Dosanjh',
      'AP Dhillon',
      'Navaan Sandhu',
      'Arjan Dhillon',
      'Sidhu Moose Wala',
      'Gurinder Gill',
      'Sukha',
      'Tegi Pannu Manni Sandhu',
      'Ikky',
      'Prem Dhillon',
    ],
  },
  shubh: {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Dark', 'Relaxed'],
    peers: [
      'Karan Aujla',
      'AP Dhillon',
      'Gurinder Gill',
      'Sidhu Moose Wala',
      'Navaan Sandhu',
      'Sukha',
      'Tegi Pannu Manni Sandhu',
      'Wazir Patar',
      'Prem Dhillon',
      'Chani Nattan',
    ],
  },
  'sidhu moose wala': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Aggressive', 'Dark'],
    peers: [
      'Karan Aujla',
      'Shubh',
      'Wazir Patar',
      'Prem Dhillon',
      'Navaan Sandhu',
      'Arjan Dhillon',
      'Bohemia',
      'Amrit Maan',
      'Sunny Malton',
      'Byg Byrd',
    ],
  },
  'ap dhillon': {
    language: 'punjabi',
    subgenre: 'punjabi-pop-bhangra',
    arrangement: 'punjabi-pop-bhangra',
    moods: ['Energetic', 'Romantic', 'Dreamy'],
    peers: [
      'Gurinder Gill',
      'Shubh',
      'Karan Aujla',
      'Talwiinder',
      'Diljit Dosanjh',
      'Sukha',
      'Tegi Pannu Manni Sandhu',
      'PropheC',
      'Harnoor',
    ],
  },
  'diljit dosanjh': {
    language: 'punjabi',
    subgenre: 'punjabi-pop-bhangra',
    arrangement: 'punjabi-pop-bhangra',
    moods: ['Euphoric', 'Energetic', 'Playful', 'Romantic'],
    peers: [
      'Karan Aujla',
      'AP Dhillon',
      'Shubh',
      'Ammy Virk',
      'Harrdy Sandhu',
      'Gippy Grewal',
      'Arjan Dhillon',
      'Gurinder Gill',
      'Ikky',
    ],
  },
  'arjan dhillon': {
    language: 'punjabi',
    subgenre: 'punjabi-hiphop',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Nostalgic', 'Romantic'],
    peers: [
      'Karan Aujla',
      'Navaan Sandhu',
      'Hustinder',
      'Nimrat Khaira',
      'Kulbir Jhinjer',
      'Tarsem Jassar',
      'Shubh',
      'Wazir Patar',
    ],
  },
  talwiinder: {
    language: 'punjabi',
    subgenre: 'punjabi-chill-lofi',
    arrangement: 'lofi-chill',
    moods: ['Dreamy', 'Relaxed', 'Melancholic', 'Romantic'],
    peers: [
      'AP Dhillon',
      'PropheC',
      'Mitraz',
      'Hasan Raheem',
      'Aditya Rikhari',
      'Anuv Jain',
      'Harnoor',
      'Shubh',
      'Sukha',
    ],
  },
  'satinder sartaaj': {
    language: 'punjabi',
    subgenre: 'punjabi-sufi-folk',
    arrangement: 'sufi-folk-traditional',
    moods: ['Peaceful', 'Nostalgic', 'Romantic'],
    peers: [
      'Gurdas Maan',
      'Amrinder Gill',
      'Kanwar Grewal',
      'Bir Singh',
      'Kulbir Jhinjer',
      'Tarsem Jassar',
      'Harbhajan Mann',
      'Lakhwinder Wadali',
    ],
  },
  'b praak': {
    language: 'punjabi',
    subgenre: 'punjabi-sad-emotional',
    arrangement: 'bollywood-melodic',
    moods: ['Melancholic', 'Romantic'],
    peers: [
      'Jaani',
      'Ammy Virk',
      'Arijit Singh',
      'Hustinder',
      'Sharry Maan',
      'Maninder Buttar',
      'Jubin Nautiyal',
      'Vishal Mishra',
    ],
  },
  'anuv jain': {
    language: 'hindi',
    subgenre: 'hindi-indie-acoustic',
    arrangement: 'acoustic-indie',
    moods: ['Melancholic', 'Peaceful', 'Romantic', 'Dreamy'],
    peers: [
      'Prateek Kuhad',
      'Aditya Rikhari',
      'Mitraz',
      'The Local Train',
      'When Chai Met Toast',
      'Taba Chake',
      'Zaeden',
      'Jasleen Royal',
      'Talwiinder',
      'Hasan Raheem',
    ],
  },
  'prateek kuhad': {
    language: 'hindi',
    subgenre: 'hindi-indie-acoustic',
    arrangement: 'acoustic-indie',
    moods: ['Melancholic', 'Peaceful', 'Romantic', 'Dreamy'],
    peers: [
      'Anuv Jain',
      'Aditya Rikhari',
      'Taba Chake',
      'When Chai Met Toast',
      'The Local Train',
      'Jasleen Royal',
      'Mitraz',
      'Zaeden',
    ],
  },
  'aditya rikhari': {
    language: 'hindi',
    subgenre: 'hindi-indie-acoustic',
    arrangement: 'acoustic-indie',
    moods: ['Romantic', 'Dreamy', 'Melancholic', 'Relaxed'],
    peers: [
      'Anuv Jain',
      'Mitraz',
      'Prateek Kuhad',
      'Talwiinder',
      'Zaeden',
      'Darshan Raval',
      'Vishal Mishra',
      'Jasleen Royal',
    ],
  },
  mitraz: {
    language: 'hindi',
    subgenre: 'hindi-lofi-chill',
    arrangement: 'lofi-chill',
    moods: ['Dreamy', 'Romantic', 'Relaxed'],
    peers: [
      'Aditya Rikhari',
      'Anuv Jain',
      'Talwiinder',
      'Zaeden',
      'Hasan Raheem',
      'Prateek Kuhad',
      'Darshan Raval',
    ],
  },
  'arijit singh': {
    language: 'hindi',
    subgenre: 'hindi-romantic-ballad',
    arrangement: 'bollywood-melodic',
    moods: ['Romantic', 'Melancholic', 'Nostalgic'],
    peers: [
      'Vishal Mishra',
      'Atif Aslam',
      'Pritam',
      'Sachin-Jigar',
      'Shreya Ghoshal',
      'Darshan Raval',
      'Jubin Nautiyal',
      'KK',
      'Mohit Chauhan',
      'Sonu Nigam',
      'Mithoon',
    ],
  },
  'vishal mishra': {
    language: 'hindi',
    subgenre: 'hindi-romantic-ballad',
    arrangement: 'bollywood-melodic',
    moods: ['Romantic', 'Melancholic'],
    peers: [
      'Arijit Singh',
      'Darshan Raval',
      'Jubin Nautiyal',
      'Sachin-Jigar',
      'Mithoon',
      'Atif Aslam',
      'Shreya Ghoshal',
      'B Praak',
    ],
  },
  'atif aslam': {
    language: 'hindi',
    subgenre: 'hindi-romantic-ballad',
    arrangement: 'bollywood-melodic',
    moods: ['Romantic', 'Nostalgic', 'Melancholic'],
    peers: [
      'Arijit Singh',
      'KK',
      'Mohit Chauhan',
      'Pritam',
      'Rahat Fateh Ali Khan',
      'Mustafa Zahid',
      'Vishal Mishra',
      'Darshan Raval',
    ],
  },
  'seedhe maut': {
    language: 'hindi',
    subgenre: 'hindi-hiphop-rap',
    arrangement: 'trap-hiphop-808',
    moods: ['Energetic', 'Aggressive', 'Dark'],
    peers: [
      'KR$NA',
      'Divine',
      'Raftaar',
      'Prabh Deep',
      'Yashraj',
      'Rawal',
      'Karma',
      'Ikka',
    ],
  },
  'imagine dragons': {
    language: 'english',
    subgenre: 'global-rock-anthemic',
    arrangement: 'rock-anthemic',
    moods: ['Energetic', 'Euphoric', 'Aggressive'],
    peers: [
      'OneRepublic',
      'Coldplay',
      'Linkin Park',
      'Twenty One Pilots',
      'Bastille',
      'The Script',
      'Fall Out Boy',
      'Maroon 5',
    ],
  },
  'one direction': {
    language: 'english',
    subgenre: 'global-pop',
    arrangement: 'contemporary-pop',
    moods: ['Romantic', 'Nostalgic', 'Euphoric'],
    peers: [
      'Ed Sheeran',
      'Harry Styles',
      'Shawn Mendes',
      'Zayn',
      'Charlie Puth',
      'The Weeknd',
      'Justin Bieber',
      'Lauv',
    ],
  },
  'ed sheeran': {
    language: 'english',
    subgenre: 'global-pop',
    arrangement: 'contemporary-pop',
    moods: ['Romantic', 'Relaxed', 'Playful'],
    peers: [
      'Shawn Mendes',
      'One Direction',
      'Charlie Puth',
      'Harry Styles',
      'Lauv',
      'Coldplay',
      'OneRepublic',
      'Justin Bieber',
    ],
  },
};

const SOUTH_INDIAN_LANGUAGES = new Set([
  'tamil',
  'telugu',
  'malayalam',
  'kannada',
]);

const OTHER_REGIONAL_INDIAN_LANGUAGES = new Set([
  'bhojpuri',
  'marathi',
  'bengali',
  'gujarati',
  'odia',
  'assamese',
  'rajasthani',
]);

/**
 * Classifies the recording variant type (original studio recording vs remix, live, cover, instrumental, or slowed/lofi).
 */
export function getRecordingVariantType(
  trackOrTitle: Pick<Track, 'title' | 'album'> | string,
  albumArg = ''
): RecordingVariantType {
  const titleStr =
    typeof trackOrTitle === 'string' ? trackOrTitle : trackOrTitle?.title || '';
  const albumStr =
    typeof trackOrTitle === 'string' ? albumArg : trackOrTitle?.album || '';
  const text = `${titleStr} ${albumStr}`.toLowerCase();
  if (/\b(live|concert|mtv unplugged|session live)\b/i.test(text)) {
    return 'live';
  }
  if (/\b(cover|fingerstyle|tribute|karaoke)\b/i.test(text)) {
    return 'cover';
  }
  if (/\b(instrumental|karaoke|backing track|flute version|piano version)\b/i.test(text)) {
    return 'instrumental';
  }
  if (/\b(slowed|reverb|lofi|lo-fi|nightcore|sped up|8d)\b/i.test(text)) {
    return 'slowed-lofi';
  }
  if (/\b(remix|mashup|flip|bootleg|club mix|dj )\b/i.test(text)) {
    return 'remix';
  }
  return 'original';
}

/**
 * Splits a multi-artist credit string into normalized individual artist names.
 */
export function parseArtistList(artistStr: string): string[] {
  if (!artistStr) return [];
  return artistStr
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bwith\b|\bx\b|\/)\s*/i)
    .map((a) => a.trim())
    .filter((a) => a.length > 0 && !/^(unknown|local|punjabi & indian artist)$/i.test(a));
}

/**
 * Determines whether two tracks share at least one verified artist.
 */
export function doTracksShareAnyArtist(
  a: Pick<Track, 'artist' | 'artists' | 'primaryArtist'>,
  b: Pick<Track, 'artist' | 'artists' | 'primaryArtist'>
): boolean {
  const listA = (a.artists && a.artists.length > 0 ? a.artists : parseArtistList(a.artist)).map(
    (name) => normalizeSearchText(name)
  );
  const listB = (b.artists && b.artists.length > 0 ? b.artists : parseArtistList(b.artist)).map(
    (name) => normalizeSearchText(name)
  );
  if (listA.length === 0 || listB.length === 0) return false;
  for (const normA of listA) {
    if (!normA || normA.length < 2) continue;
    for (const normB of listB) {
      if (!normB || normB.length < 2) continue;
      if (
        normA === normB ||
        (normA.length >= 5 && normB.includes(normA)) ||
        (normB.length >= 5 && normA.includes(normB)) ||
        (normA.length >= 6 && normB.length >= 6 && levenshteinDistance(normA, normB) <= 1)
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Extracts a strict, normalized `NormalizedTrackIdentity` from a `Track`.
 * Never fabricates BPM, key, energy, danceability, acousticness, valence, or loudness.
 */
export function extractNormalizedTrackIdentity(track: Track): NormalizedTrackIdentity {
  const rawTitle = (track.title || '').trim();
  const variantType = getRecordingVariantType(track);
  const isLive = Boolean(track.isLive) || variantType === 'live';
  const isRemix = Boolean(track.isRemix) || variantType === 'remix' || variantType === 'slowed-lofi';
  const isCover = Boolean(track.isCover) || variantType === 'cover';
  const isInstrumental = Boolean(track.isInstrumental) || variantType === 'instrumental';

  // Clean boilerplate film/video suffixes without over-stripping meaningful words
  const baseCleaned = rawTitle
    .replace(
      /\((?:from\s+["']?[^)]+["']?|official\s*(?:music\s*)?(?:video|audio|lyric\s*video)?|full\s*(?:song|video|audio)|lyric\s*video|lyrics?|mp3cut\.net|hd|hq|320\s*kbps)\)/gi,
      ''
    )
    .replace(
      /\[(?:from\s+["']?[^\]]+["']?|official\s*(?:music\s*)?(?:video|audio|lyric\s*video)?|full\s*(?:song|video|audio)|lyric\s*video|lyrics?|mp3cut\.net|hd|hq|320\s*kbps)\]/gi,
      ''
    )
    .trim();

  const normalizedTitle = normalizeSearchText(baseCleaned || rawTitle);
  const baseSongTitle = normalizeSearchText(
    (baseCleaned || rawTitle).replace(
      /\b(dj|lofi|lo-fi|remix|slowed|reverb|mashup|unplugged|cover|live|acoustic|instrumental|version|flip)\b/gi,
      ''
    )
  );

  const parsedArtists =
    track.artists && track.artists.length > 0 ? track.artists : parseArtistList(track.artist);
  const primaryArtist =
    track.primaryArtist || parsedArtists[0] || (track.artist || '').trim();
  const featuredArtists =
    track.featuredArtists && track.featuredArtists.length > 0
      ? track.featuredArtists
      : parsedArtists.slice(1);
  const musicDirectors = track.musicDirectors || [];

  const normPrimaryArtist = normalizeSearchText(primaryArtist);
  const matchedArtistProfile =
    ARTIST_STYLE_PROFILES[normPrimaryArtist] ||
    parsedArtists
      .map((a) => ARTIST_STYLE_PROFILES[normalizeSearchText(a)])
      .find(Boolean);

  // Determine language with explicit confidence tracking
  let language: string | null = track.language ? track.language.toLowerCase().trim() : null;
  let languageConfidence: 'verified' | 'inferred' | 'unknown' = language
    ? 'verified'
    : 'unknown';

  const fullHaystack = normalizeSearchText(
    `${track.title} ${track.artist} ${track.album} ${track.genre}`
  );

  if (!language) {
    if (matchedArtistProfile) {
      language = matchedArtistProfile.language;
      languageConfidence = 'inferred';
    } else if (
      /\b(tamil|ayogya|anirudh|kollywood|thaman|rokesh|vaidyanath)\b/i.test(fullHaystack)
    ) {
      language = 'tamil';
      languageConfidence = 'inferred';
    } else if (
      /\b(telugu|tollywood|hi nanna|odiyamma|devi sri prasad|hesam abdul wahab)\b/i.test(
        fullHaystack
      )
    ) {
      language = 'telugu';
      languageConfidence = 'inferred';
    } else if (/\b(malayalam|mollywood)\b/i.test(fullHaystack)) {
      language = 'malayalam';
      languageConfidence = 'inferred';
    } else if (/\b(kannada|sandalwood)\b/i.test(fullHaystack)) {
      language = 'kannada';
      languageConfidence = 'inferred';
    } else if (track.regionTag === 'punjabi' || /\bpunjabi\b/i.test(track.genre || '')) {
      language = 'punjabi';
      languageConfidence = 'inferred';
    } else if (
      track.regionTag === 'indian' ||
      /\b(hindi|bollywood)\b/i.test(track.genre || '')
    ) {
      language = 'hindi';
      languageConfidence = 'inferred';
    } else if (
      track.regionTag === 'global' ||
      /\b(english|global pop|pop|rock)\b/i.test(track.genre || '')
    ) {
      language = 'english';
      languageConfidence = 'inferred';
    }
  }

  // Determine hierarchical genreFamily & subgenre
  let genreFamily: NormalizedTrackIdentity['genreFamily'] = 'unknown';
  if (language === 'punjabi') {
    genreFamily = 'punjabi';
  } else if (language && SOUTH_INDIAN_LANGUAGES.has(language)) {
    genreFamily = 'south-indian';
  } else if (language === 'hindi' || language === 'urdu' || track.regionTag === 'indian') {
    genreFamily = 'hindi-indian';
  } else if (language === 'english' || track.regionTag === 'global') {
    genreFamily = 'global';
  }

  let subgenre: GenreHierarchyNode = 'unknown';
  let arrangementStyle: ArrangementStyle = 'unknown';
  let moods: CanonicalMood[] = [];
  let moodConfidence: 'verified' | 'inferred' | 'unknown' = 'unknown';

  if (matchedArtistProfile) {
    subgenre = matchedArtistProfile.subgenre;
    arrangementStyle = matchedArtistProfile.arrangement;
    moods = [...matchedArtistProfile.moods];
    moodConfidence = 'inferred';
  }

  // Refine subgenre & arrangement using multi-signal metadata (artist + genre + album + arrangement tags, NOT single title words!)
  const styleContext = normalizeSearchText(
    `${track.artist} ${track.album} ${track.genre} ${track.mood}`
  );
  const titleAndContext = `${normalizedTitle} ${styleContext}`;

  if (genreFamily === 'south-indian') {
    subgenre = 'south-indian-film';
    arrangementStyle = 'bollywood-dance';
  } else if (isInstrumental || /\b(classical|raga|sitar|sarod|tabla|instrumental)\b/i.test(styleContext)) {
    subgenre = 'indian-classical-instrumental';
    arrangementStyle = 'classical-instrumental';
    moods = ['Peaceful', 'Relaxed'];
    moodConfidence = 'inferred';
  } else if (genreFamily === 'punjabi') {
    const isExplicitPunjabiSadRomanticTitle =
      /\b(titliaan|titliyan|titliaan warga|yaarr ni milyaa|yaar ni milya|qismat|filhall|filhaal|mann bharrya|pachtaoge|bewafa|judaa|laare|beliya|fakira|awaaz|kaun hoyega|dholna|duniya|softly|lover|with you|do you know|soch|backbone|khaab|waalian|temporary pyar)\b/i.test(
        normalizedTitle
      );
    const isExplicitPunjabiUpbeatDance =
      /\b(car nachdi|bijlee bijlee|kya baat ay|naah|lahore|high rated gabru|suit suit|patiala peg|laembadgini|daru badnaam|pasand jatt di|jaani tera naa|kurta pajama|jatt|jatti|gabru|bhangra|nachdi|nachde|club|party|dj mix|remix)\b/i.test(
        titleAndContext
      ) ||
      (!isExplicitPunjabiSadRomanticTitle &&
        /\b(sunanda sharma|gippy grewal|guru randhawa|harrdy sandhu|jassie gill|badshah|honey singh)\b/i.test(
          styleContext
        ));
    const isExplicitPunjabiHipHop =
      /\b(cheema y|gur sidhu|jassa dhillon|mxrci|ikky|manni sandhu|wazir patar|navaan sandhu|sidhu moose|shubh|karan aujla|arjan dhillon|prem dhillon|sukha|tegi pannu|chani nattan|dhanda nyoliwala|gurinder gill|nseeb|sultaan|bohemia|hip hop|rap|trap|295|headliner|bipolar|moosetape|ceo|luxury|jackpot|bermuda triangle|area 51|huthiyar|hathyar|flower|8 asle|52 bars|winning speech|king shit|white brown black)\b/i.test(
        titleAndContext
      );

    if (/\b(sartaaj|gurdas maan|sufi|folk|kanwar grewal|wadali|nooran)\b/i.test(titleAndContext)) {
      subgenre = 'punjabi-sufi-folk';
      arrangementStyle = 'sufi-folk-traditional';
      moods = ['Peaceful', 'Nostalgic', 'Romantic'];
      moodConfidence = 'inferred';
    } else if (isExplicitPunjabiUpbeatDance && !isExplicitPunjabiSadRomanticTitle) {
      subgenre = 'punjabi-pop-bhangra';
      arrangementStyle = 'punjabi-pop-bhangra';
      moods = ['Energetic', 'Playful'];
      moodConfidence = 'inferred';
    } else if (isExplicitPunjabiHipHop && !isExplicitPunjabiSadRomanticTitle) {
      subgenre = 'punjabi-hiphop';
      arrangementStyle = 'trap-hiphop-808';
      moods = ['Energetic', 'Aggressive', 'Dark'];
      moodConfidence = 'inferred';
    } else if (/\b(titliaan|titliyan|titliaan warga|afsana khan|yaarr ni milyaa|yaar ni milya|qismat|b praak|jaani|hustinder|mann bharrya|filhall|pachtaoge|bewafa|judaa)\b/i.test(titleAndContext)) {
      subgenre = 'punjabi-sad-emotional';
      arrangementStyle = 'bollywood-melodic';
      moods = ['Melancholic', 'Romantic', 'Nostalgic'];
      moodConfidence = 'inferred';
    } else if (/\b(talwiinder|prophec|harnoor|lofi|chill|with you|wishes)\b/i.test(titleAndContext)) {
      subgenre = subgenre === 'unknown' ? 'punjabi-chill-lofi' : subgenre;
      arrangementStyle = arrangementStyle === 'unknown' ? 'lofi-chill' : arrangementStyle;
      if (moods.length === 0) {
        moods = ['Dreamy', 'Relaxed', 'Romantic'];
        moodConfidence = 'inferred';
      }
    } else if (/\b(amrinder gill|gurnam bhullar|prabh gill|akhil|kaka|lover|softly|do you know|hass hass|soch|backbone)\b/i.test(titleAndContext)) {
      subgenre = 'punjabi-romantic-melodic';
      arrangementStyle = 'bollywood-melodic';
      moods = ['Romantic', 'Relaxed', 'Nostalgic'];
      moodConfidence = 'inferred';
    } else if (subgenre === 'unknown') {
      subgenre = 'punjabi-pop-bhangra';
      arrangementStyle = 'punjabi-pop-bhangra';
      moods = ['Energetic', 'Playful'];
      moodConfidence = 'inferred';
    }
  } else if (genreFamily === 'hindi-indian') {
    if (/\b(anuv jain|prateek kuhad|aditya rikhari|local train|when chai met toast|taba chake|zaeden|jasleen royal|acoustic|indie|husn|baarishein|kasoor)\b/i.test(titleAndContext)) {
      subgenre = 'hindi-indie-acoustic';
      arrangementStyle = 'acoustic-indie';
      moods = ['Melancholic', 'Peaceful', 'Romantic', 'Dreamy'];
      moodConfidence = 'inferred';
    } else if (/\b(seedhe maut|krsna|divine|raftaar|mc stan|emiway|prabh deep|hip hop|rap)\b/i.test(titleAndContext)) {
      subgenre = 'hindi-hiphop-rap';
      arrangementStyle = 'trap-hiphop-808';
      moods = ['Energetic', 'Aggressive', 'Dark'];
      moodConfidence = 'inferred';
    } else if (/\b(sufi|qawwali|kun faya kun|kailash kher|rahat fateh|nusrat|teri mitti)\b/i.test(titleAndContext)) {
      subgenre = 'hindi-sufi-folk';
      arrangementStyle = 'sufi-folk-traditional';
      moods = ['Peaceful', 'Nostalgic'];
      moodConfidence = 'inferred';
    } else if (/\b(mitraz|lofi|chill|hasan raheem)\b/i.test(titleAndContext)) {
      subgenre = 'hindi-lofi-chill';
      arrangementStyle = 'lofi-chill';
      moods = ['Dreamy', 'Relaxed', 'Romantic'];
      moodConfidence = 'inferred';
    } else if (/\b(channa mereya|bekhayali|agar tum saath ho|hamari adhuri kahani|tujhe bhula diya|khairiyat|bedardeya)\b/i.test(titleAndContext)) {
      subgenre = 'hindi-sad-melancholic';
      arrangementStyle = 'bollywood-melodic';
      moods = ['Melancholic', 'Romantic', 'Nostalgic'];
      moodConfidence = 'inferred';
    } else if (/\b(badshah|neha kakkar|tanishk bagchi|party|dance|aaj ki raat|kala chashma|ghungroo)\b/i.test(titleAndContext)) {
      subgenre = 'hindi-pop-dance';
      arrangementStyle = 'bollywood-dance';
      moods = ['Energetic', 'Euphoric', 'Playful'];
      moodConfidence = 'inferred';
    } else if (/\b(arijit singh|vishal mishra|atif aslam|pritam|sachin jigar|shreya ghoshal|darshan raval|jubin nautiyal|kk|mohit chauhan|mithoon|tum hi ho|apna bana le|kesariya|shayad|satranga|ve kamleya)\b/i.test(titleAndContext)) {
      subgenre = 'hindi-romantic-ballad';
      arrangementStyle = 'bollywood-melodic';
      moods = ['Romantic', 'Melancholic', 'Nostalgic'];
      moodConfidence = 'inferred';
    }
  } else if (genreFamily === 'global') {
    if (/\b(imagine dragons|linkin park|coldplay|onerepublic|twenty one pilots|rock|anthem|believer|thunder|numb)\b/i.test(titleAndContext)) {
      subgenre = 'global-rock-anthemic';
      arrangementStyle = 'rock-anthemic';
      moods = ['Energetic', 'Euphoric', 'Aggressive'];
      moodConfidence = 'inferred';
    } else if (/\b(edm|electronic|avicii|kygo|alan walker|chainsmokers|house|techno|synth)\b/i.test(titleAndContext)) {
      subgenre = 'global-electronic-edm';
      arrangementStyle = 'electronic-dance';
      moods = ['Energetic', 'Euphoric'];
      moodConfidence = 'inferred';
    } else if (/\b(drake|travis scott|kendrick|weeknd|post malone|hip hop|rnb)\b/i.test(titleAndContext)) {
      subgenre = 'global-hiphop-rnb';
      arrangementStyle = 'trap-hiphop-808';
      moods = ['Dark', 'Energetic', 'Dreamy'];
      moodConfidence = 'inferred';
    } else if (/\b(one direction|ed sheeran|harry styles|shawn mendes|dua lipa|taylor swift|charlie puth|justin bieber|pop|night changes|shape of you)\b/i.test(titleAndContext)) {
      subgenre = 'global-pop';
      arrangementStyle = 'contemporary-pop';
      moods = ['Romantic', 'Playful', 'Nostalgic'];
      moodConfidence = 'inferred';
    }
  }

  // Non-musical upload check (podcasts, interviews, reactions, tutorials, ringtones, status clips)
  const isNonMusicalText =
    /\b(interview|podcast|reaction|tutorial|lesson|behind the scenes|making of|ringtone|whatsapp status|mp3cut\.net|teaser|trailer|dialogue|speech only)\b/i.test(
      `${track.title} ${track.album}`
    );
  const durationSec = Number(track.durationSeconds) || 0;
  const isMusicTrack = !isNonMusicalText && durationSec >= 45 && durationSec <= 900;

  const isOfficialAudio =
    track.origin === 'saavn' ||
    track.origin === 'studio-master' ||
    Boolean(track.isOfficialAudio);

  // Calculate honest metadataConfidence (0.0 .. 1.0)
  let confidencePoints = 0;
  if (rawTitle.length >= 2) confidencePoints += 0.2;
  if (primaryArtist && !/^(unknown|local|punjabi & indian artist)$/i.test(primaryArtist)) {
    confidencePoints += 0.25;
  }
  if (languageConfidence === 'verified') {
    confidencePoints += 0.2;
  } else if (languageConfidence === 'inferred') {
    confidencePoints += 0.12;
  }
  if (subgenre !== 'unknown') {
    confidencePoints += 0.18;
  }
  if (moods.length > 0) {
    confidencePoints += 0.1;
  }
  if (typeof track.bpm === 'number' && track.bpm > 0) {
    confidencePoints += 0.07;
  }

  const metadataConfidence = Math.min(1, Math.max(0.15, Math.round(confidencePoints * 100) / 100));

  const genres: string[] = [];
  if (track.genre && track.genre.trim() && track.genre.toLowerCase() !== 'unknown') {
    genres.push(track.genre.trim());
  }
  if (subgenre !== 'unknown') {
    genres.push(subgenre);
  }

  return {
    id: track.id,
    provider: track.providerId || track.origin,
    providerTrackId: track.providerTrackId,
    title: rawTitle,
    normalizedTitle,
    baseSongTitle,
    artists: parsedArtists,
    primaryArtist,
    featuredArtists,
    musicDirectors,
    album: track.album || '',
    normalizedAlbum: normalizeSearchText(track.album || ''),
    durationMs: Math.round((track.durationSeconds || 0) * 1000),
    releaseDate: track.releaseDate ?? null,
    releaseYear: track.releaseYear || null,
    genres,
    genreFamily,
    subgenre,
    language,
    languageConfidence,
    isExplicit: typeof track.explicit === 'boolean' ? track.explicit : null,
    isLive,
    isRemix,
    isCover,
    isInstrumental,
    isOfficialAudio,
    isMusicTrack,
    variantType,
    moods,
    moodConfidence,
    arrangementStyle,
    bpm: typeof track.bpm === 'number' && track.bpm > 0 ? track.bpm : null,
    key: null,
    energy: typeof track.energy === 'number' ? track.energy : null,
    danceability: typeof track.danceability === 'number' ? track.danceability : null,
    acousticness: typeof track.acousticness === 'number' ? track.acousticness : null,
    valence: typeof track.valence === 'number' ? track.valence : null,
    loudness: typeof track.loudness === 'number' ? track.loudness : null,
    metadataConfidence,
    sourceMetadata: {
      origin: track.origin,
      candidateSource: track.candidateSource || 'catalog-fallback',
      playCount: track.playCount ?? null,
    },
  };
}

/**
 * Strict recording-equivalence check (Phase 2 & Phase 13 Tests 2 & 3):
 * - Two songs with the same title but DIFFERENT primary artists are NOT treated as the same recording
 *   unless one is an uploader clone embedding the artist name in the title ("Munda - Arjan Dhillon").
 * - A live version, cover, remix, and original studio recording are distinguished by `variantType`.
 */
export function isSameRecording(a: Track, b: Track): boolean {
  if (!a || !b) return false;
  if (a.id && b.id && a.id === b.id) return true;
  if (a.streamUrl && b.streamUrl && a.streamUrl === b.streamUrl) return true;

  const idA = extractNormalizedTrackIdentity(a);
  const idB = extractNormalizedTrackIdentity(b);

  // Different recording variants (e.g. Live vs Original, Remix vs Original, Cover vs Original) are distinct recordings
  if (idA.variantType !== idB.variantType) {
    return false;
  }

  const canonA = getCanonicalSongTitleKey(a);
  const canonB = getCanonicalSongTitleKey(b);
  if (!canonA || !canonB || canonA !== canonB) {
    return false;
  }

  // Titles match canonically — now verify whether they refer to the same artist's song
  // or a community re-upload ("Munda - Arjan Dhillon" by rohit/depaak/thskut)
  if (doTracksShareAnyArtist(a, b)) {
    return true;
  }

  const rawTitleHasEmbeddedDashA = /\s(?:[-–—|]|by)\s/i.test(a.title);
  const rawTitleHasEmbeddedDashB = /\s(?:[-–—|]|by)\s/i.test(b.title);
  if (
    (a.origin === 'audius' || b.origin === 'audius') &&
    (rawTitleHasEmbeddedDashA || rawTitleHasEmbeddedDashB || idA.normalizedTitle === idB.normalizedTitle)
  ) {
    // Check if the embedded artist in the title matches the other track's artist or both have identical full title
    if (idA.normalizedTitle === idB.normalizedTitle && idA.normalizedTitle.split(' ').length >= 2) {
      return true;
    }
    const artistInTitleA = normalizeSearchText(a.title).includes(normalizeSearchText(idB.primaryArtist));
    const artistInTitleB = normalizeSearchText(b.title).includes(normalizeSearchText(idA.primaryArtist));
    if (artistInTitleA || artistInTitleB) {
      return true;
    }
  }

  return false;
}

// ============================================================================
// PHASE 4 — MULTI-SOURCE CANDIDATE GENERATION PLAN
// ============================================================================

export interface RadioCandidateQuerySpec {
  query: string;
  sourceType: CandidateSourceType;
  sourceWeight: number;
}

const SUBGENRE_SEED_QUERIES: Record<GenreHierarchyNode, string[]> = {
  'punjabi-hiphop': [
    'Cheema Y Gur Sidhu',
    'Navaan Sandhu',
    'Karan Aujla MXRCI',
    'Shubh',
    'Arjan Dhillon',
    'Prem Dhillon',
    'Gur Sidhu',
    'Jassa Dhillon',
    'Wazir Patar',
    'Sukha 8 Asle',
    'Tegi Pannu Manni Sandhu',
    'Sidhu Moose Wala',
    'Chani Nattan',
    'Dhanda Nyoliwala',
  ],
  'punjabi-pop-bhangra': [
    'Diljit Dosanjh',
    'AP Dhillon',
    'Ammy Virk',
    'Harrdy Sandhu',
    'Gippy Grewal',
    'Nimrat Khaira',
    'Sunanda Sharma',
    'Guru Randhawa',
  ],
  'punjabi-romantic-melodic': [
    'Amrinder Gill',
    'PropheC',
    'Gurnam Bhullar',
    'Prabh Gill',
    'Akhil Khaab',
    'Kaka Temporary Pyar',
    'Harnoor',
    'Diljit Dosanjh Lover',
    'Karan Aujla Softly',
    'AP Dhillon With You',
  ],
  'punjabi-sad-emotional': [
    'B Praak Qismat',
    'Jaani B Praak',
    'Ammy Virk Emotional',
    'Hustinder',
    'Sharry Maan',
    'Maninder Buttar',
    'Garry Sandhu',
    'Nirmaan',
  ],
  'punjabi-sufi-folk': [
    'Satinder Sartaaj',
    'Gurdas Maan',
    'Amrinder Gill',
    'Kanwar Grewal',
    'Kulbir Jhinjer',
    'Tarsem Jassar',
    'Lakhwinder Wadali',
    'Bir Singh',
  ],
  'punjabi-chill-lofi': [
    'Talwiinder Wishes',
    'Talwiinder Khayaal',
    'PropheC',
    'Harnoor Waalian',
    'Amrinder Gill Acoustic',
    'AP Dhillon With You',
    'Karan Aujla Softly',
    'Mitraz',
  ],
  'hindi-indie-acoustic': [
    'Anuv Jain',
    'Prateek Kuhad',
    'Aditya Rikhari',
    'The Local Train',
    'When Chai Met Toast',
    'Taba Chake',
    'Zaeden',
    'Jasleen Royal',
    'Mitraz',
    'Dream Note',
  ],
  'hindi-romantic-ballad': [
    'Arijit Singh',
    'Vishal Mishra',
    'Atif Aslam',
    'Pritam Arijit Singh',
    'Sachin Jigar',
    'Darshan Raval',
    'Shreya Ghoshal',
    'KK Romantic',
    'Mohit Chauhan',
    'Jubin Nautiyal',
    'Mithoon',
  ],
  'hindi-sad-melancholic': [
    'Arijit Singh Channa Mereya',
    'B Praak Hindi',
    'Jubin Nautiyal Sad',
    'Vishal Mishra',
    'Atif Aslam',
    'Mithoon',
    'Sachet Tandon',
    'Darshan Raval',
  ],
  'hindi-pop-dance': [
    'Sachin Jigar',
    'Badshah',
    'Tanishk Bagchi',
    'Vishal Shekhar',
    'Pritam Dance',
    'King Maan Meri Jaan',
    'Arijit Singh Chaleya',
  ],
  'hindi-hiphop-rap': [
    'Seedhe Maut',
    'Krsna',
    'Divine Rap',
    'Raftaar',
    'Prabh Deep',
    'Yashraj',
    'Karma',
    'Ikka',
  ],
  'hindi-sufi-folk': [
    'Kailash Kher',
    'Rahat Fateh Ali Khan',
    'A R Rahman Sufi',
    'Amit Trivedi',
    'Javed Ali Sufi',
    'Salim Sulaiman',
    'Rekha Bhardwaj',
  ],
  'hindi-lofi-chill': [
    'Mitraz',
    'Aditya Rikhari',
    'Anuv Jain',
    'Talwiinder',
    'Hasan Raheem',
    'Zaeden',
    'Prateek Kuhad',
  ],
  'indian-classical-instrumental': [
    'Niladri Kumar',
    'Anoushka Shankar',
    'Zakir Hussain',
    'Rakesh Chaurasia Flute',
    'Bickram Ghosh',
  ],
  'south-indian-film': [
    'Anirudh Ravichander',
    'S S Thaman',
    'A R Rahman Tamil',
    'Devi Sri Prasad',
  ],
  'global-pop': [
    'One Direction',
    'Ed Sheeran',
    'Harry Styles',
    'Shawn Mendes',
    'Charlie Puth',
    'The Weeknd',
    'Dua Lipa',
    'Lauv',
  ],
  'global-rock-anthemic': [
    'Imagine Dragons',
    'OneRepublic',
    'Coldplay',
    'Linkin Park',
    'Twenty One Pilots',
    'Bastille',
    'The Script',
  ],
  'global-hiphop-rnb': [
    'The Weeknd',
    'Post Malone',
    'Drake',
    'Travis Scott',
    'Khalid',
  ],
  'global-electronic-edm': [
    'Avicii',
    'Kygo',
    'Alan Walker',
    'The Chainsmokers',
    'Calvin Harris',
  ],
  'global-indie-acoustic': [
    'Cigarettes After Sex',
    'Novo Amor',
    'Lauv',
    'Jeremy Zucker',
    'Conan Gray',
  ],
  unknown: [
    'Arijit Singh Pritam',
    'Atif Aslam Romantic',
    'Anuv Jain Acoustic',
    'Prateek Kuhad',
  ],
};

const ADJACENT_SUBGENRES: Record<GenreHierarchyNode, GenreHierarchyNode[]> = {
  'punjabi-hiphop': ['hindi-hiphop-rap'],
  'punjabi-pop-bhangra': ['hindi-pop-dance'],
  'punjabi-romantic-melodic': ['punjabi-chill-lofi', 'punjabi-sad-emotional', 'hindi-romantic-ballad'],
  'punjabi-sad-emotional': ['punjabi-romantic-melodic', 'punjabi-sufi-folk', 'hindi-sad-melancholic'],
  'punjabi-sufi-folk': ['punjabi-romantic-melodic', 'punjabi-sad-emotional', 'hindi-sufi-folk'],
  'punjabi-chill-lofi': ['punjabi-romantic-melodic', 'hindi-lofi-chill', 'punjabi-sad-emotional'],
  'hindi-indie-acoustic': ['hindi-lofi-chill', 'hindi-romantic-ballad', 'punjabi-chill-lofi'],
  'hindi-romantic-ballad': ['hindi-indie-acoustic', 'hindi-sad-melancholic', 'hindi-sufi-folk', 'punjabi-romantic-melodic'],
  'hindi-sad-melancholic': ['hindi-romantic-ballad', 'hindi-indie-acoustic', 'punjabi-sad-emotional'],
  'hindi-pop-dance': ['punjabi-pop-bhangra', 'global-pop'],
  'hindi-hiphop-rap': ['punjabi-hiphop'],
  'hindi-sufi-folk': ['hindi-romantic-ballad', 'punjabi-sufi-folk'],
  'hindi-lofi-chill': ['hindi-indie-acoustic', 'punjabi-chill-lofi', 'hindi-romantic-ballad'],
  'indian-classical-instrumental': ['hindi-sufi-folk', 'hindi-indie-acoustic'],
  'south-indian-film': ['hindi-pop-dance'],
  'global-pop': ['global-indie-acoustic'],
  'global-rock-anthemic': ['global-pop'],
  'global-hiphop-rnb': ['global-electronic-edm'],
  'global-electronic-edm': ['global-hiphop-rnb'],
  'global-indie-acoustic': ['global-pop', 'hindi-indie-acoustic'],
  unknown: ['hindi-romantic-ballad', 'hindi-indie-acoustic'],
};

const SOURCE_QUALITY_WEIGHTS: Record<CandidateSourceType, number> = {
  'saavn-reco': 1.0,
  'related-artist': 0.88,
  'seed-artist': 0.85,
  'collaborator-artist': 0.84,
  'same-album': 0.80,
  'style-mood-catalog': 0.75,
  'catalog-fallback': 0.65,
};

/**
 * Generates focused, provenance-tagged candidate search queries from verified seed metadata.
 * Never relies on a single broad query, and prioritizes related artists & style peers
 * in the seed's verified language and subgenre.
 */
export function buildFocusedRadioQueries(
  seedTrack: Track | null,
  randomFn: () => number = Math.random,
  usedQueries?: ReadonlySet<string>
): RadioCandidateQuerySpec[] {
  const effectiveSeed = seedTrack || INITIAL_TRACKS[0];
  const seedId = extractNormalizedTrackIdentity(effectiveSeed);
  const specs: RadioCandidateQuerySpec[] = [];
  const seenNorm = new Set<string>();

  const addSpec = (query: string, sourceType: CandidateSourceType) => {
    let clean = query.trim().replace(/\s+/g, ' ');
    const normCheck = normalizeSearchText(clean);
    // Disambiguate artist names whose bare tokens match Tamil/Telugu/regional songs on JioSaavn
    if (normCheck === 'tegi pannu') {
      clean = 'Tegi Pannu Manni Sandhu';
    } else if (normCheck === 'channi nattan') {
      clean = 'Chani Nattan';
    } else if (normCheck === 'hasan raheem') {
      clean = 'Talwiinder';
    }
    const norm = normalizeSearchText(clean);
    if (!norm || norm.length < 2 || seenNorm.has(norm)) return;
    seenNorm.add(norm);
    specs.push({
      query: clean,
      sourceType,
      sourceWeight: SOURCE_QUALITY_WEIGHTS[sourceType],
    });
  };

  const shuffleList = <T>(items: readonly T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.max(0, Math.min(i, Math.floor(randomFn() * (i + 1))));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  };

  // 1. Related artists from verified artist profile (up to 4 fresh peers so collaborator & seed-artist fit in top 8)
  const normPrimary = normalizeSearchText(seedId.primaryArtist);
  const artistProfile = ARTIST_STYLE_PROFILES[normPrimary];
  const isModernEra = Boolean(seedId.releaseYear && seedId.releaseYear >= 2024);
  const eraTag = isModernEra ? ` ${seedId.releaseYear}` : '';

  if (artistProfile && artistProfile.peers.length > 0) {
    const shuffledPeers = shuffleList(artistProfile.peers);
    const freshPeers = shuffledPeers.filter(
      (p) => !usedQueries || !usedQueries.has(normalizeSearchText(p))
    );
    const selectedPeers = (freshPeers.length >= 4 ? freshPeers : shuffledPeers).slice(0, 4);
    for (const peer of selectedPeers) {
      addSpec(peer, 'related-artist');
    }
  }

  // 2. Collaborator / Featured / Music Director (producer) artists on the seed track
  // Pair non-headliner collaborators with the primary artist name so single-word collaborators
  // (like "Haakam" or "Bir") never match unrelated amateur song titles on the catalog provider
  const collaborators = Array.from(
    new Set([...seedId.musicDirectors, ...seedId.featuredArtists, ...seedId.artists.slice(1)])
  ).filter((c) => normalizeSearchText(c) !== normPrimary && c.length >= 3);
  for (const collab of shuffleList(collaborators).slice(0, 2)) {
    const normCollab = normalizeSearchText(collab);
    const isKnownHeadliner =
      Boolean(ARTIST_STYLE_PROFILES[normCollab]) || normCollab.split(' ').length >= 2;
    const collabQuery = isKnownHeadliner
      ? `${collab}${seedId.subgenre === 'punjabi-hiphop' && eraTag ? eraTag : ''}`
      : `${seedId.primaryArtist} ${collab}`;
    addSpec(collabQuery, 'collaborator-artist');
  }

  // 3. Seed primary artist + producer/era (for relevant same-artist catalog discovery, capped during queue sequencing)
  if (
    seedId.primaryArtist &&
    seedId.primaryArtist.length >= 3 &&
    !/^(unknown|local|punjabi)/i.test(seedId.primaryArtist)
  ) {
    const leadProducer = seedId.musicDirectors.find(
      (d) => normalizeSearchText(d) !== normPrimary && d.length >= 3
    );
    if (leadProducer && seedId.subgenre === 'punjabi-hiphop') {
      addSpec(`${seedId.primaryArtist} ${leadProducer}`, 'seed-artist');
    } else {
      addSpec(seedId.primaryArtist, 'seed-artist');
    }
  }

  // 4. Verified subgenre peer queries (preferring modern era tags for 2024–2026 hip-hop seeds)
  const subgenrePool = SUBGENRE_SEED_QUERIES[seedId.subgenre] || SUBGENRE_SEED_QUERIES.unknown;
  for (const q of shuffleList(subgenrePool)) {
    addSpec(q, 'style-mood-catalog');
  }

  // 5. Adjacent compatible subgenre queries for controlled 20% style discovery
  const adjacentSubgenres = ADJACENT_SUBGENRES[seedId.subgenre] || [];
  for (const adj of adjacentSubgenres) {
    // Keep same language family unless user prefers cross-language
    const adjPool = SUBGENRE_SEED_QUERIES[adj] || [];
    for (const q of shuffleList(adjPool).slice(0, 3)) {
      addSpec(q, 'style-mood-catalog');
    }
  }

  // Prioritize queries not yet used in the current session so refills always bring fresh candidates
  const unusedSpecs = specs.filter(
    (s) => !usedQueries || !usedQueries.has(normalizeSearchText(s.query))
  );
  const usedSpecs = specs.filter(
    (s) => usedQueries && usedQueries.has(normalizeSearchText(s.query))
  );

  // Ensure diverse mix at the top of the returned plan:
  // at most 1 `seed-artist` query in the first 4 queries so related artists lead
  const ordered = [...unusedSpecs, ...usedSpecs];
  const diverseTop: RadioCandidateQuerySpec[] = [];
  const deferredSeedArtist: RadioCandidateQuerySpec[] = [];

  for (const item of ordered) {
    if (item.sourceType === 'seed-artist' && diverseTop.length < 2) {
      deferredSeedArtist.push(item);
    } else {
      diverseTop.push(item);
      if (diverseTop.length === 2 && deferredSeedArtist.length > 0) {
        diverseTop.push(...deferredSeedArtist.splice(0, 1));
      }
    }
  }

  return [...diverseTop, ...deferredSeedArtist].slice(0, 8);
}

// ============================================================================
// PHASE 5 — REAL MULTI-DIMENSIONAL MUSICAL SIMILARITY SCORING
// ============================================================================

/**
 * Computes hierarchical genre and style similarity in [0, 100].
 * Distinguishes:
 * - Exact subgenre match (95–100)
 * - Closely related subgenre within the same genre family (72–84)
 * - Cross-language compatible style (e.g., Hindi Indie Acoustic <-> Punjabi Chill Lofi, 58–68)
 * - Broad genre relationship (35–48)
 * - Unrelated genre (0–18)
 */
export function computeGenreAndStyleSimilarity(
  seed: NormalizedTrackIdentity,
  cand: NormalizedTrackIdentity
): number {
  if (seed.subgenre === 'unknown' || cand.subgenre === 'unknown') {
    if (seed.genreFamily !== 'unknown' && seed.genreFamily === cand.genreFamily) {
      return 55;
    }
    return 35;
  }

  if (seed.subgenre === cand.subgenre) {
    return 96;
  }

  const adjacentList = ADJACENT_SUBGENRES[seed.subgenre] || [];
  if (adjacentList.includes(cand.subgenre)) {
    return seed.genreFamily === cand.genreFamily ? 80 : 68;
  }

  if (seed.genreFamily !== 'unknown' && seed.genreFamily === cand.genreFamily) {
    // Same broad family (e.g., Punjabi Romantic vs Punjabi Hip-Hop — share language but clash in acoustic vibe)
    const calmSubgenres = new Set<GenreHierarchyNode>([
      'punjabi-romantic-melodic',
      'punjabi-sad-emotional',
      'punjabi-sufi-folk',
      'punjabi-chill-lofi',
      'hindi-indie-acoustic',
      'hindi-romantic-ballad',
      'hindi-sad-melancholic',
      'hindi-sufi-folk',
      'hindi-lofi-chill',
      'indian-classical-instrumental',
      'global-indie-acoustic',
    ]);
    const loudSubgenres = new Set<GenreHierarchyNode>([
      'punjabi-hiphop',
      'punjabi-pop-bhangra',
      'hindi-hiphop-rap',
      'hindi-pop-dance',
      'global-hiphop-rnb',
      'global-electronic-edm',
      'global-rock-anthemic',
    ]);
    const isCalmVsLoudClash =
      (calmSubgenres.has(seed.subgenre) && loudSubgenres.has(cand.subgenre)) ||
      (loudSubgenres.has(seed.subgenre) && calmSubgenres.has(cand.subgenre));
    if (isCalmVsLoudClash) {
      return 12;
    }
    const isHipHopVsCommercialPopClash =
      (seed.subgenre === 'punjabi-hiphop' && cand.subgenre === 'punjabi-pop-bhangra') ||
      (seed.subgenre === 'punjabi-pop-bhangra' && cand.subgenre === 'punjabi-hiphop') ||
      (seed.subgenre === 'hindi-hiphop-rap' && cand.subgenre === 'hindi-pop-dance') ||
      (seed.subgenre === 'hindi-pop-dance' && cand.subgenre === 'hindi-hiphop-rap');
    if (isHipHopVsCommercialPopClash) {
      return 20;
    }
    return 52;
  }

  // Compatible cross-family acoustic/chill/romantic bridges (e.g. Hindi Indie <-> Global Indie, Punjabi Romantic <-> Hindi Romantic)
  if (
    (seed.subgenre === 'punjabi-romantic-melodic' && cand.subgenre === 'hindi-romantic-ballad') ||
    (seed.subgenre === 'hindi-romantic-ballad' && cand.subgenre === 'punjabi-romantic-melodic') ||
    (seed.subgenre === 'hindi-indie-acoustic' && cand.subgenre === 'global-indie-acoustic') ||
    (seed.subgenre === 'global-indie-acoustic' && cand.subgenre === 'hindi-indie-acoustic') ||
    (seed.subgenre === 'punjabi-hiphop' && cand.subgenre === 'hindi-hiphop-rap') ||
    (seed.subgenre === 'hindi-hiphop-rap' && cand.subgenre === 'punjabi-hiphop')
  ) {
    return 62;
  }

  return 10;
}

const COMPATIBLE_MOOD_PAIRS: Record<CanonicalMood, CanonicalMood[]> = {
  Melancholic: ['Nostalgic', 'Peaceful', 'Dreamy', 'Romantic'],
  Romantic: ['Dreamy', 'Peaceful', 'Nostalgic', 'Melancholic', 'Relaxed'],
  Dreamy: ['Relaxed', 'Romantic', 'Peaceful', 'Nostalgic', 'Melancholic'],
  Relaxed: ['Peaceful', 'Dreamy', 'Romantic', 'Nostalgic'],
  Energetic: ['Euphoric', 'Playful', 'Aggressive'],
  Euphoric: ['Energetic', 'Playful'],
  Aggressive: ['Energetic', 'Dark'],
  Peaceful: ['Relaxed', 'Dreamy', 'Nostalgic', 'Romantic', 'Melancholic'],
  Nostalgic: ['Melancholic', 'Romantic', 'Peaceful', 'Dreamy'],
  Dark: ['Aggressive', 'Energetic'],
  Playful: ['Energetic', 'Euphoric'],
};

const CLASHING_MOOD_PAIRS: Record<CanonicalMood, CanonicalMood[]> = {
  Peaceful: ['Aggressive', 'Energetic', 'Dark'],
  Melancholic: ['Playful', 'Euphoric', 'Aggressive', 'Energetic'],
  Relaxed: ['Aggressive', 'Energetic', 'Dark'],
  Aggressive: ['Peaceful', 'Relaxed', 'Romantic', 'Dreamy', 'Melancholic'],
  Romantic: ['Aggressive', 'Energetic', 'Dark'],
  Dreamy: ['Aggressive', 'Energetic'],
  Energetic: ['Peaceful', 'Melancholic', 'Romantic', 'Relaxed', 'Dreamy'],
  Euphoric: ['Melancholic', 'Peaceful'],
  Nostalgic: ['Aggressive', 'Energetic'],
  Dark: ['Playful', 'Romantic', 'Peaceful', 'Relaxed'],
  Playful: ['Melancholic', 'Dark', 'Aggressive'],
};

/**
 * Computes mood and emotional atmosphere similarity in [0, 100].
 * Returns `null` when mood is unknown on either track so missing mood is not treated as a match.
 */
export function computeMoodSimilarity(
  seed: NormalizedTrackIdentity,
  cand: NormalizedTrackIdentity
): number | null {
  if (seed.moods.length === 0 || cand.moods.length === 0) {
    return null;
  }

  let sharedCount = 0;
  let compatibleCount = 0;
  let clashCount = 0;

  for (const sMood of seed.moods) {
    if (cand.moods.includes(sMood)) {
      sharedCount++;
      continue;
    }
    const compat = COMPATIBLE_MOOD_PAIRS[sMood] || [];
    if (cand.moods.some((cMood) => compat.includes(cMood))) {
      compatibleCount++;
    }
    const clashes = CLASHING_MOOD_PAIRS[sMood] || [];
    if (cand.moods.some((cMood) => clashes.includes(cMood))) {
      clashCount++;
    }
  }

  if (sharedCount >= 2) return 96;
  if (sharedCount === 1) {
    return compatibleCount > 0 ? 88 : clashCount > 0 ? 64 : 80;
  }
  if (compatibleCount > 0 && clashCount === 0) {
    return 68;
  }
  if (clashCount > 0 && compatibleCount === 0) {
    return 14;
  }
  return 42;
}

/**
 * Computes vocal and arrangement similarity in [0, 100] (vocal vs instrumental,
 * acoustic vs electronic/808 trap vs orchestral film, live vs studio).
 */
export function computeVocalAndArrangementSimilarity(
  seed: NormalizedTrackIdentity,
  cand: NormalizedTrackIdentity
): number {
  let score = 50;

  // 1. Vocal vs Instrumental match
  if (seed.isInstrumental !== cand.isInstrumental) {
    return 15;
  }
  score += 12;

  // 2. Studio vs Live recording match
  if (seed.isLive !== cand.isLive) {
    score -= 18;
  }

  // 3. Original vs Remix/Slowed match
  if (seed.isRemix !== cand.isRemix) {
    score -= 22;
  }

  // 4. Arrangement production style
  if (seed.arrangementStyle !== 'unknown' && cand.arrangementStyle !== 'unknown') {
    if (seed.arrangementStyle === cand.arrangementStyle) {
      score += 32;
    } else if (
      (seed.arrangementStyle === 'acoustic-indie' &&
        (cand.arrangementStyle === 'lofi-chill' || cand.arrangementStyle === 'bollywood-melodic')) ||
      (seed.arrangementStyle === 'lofi-chill' &&
        (cand.arrangementStyle === 'acoustic-indie' ||
          cand.arrangementStyle === 'bollywood-melodic')) ||
      (seed.arrangementStyle === 'bollywood-melodic' &&
        (cand.arrangementStyle === 'sufi-folk-traditional' ||
          cand.arrangementStyle === 'acoustic-indie' ||
          cand.arrangementStyle === 'lofi-chill')) ||
      (seed.arrangementStyle === 'sufi-folk-traditional' &&
        cand.arrangementStyle === 'bollywood-melodic') ||
      (seed.arrangementStyle === 'contemporary-pop' &&
        cand.arrangementStyle === 'rock-anthemic') ||
      (seed.arrangementStyle === 'rock-anthemic' &&
        cand.arrangementStyle === 'contemporary-pop')
    ) {
      score += 18;
    } else if (
      (seed.arrangementStyle === 'trap-hiphop-808' &&
        cand.arrangementStyle === 'punjabi-pop-bhangra') ||
      (seed.arrangementStyle === 'punjabi-pop-bhangra' &&
        cand.arrangementStyle === 'trap-hiphop-808')
    ) {
      score -= 26;
    } else if (
      ((seed.arrangementStyle === 'acoustic-indie' ||
        seed.arrangementStyle === 'lofi-chill' ||
        seed.arrangementStyle === 'bollywood-melodic' ||
        seed.arrangementStyle === 'sufi-folk-traditional') &&
        (cand.arrangementStyle === 'electronic-dance' ||
          cand.arrangementStyle === 'trap-hiphop-808' ||
          cand.arrangementStyle === 'bollywood-dance' ||
          cand.arrangementStyle === 'punjabi-pop-bhangra')) ||
      ((seed.arrangementStyle === 'electronic-dance' ||
        seed.arrangementStyle === 'trap-hiphop-808' ||
        seed.arrangementStyle === 'bollywood-dance') &&
        (cand.arrangementStyle === 'acoustic-indie' ||
          cand.arrangementStyle === 'lofi-chill' ||
          cand.arrangementStyle === 'sufi-folk-traditional'))
    ) {
      score -= 42;
    } else {
      score -= 12;
    }
  }

  return Math.max(0, Math.min(100, score));
}

/**
 * Computes tempo and energy similarity in [0, 100] ONLY when real BPM or energy metadata exists.
 * Accounts for half-time and double-time BPM relationships using `exp(-abs(seedBpm - candBpm) / tempoScale)`.
 * Returns `null` when neither BPM nor energy is verified on both tracks.
 */
export function computeTempoAndEnergySimilarity(
  seed: NormalizedTrackIdentity,
  cand: NormalizedTrackIdentity,
  tempoScale = 24
): number | null {
  let hasAnySignal = false;
  let totalScore = 0;
  let weightSum = 0;

  if (
    typeof seed.bpm === 'number' &&
    seed.bpm > 0 &&
    typeof cand.bpm === 'number' &&
    cand.bpm > 0
  ) {
    hasAnySignal = true;
    const directDiff = Math.abs(seed.bpm - cand.bpm);
    const halfTimeDiff = Math.abs(seed.bpm - cand.bpm * 2);
    const doubleTimeDiff = Math.abs(seed.bpm * 2 - cand.bpm);
    const effectiveDiff = Math.min(directDiff, halfTimeDiff * 1.15, doubleTimeDiff * 1.15);
    const tempoSim = Math.exp(-effectiveDiff / tempoScale) * 100;
    totalScore += tempoSim * 0.6;
    weightSum += 0.6;
  }

  if (typeof seed.energy === 'number' && typeof cand.energy === 'number') {
    hasAnySignal = true;
    const energyDiff = Math.abs(seed.energy - cand.energy);
    const energySim = Math.max(0, (1 - energyDiff) * 100);
    totalScore += energySim * 0.4;
    weightSum += 0.4;
  }

  if (!hasAnySignal || weightSum === 0) {
    return null;
  }

  return Math.round(totalScore / weightSum);
}

/**
 * Computes artist or related-artist affinity in [0, 100].
 * Does not award 100 solely for being the same artist so related artists with stronger
 * mood/style fit can outrank a less compatible track by the seed artist (Phase 13 Test 11).
 */
export function computeArtistAffinity(
  seed: NormalizedTrackIdentity,
  cand: NormalizedTrackIdentity
): number {
  const seedPrimaryNorm = normalizeSearchText(seed.primaryArtist);
  const candPrimaryNorm = normalizeSearchText(cand.primaryArtist);

  if (!seedPrimaryNorm || !candPrimaryNorm) return 20;

  const seedDirectorsNorm = seed.musicDirectors.map((a) => normalizeSearchText(a)).filter((a) => a.length >= 3);
  const candDirectorsNorm = cand.musicDirectors.map((a) => normalizeSearchText(a)).filter((a) => a.length >= 3);
  const seedAllNorm = Array.from(
    new Set([...seed.artists, ...seed.featuredArtists, ...seed.musicDirectors].map((a) => normalizeSearchText(a)).filter((a) => a.length >= 3))
  );
  const candAllNorm = Array.from(
    new Set([...cand.artists, ...cand.featuredArtists, ...cand.musicDirectors].map((a) => normalizeSearchText(a)).filter((a) => a.length >= 3))
  );

  // Same producer / composer (e.g., Gur Sidhu, MXRCI, Ikky, Manni Sandhu) on a different artist's track
  const sharesProducer =
    seedDirectorsNorm.some((d) => candAllNorm.includes(d)) ||
    candDirectorsNorm.some((d) => seedAllNorm.includes(d));
  if (sharesProducer && seedPrimaryNorm !== candPrimaryNorm) {
    return 94;
  }

  // Same primary artist
  if (seedPrimaryNorm === candPrimaryNorm) {
    return sharesProducer ? 88 : 82;
  }

  // Shared featured artist or collaborator
  if (seedAllNorm.some((a) => candAllNorm.includes(a))) {
    return 90;
  }

  // Verified scene peer in ARTIST_STYLE_PROFILES (check across primary artist AND credited producers/collaborators)
  for (const credit of seedAllNorm) {
    const profile = ARTIST_STYLE_PROFILES[credit];
    if (!profile) continue;
    const peerNorms = profile.peers.map((p) => normalizeSearchText(p));
    if (candAllNorm.some((a) => peerNorms.includes(a))) {
      return 90;
    }
  }

  for (const credit of candAllNorm) {
    const profile = ARTIST_STYLE_PROFILES[credit];
    if (!profile) continue;
    const candPeerNorms = profile.peers.map((p) => normalizeSearchText(p));
    if (seedAllNorm.some((a) => candPeerNorms.includes(a))) {
      return 88;
    }
  }

  // Same subgenre peer group
  if (seed.subgenre !== 'unknown' && seed.subgenre === cand.subgenre) {
    return 62;
  }

  return 18;
}

/**
 * Computes verified listener co-occurrence & provenance score in [0, 100].
 */
export function computeListenerCoOccurrence(
  seed: NormalizedTrackIdentity,
  cand: NormalizedTrackIdentity,
  candidateSource: CandidateSourceType
): number {
  if (candidateSource === 'saavn-reco') {
    return 95;
  }
  if (candidateSource === 'collaborator-artist') {
    return 84;
  }
  if (candidateSource === 'related-artist') {
    return 80;
  }
  if (
    seed.normalizedAlbum &&
    seed.normalizedAlbum.length >= 3 &&
    seed.normalizedAlbum === cand.normalizedAlbum &&
    !/singles|sessions|hits/i.test(seed.normalizedAlbum)
  ) {
    return 78;
  }
  if (candidateSource === 'seed-artist') {
    return 74;
  }
  if (candidateSource === 'style-mood-catalog') {
    return 62;
  }
  return 45;
}

/**
 * Computes user preference match in [0, 100] when interaction history exists.
 * Returns `null` on cold start (no user history) so cold-start users rely 100% on seed relevance (Phase 13 Test 16).
 */
export function computeUserPreferenceScore(
  cand: NormalizedTrackIdentity,
  tasteProfile?: UserTasteProfile
): number | null {
  if (!tasteProfile) return null;
  const hasAnyHistory =
    tasteProfile.likedTrackIds.size > 0 ||
    tasteProfile.dislikedTrackIds.size > 0 ||
    tasteProfile.fastSkipCounts.size > 0 ||
    tasteProfile.completedPlayCounts.size > 0 ||
    tasteProfile.artistPlayCounts.size > 0 ||
    tasteProfile.preferredLanguages.size > 0;

  if (!hasAnyHistory) {
    return null;
  }

  let score = 55;
  const normArtist = normalizeSearchText(cand.primaryArtist);

  if (tasteProfile.likedTrackIds.has(cand.id)) {
    score += 30;
  }
  const completedCount = tasteProfile.completedPlayCounts.get(cand.id) || 0;
  if (completedCount > 0) {
    score += Math.min(20, completedCount * 8);
  }
  const artistPlays = tasteProfile.artistPlayCounts.get(normArtist) || 0;
  if (artistPlays > 0) {
    score += Math.min(22, artistPlays * 6);
  }
  if (cand.language && tasteProfile.preferredLanguages.has(cand.language)) {
    score += 12;
  }

  // Negative signals (fast skips or artist skips)
  const fastSkips = tasteProfile.fastSkipCounts.get(cand.id) || 0;
  if (fastSkips === 1) {
    score -= 18; // Contextual weighting: single skip is a mild penalty
  } else if (fastSkips >= 2) {
    score -= 45; // Repeated skip is a strong negative signal
  }

  const artistSkips = tasteProfile.artistSkipCounts.get(normArtist) || 0;
  if (artistSkips >= 2 && artistPlays === 0) {
    score -= 25;
  }

  return Math.max(0, Math.min(100, score));
}

export interface MusicalSimilarityBreakdown {
  genreStyleSimilarity: number;
  moodSimilarity: number;
  vocalArrangementSimilarity: number;
  tempoEnergySimilarity: number | null;
  artistAffinity: number;
  listenerCoOccurrence: number;
  userPreferenceScore: number | null;
  rawSimilarityScore: number;
  confidenceAdjustedScore: number;
  metadataConfidence: number;
  confidenceTier: 'high' | 'medium' | 'low';
}

/**
 * PHASE 5.1 — Calculates the weighted, confidence-adjusted musical similarity score (0..100)
 * between `seed` and `cand`.
 * Renormalizes weights across available dimensions and scales by metadata confidence
 * so missing data never masquerades as a high-confidence match.
 */
export function computeMusicalSimilarity(
  seed: NormalizedTrackIdentity,
  cand: NormalizedTrackIdentity,
  candidateSource: CandidateSourceType = 'catalog-fallback',
  tasteProfile?: UserTasteProfile,
  weights: RadioSimilarityWeights = DEFAULT_SIMILARITY_WEIGHTS,
  thresholds: RadioConfidenceThresholds = DEFAULT_RADIO_THRESHOLDS
): MusicalSimilarityBreakdown {
  const genreStyle = computeGenreAndStyleSimilarity(seed, cand);
  const moodRaw = computeMoodSimilarity(seed, cand);
  const vocalArr = computeVocalAndArrangementSimilarity(seed, cand);
  const tempoEnergy = computeTempoAndEnergySimilarity(seed, cand);
  const artistAff = computeArtistAffinity(seed, cand);
  const coOccurrence = computeListenerCoOccurrence(seed, cand, candidateSource);
  const userPref = computeUserPreferenceScore(cand, tasteProfile);

  let weightedSum = 0;
  let activeWeightTotal = 0;

  weightedSum += weights.genreAndStyle * genreStyle;
  activeWeightTotal += weights.genreAndStyle;

  if (moodRaw !== null) {
    weightedSum += weights.moodAndEmotional * moodRaw;
    activeWeightTotal += weights.moodAndEmotional;
  }

  weightedSum += weights.vocalAndArrangement * vocalArr;
  activeWeightTotal += weights.vocalAndArrangement;

  if (tempoEnergy !== null) {
    weightedSum += weights.tempoAndEnergy * tempoEnergy;
    activeWeightTotal += weights.tempoAndEnergy;
  }

  weightedSum += weights.artistAffinity * artistAff;
  activeWeightTotal += weights.artistAffinity;

  weightedSum += weights.listenerCoOccurrence * coOccurrence;
  activeWeightTotal += weights.listenerCoOccurrence;

  if (userPref !== null) {
    weightedSum += weights.userPreference * userPref;
    activeWeightTotal += weights.userPreference;
  }

  let rawSimilarity = activeWeightTotal > 0 ? weightedSum / activeWeightTotal : 0;

  // Language compatibility adjustment (Phase 13 Test 4 & Test 12):
  // Do not automatically reject all different-language songs if they are musically compatible
  // or match user language preferences, but penalize completely unrelated regional languages
  if (seed.language && cand.language && seed.language !== cand.language) {
    const userLikesCandLang = Boolean(
      tasteProfile?.preferredLanguages.has(cand.language)
    );
    const compatiblePunjabiHindiBridge =
      (seed.language === 'punjabi' && cand.language === 'hindi') ||
      (seed.language === 'hindi' && cand.language === 'punjabi');
    const compatibleIndieEnglishBridge =
      (seed.subgenre === 'hindi-indie-acoustic' && cand.subgenre === 'global-indie-acoustic') ||
      (seed.subgenre === 'global-indie-acoustic' && cand.subgenre === 'hindi-indie-acoustic');

    if (userLikesCandLang || compatibleIndieEnglishBridge) {
      rawSimilarity -= 4;
    } else if (compatiblePunjabiHindiBridge && genreStyle >= 58) {
      rawSimilarity -= 8;
    } else {
      rawSimilarity -= 28;
    }
  }

  // Release Year / Era Proximity adjustment:
  // Boosts tracks within ±2 years of the seed track and heavily penalizes tracks 4–5+ years older
  // unless they share an exact primary artist, featured artist, or producer/music director.
  if (
    typeof seed.releaseYear === 'number' &&
    seed.releaseYear >= 1950 &&
    typeof cand.releaseYear === 'number' &&
    cand.releaseYear >= 1950
  ) {
    const yearDiff = Math.abs(seed.releaseYear - cand.releaseYear);
    const seedCredits = [...seed.artists, ...seed.featuredArtists, ...seed.musicDirectors]
      .map((a) => normalizeSearchText(a))
      .filter((a) => a.length >= 3);
    const candCredits = [...cand.artists, ...cand.featuredArtists, ...cand.musicDirectors]
      .map((a) => normalizeSearchText(a))
      .filter((a) => a.length >= 3);
    const sharesExactArtistOrProducer = seedCredits.some((c) => candCredits.includes(c));

    if (yearDiff <= 2) {
      rawSimilarity = Math.min(100, rawSimilarity + 5);
    } else if (yearDiff === 4 && !sharesExactArtistOrProducer) {
      rawSimilarity = Math.max(0, rawSimilarity - 10);
    } else if (yearDiff >= 5 && !sharesExactArtistOrProducer) {
      rawSimilarity = Math.max(0, rawSimilarity - (yearDiff >= 7 ? 24 : 18));
    }
  }

  // Guard: If a candidate has high artist affinity (same artist) ONLY, but clashing genre/mood/style,
  // cap its score so unrelated genre experiments by the same artist cannot rank as high-confidence matches
  if (genreStyle <= 30 || (moodRaw !== null && moodRaw <= 20)) {
    rawSimilarity = Math.min(rawSimilarity, 42);
  }

  // Apply metadataConfidence scaling: missing genre, mood, or audio characteristics lowers confidence
  const combinedConfidence = Math.min(
    1,
    Math.round((seed.metadataConfidence * 0.35 + cand.metadataConfidence * 0.65) * 100) / 100
  );
  const confidenceMultiplier = 0.74 + 0.26 * combinedConfidence;
  const confidenceAdjustedScore = Math.max(
    0,
    Math.min(100, Math.round(rawSimilarity * confidenceMultiplier * 10) / 10)
  );

  const confidenceTier: 'high' | 'medium' | 'low' =
    confidenceAdjustedScore >= thresholds.highConfidence && combinedConfidence >= 0.65
      ? 'high'
      : confidenceAdjustedScore >= thresholds.mediumConfidence && combinedConfidence >= 0.5
      ? 'medium'
      : 'low';

  return {
    genreStyleSimilarity: Math.round(genreStyle),
    moodSimilarity: moodRaw !== null ? Math.round(moodRaw) : 45,
    vocalArrangementSimilarity: Math.round(vocalArr),
    tempoEnergySimilarity: tempoEnergy,
    artistAffinity: Math.round(artistAff),
    listenerCoOccurrence: Math.round(coOccurrence),
    userPreferenceScore: userPref !== null ? Math.round(userPref) : null,
    rawSimilarityScore: Math.round(rawSimilarity * 10) / 10,
    confidenceAdjustedScore,
    metadataConfidence: combinedConfidence,
    confidenceTier,
  };
}

// ============================================================================
// PHASE 6 — HARD PRE-RANKING FILTERS
// ============================================================================

export interface FilterCandidateContext {
  seedTrack: Track;
  seedIdentity: NormalizedTrackIdentity;
  currentQueue: readonly Track[];
  sessionPlayedIds: ReadonlySet<string>;
  acceptedInBatch: readonly Track[];
  tasteProfile?: UserTasteProfile;
  sessionVibeFeedback?: SessionVibeFeedback;
  allowAlternateVersions?: boolean;
}

/**
 * Evaluates all 10 hard filters before ranking (Phase 6).
 * Returns `{ passed: true, reason: 'accepted' }` or `{ passed: false, reason }`.
 */
export function filterRadioCandidate(
  candidate: Track | null | undefined,
  ctx: FilterCandidateContext
): { passed: boolean; reason: RadioRejectionReason; identity?: NormalizedTrackIdentity } {
  // 7. Malformed records without sufficient identity information
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    !candidate.id ||
    !candidate.title ||
    !candidate.title.trim() ||
    !candidate.artist ||
    !candidate.artist.trim()
  ) {
    return { passed: false, reason: 'malformed' };
  }

  // 4. Unavailable or unplayable
  if (candidate.streamAvailable === false || !candidate.streamUrl || !candidate.streamUrl.trim()) {
    return { passed: false, reason: 'unplayable' };
  }

  const candIdentity = extractNormalizedTrackIdentity(candidate);

  // 5 & 6. Clearly not music or unrelated video/status/ringtone/interview upload
  if (!candIdentity.isMusicTrack) {
    return { passed: false, reason: 'not_music', identity: candIdentity };
  }

  // 1. Exact same recording as the seed track
  if (
    candidate.id === ctx.seedTrack.id ||
    isSameRecording(ctx.seedTrack, candidate)
  ) {
    return { passed: false, reason: 'same_recording', identity: candIdentity };
  }

  // Also prevent recommending alternate versions (remix/cover/live/slowed) of the seed track itself
  if (
    candIdentity.baseSongTitle &&
    candIdentity.baseSongTitle === ctx.seedIdentity.baseSongTitle &&
    doTracksShareAnyArtist(ctx.seedTrack, candidate)
  ) {
    return { passed: false, reason: 'alternate_version_spam', identity: candIdentity };
  }

  // 2. Already in the current queue
  for (const qTrack of ctx.currentQueue) {
    if (!qTrack) continue;
    if (qTrack.id === candidate.id || isSameRecording(qTrack, candidate)) {
      return { passed: false, reason: 'in_queue', identity: candIdentity };
    }
    const qId = extractNormalizedTrackIdentity(qTrack);
    if (
      qId.baseSongTitle &&
      qId.baseSongTitle === candIdentity.baseSongTitle &&
      doTracksShareAnyArtist(qTrack, candidate)
    ) {
      return { passed: false, reason: 'alternate_version_spam', identity: candIdentity };
    }
  }

  // 3. Already played in the current radio session
  if (ctx.sessionPlayedIds.has(candidate.id)) {
    return { passed: false, reason: 'already_played', identity: candIdentity };
  }
  const candCanonKey = getCanonicalSongTitleKey(candidate);
  if (
    candCanonKey &&
    ctx.sessionPlayedIds.has(`${candCanonKey}::${normalizeSearchText(candIdentity.primaryArtist)}`)
  ) {
    return { passed: false, reason: 'already_played', identity: candIdentity };
  }

  // 8. Known duplicate or alternate version of another candidate already accepted in this batch
  for (const acc of ctx.acceptedInBatch) {
    if (acc.id === candidate.id || isSameRecording(acc, candidate)) {
      return { passed: false, reason: 'duplicate', identity: candIdentity };
    }
    const accId = extractNormalizedTrackIdentity(acc);
    if (
      accId.baseSongTitle &&
      accId.baseSongTitle === candIdentity.baseSongTitle &&
      doTracksShareAnyArtist(acc, candidate)
    ) {
      return { passed: false, reason: 'alternate_version_spam', identity: candIdentity };
    }
  }

  // Reject remixes, covers, live versions, or slowed/lofi edits when seed is an original studio track
  // unless `allowAlternateVersions` is explicitly enabled
  if (
    !ctx.allowAlternateVersions &&
    ctx.seedIdentity.variantType === 'original' &&
    candIdentity.variantType !== 'original'
  ) {
    return { passed: false, reason: 'alternate_version_spam', identity: candIdentity };
  }

  // 9. Violates explicit user preferences (disliked or repeatedly fast-skipped >= 3 times)
  if (ctx.tasteProfile) {
    if (ctx.tasteProfile.dislikedTrackIds.has(candidate.id)) {
      return { passed: false, reason: 'explicit_disliked', identity: candIdentity };
    }
    const fastSkips = ctx.tasteProfile.fastSkipCounts.get(candidate.id) || 0;
    if (fastSkips >= 3) {
      return { passed: false, reason: 'explicit_disliked', identity: candIdentity };
    }
  }

  // 10. Clearly incompatible with the seed track based on multiple reliable signals:
  // Specifically block unrelated South Indian film songs (Tamil/Telugu/Malayalam/Kannada like "Vera Level - U" or "Odiyamma")
  // or unrelated regional languages when the seed is Punjabi, Hindi, or English (unless user explicitly likes that language)
  const seedLang = ctx.seedIdentity.language;
  const candLang = candIdentity.language;
  const userPrefersCandLang = Boolean(
    candLang && ctx.tasteProfile?.preferredLanguages.has(candLang)
  );

  if (candLang && seedLang && candLang !== seedLang && !userPrefersCandLang) {
    if (
      (SOUTH_INDIAN_LANGUAGES.has(candLang) && !SOUTH_INDIAN_LANGUAGES.has(seedLang)) ||
      (OTHER_REGIONAL_INDIAN_LANGUAGES.has(candLang) && !OTHER_REGIONAL_INDIAN_LANGUAGES.has(seedLang))
    ) {
      return {
        passed: false,
        reason: 'incompatible_language_or_style',
        identity: candIdentity,
      };
    }
  }

  // Reject independent Audius uploads in Song Radio when the seed is not an Audius track
  if (candidate.origin === 'audius' && ctx.seedTrack.origin !== 'audius') {
    return {
      passed: false,
      reason: 'incompatible_language_or_style',
      identity: candIdentity,
    };
  }

  // Reject obscure / amateur self-uploads with very low play counts when provider reports playCount
  if (typeof candidate.playCount === 'number' && candidate.playCount > 0) {
    const isKnownArtist = Boolean(
      ARTIST_STYLE_PROFILES[normalizeSearchText(candIdentity.primaryArtist)]
    );
    const sharesSeedArtist = doTracksShareAnyArtist(ctx.seedTrack, candidate);
    if (candidate.playCount < 35000 && !sharesSeedArtist) {
      return {
        passed: false,
        reason: 'below_relevance_threshold',
        identity: candIdentity,
      };
    }
    if (
      candidate.playCount < 100000 &&
      candidate.candidateSource !== 'saavn-reco' &&
      !isKnownArtist &&
      !sharesSeedArtist
    ) {
      return {
        passed: false,
        reason: 'below_relevance_threshold',
        identity: candIdentity,
      };
    }
  }

  // Also reject devotional/bhajan/shabad/gurbani/christian devotional/nursery tracks when seed is not devotional
  const devotionalRegex =
    /\b(8-bit|16-bit|emulation|originally performed|bhajan|aarti|chalisa|mantra|shloka|stotra|kirtan|shabad|gurbani|waheguru|simran|jassu da janam|yeshu|masih|satnam sagar|dhadi|kavishri|nursery rhyme|kids song)\b/i;
  if (
    devotionalRegex.test(`${candidate.title} ${candidate.artist} ${candidate.album}`) &&
    !devotionalRegex.test(`${ctx.seedTrack.title} ${ctx.seedTrack.artist} ${ctx.seedTrack.album}`)
  ) {
    return {
      passed: false,
      reason: 'incompatible_language_or_style',
      identity: candIdentity,
    };
  }

  // Also reject South Indian film compilation/dubbed tracks ("Daavudi", "Jimikki Ponnu", "Vaa Machi") unless user prefers South Indian language
  const southIndianFilmRegex =
    /\b(daavudi|devara|jimikki|ponnu|varisu|vaa machi|tollywood|kollywood|mollywood|sandalwood|anirudh|anirudha|thaman|devi sri prasad|nakash aziz|ramya behara|yuvan shankar|harris jayaraj|mani sharma|hesham abdul)\b/i;
  if (
    !userPrefersCandLang &&
    southIndianFilmRegex.test(`${candidate.title} ${candidate.artist} ${candidate.album}`) &&
    !southIndianFilmRegex.test(`${ctx.seedTrack.title} ${ctx.seedTrack.artist} ${ctx.seedTrack.album}`)
  ) {
    return {
      passed: false,
      reason: 'incompatible_language_or_style',
      identity: candIdentity,
    };
  }

  // 11. Strict Acoustic, Mood, Energy & Session-Skip Vibe Continuity Gate:
  // Blocks loud rap/hip-hop/EDM/party tracks when the seed is calm/romantic/acoustic (and vice versa),
  // as well as tracks matching genres/vibes early-skipped (< 20s) in the current session.
  const vibeCheck = scoreVibeSimilarity(ctx.seedTrack, candidate, ctx.sessionVibeFeedback, {
    seedIdentity: ctx.seedIdentity,
    candidateIdentity: candIdentity,
    allowCandidateLanguage: userPrefersCandLang,
  });
  if (vibeCheck.hardBlocked) {
    return {
      passed: false,
      reason: 'incompatible_language_or_style',
      identity: candIdentity,
    };
  }

  return { passed: true, reason: 'accepted', identity: candIdentity };
}

// ============================================================================
// PHASE 7 — QUEUE SEQUENCING, TRANSITION SMOOTHING & ARTIST DIVERSITY
// ============================================================================

export interface GenerateRadioInput {
  seedTrack: Track;
  candidates: ReadonlyArray<{
    track: Track;
    sourceType?: CandidateSourceType;
  }>;
  userTasteProfile?: UserTasteProfile;
  sessionVibeFeedback?: SessionVibeFeedback;
  currentQueue?: readonly Track[];
  previouslyPlayedTracks?: readonly Track[];
  excludedTrackIds?: Iterable<string>;
  queueSize?: number;
  similarityWeights?: RadioSimilarityWeights;
  utilityWeights?: RadioQueueUtilityWeights;
  thresholds?: RadioConfidenceThresholds;
  randomFn?: () => number;
}

export interface GenerateRadioOutput {
  stationTitle: string;
  seedTrack: Track;
  seedIdentity: NormalizedTrackIdentity;
  recommendations: Track[];
  diagnostics: RadioDiagnosticReport;
}

/**
 * Computes transition compatibility (0..100) between the immediately preceding track
 * in the queue and the candidate next track so the session flows smoothly without
 * abrupt mood or arrangement jumps (Phase 7.4).
 */
export function computePreviousTrackTransitionCompatibility(
  prevIdentity: NormalizedTrackIdentity,
  candIdentity: NormalizedTrackIdentity
): number {
  const styleSim = computeGenreAndStyleSimilarity(prevIdentity, candIdentity);
  const moodSim = computeMoodSimilarity(prevIdentity, candIdentity) ?? 55;
  const arrSim = computeVocalAndArrangementSimilarity(prevIdentity, candIdentity);
  return Math.round(0.4 * styleSim + 0.35 * moodSim + 0.25 * arrSim);
}

/**
 * PHASE 3–12 MASTER PIPELINE: `generateRadio`
 * Executes all recommendation stages:
 * 1. Seed-track validation & identity extraction
 * 2. Candidate deduplication & provenance normalization
 * 3. Hard pre-ranking filters
 * 4. Multi-dimensional musical similarity scoring
 * 5. Relevance thresholding (never padding with unrelated tracks)
 * 6. Controlled discovery classification (70% close, 20% adjacent, 10% discovery)
 * 7. Sequential queue reranking (`0.75 * seedSimilarity + 0.15 * prevTrackCompat + 0.10 * novelty`)
 *    with strict artist diversity (no back-to-back same primary artist, max ~25% per artist)
 * 8. Structured development-only diagnostic report
 */
export function generateRadio(input: GenerateRadioInput): GenerateRadioOutput {
  const {
    seedTrack,
    candidates,
    userTasteProfile,
    sessionVibeFeedback,
    currentQueue = [],
    previouslyPlayedTracks = [],
    excludedTrackIds = [],
    queueSize = 12,
    similarityWeights = DEFAULT_SIMILARITY_WEIGHTS,
    utilityWeights = DEFAULT_QUEUE_UTILITY_WEIGHTS,
    thresholds = DEFAULT_RADIO_THRESHOLDS,
  } = input;

  const seedIdentity = extractNormalizedTrackIdentity(seedTrack);
  const cleanStationSeedTitle =
    seedTrack.title
      .replace(/\((?:from|official|full|lyric)[^)]*\)/gi, '')
      .trim() || seedTrack.title;
  const stationTitle = `Radio based on ${cleanStationSeedTitle}`;

  // Build session played & excluded ID set
  const sessionPlayedSet = new Set<string>();
  for (const id of excludedTrackIds) {
    if (id) sessionPlayedSet.add(id);
  }
  for (const played of previouslyPlayedTracks) {
    if (!played) continue;
    sessionPlayedSet.add(played.id);
    const playedId = extractNormalizedTrackIdentity(played);
    const canonKey = getCanonicalSongTitleKey(played);
    if (canonKey) {
      sessionPlayedSet.add(`${canonKey}::${normalizeSearchText(playedId.primaryArtist)}`);
    }
  }

  const diagnosticEntries: CandidateDiagnosticEntry[] = [];
  const acceptedCandidates: Array<{
    track: Track;
    identity: NormalizedTrackIdentity;
    sourceType: CandidateSourceType;
    breakdown: MusicalSimilarityBreakdown;
    discoveryTier: 'close_match' | 'adjacent_style' | 'discovery';
    diagnosticRef: CandidateDiagnosticEntry;
  }> = [];

  const acceptedTracksSoFar: Track[] = [];

  for (const rawItem of candidates) {
    const candTrack = rawItem?.track;
    const sourceType: CandidateSourceType =
      rawItem?.sourceType || candTrack?.candidateSource || 'catalog-fallback';
    const sourceWeight = SOURCE_QUALITY_WEIGHTS[sourceType] || 0.65;

    const filterResult = filterRadioCandidate(candTrack, {
      seedTrack,
      seedIdentity,
      currentQueue,
      sessionPlayedIds: sessionPlayedSet,
      acceptedInBatch: acceptedTracksSoFar,
      tasteProfile: userTasteProfile,
      sessionVibeFeedback,
      allowAlternateVersions: false,
    });

    if (!filterResult.passed || !candTrack) {
      const idFallback = filterResult.identity;
      diagnosticEntries.push({
        seedTitle: seedTrack.title,
        seedArtist: seedTrack.artist,
        candidateId: candTrack?.id || 'malformed',
        candidateTitle: candTrack?.title || 'Unknown',
        candidateArtist: candTrack?.artist || 'Unknown',
        candidateLanguage: idFallback?.language ?? null,
        candidateSubgenre: idFallback?.subgenre ?? 'unknown',
        candidateSource: sourceType,
        sourceQualityWeight: sourceWeight,
        identityMatchConfidence: idFallback?.metadataConfidence ?? 0,
        genreStyleSimilarity: 0,
        moodSimilarity: 0,
        vocalArrangementSimilarity: 0,
        tempoEnergySimilarity: null,
        artistAffinity: 0,
        listenerCoOccurrence: 0,
        userPreferenceScore: null,
        rawSimilarityScore: 0,
        confidenceAdjustedScore: 0,
        metadataConfidence: idFallback?.metadataConfidence ?? 0,
        confidenceTier: 'low',
        discoveryTier: 'rejected',
        decision: 'rejected',
        rejectionReason: filterResult.reason,
        finalQueuePosition: null,
      });
      continue;
    }

    const candIdentity = filterResult.identity!;
    const rawBreakdown = computeMusicalSimilarity(
      seedIdentity,
      candIdentity,
      sourceType,
      userTasteProfile,
      similarityWeights,
      thresholds
    );
    const vibeSim = scoreVibeSimilarity(seedTrack, candTrack, sessionVibeFeedback, {
      seedIdentity,
      candidateIdentity: candIdentity,
      allowCandidateLanguage: Boolean(
        candIdentity.language && userTasteProfile?.preferredLanguages.has(candIdentity.language)
      ),
    });
    const blendedScore = Math.max(
      0,
      Math.min(
        100,
        Math.round((rawBreakdown.confidenceAdjustedScore * 0.72 + vibeSim.score * 0.28) * 10) / 10
      )
    );
    const breakdown: MusicalSimilarityBreakdown = {
      ...rawBreakdown,
      confidenceAdjustedScore: blendedScore,
    };

    // Check minimum relevance threshold (Phase 6.1 & Phase 13 Test 4 & Test 13):
    // Never accept irrelevant tracks below `thresholds.minRelevance`
    if (breakdown.confidenceAdjustedScore < thresholds.minRelevance) {
      diagnosticEntries.push({
        seedTitle: seedTrack.title,
        seedArtist: seedTrack.artist,
        candidateId: candTrack.id,
        candidateTitle: candTrack.title,
        candidateArtist: candTrack.artist,
        candidateLanguage: candIdentity.language,
        candidateSubgenre: candIdentity.subgenre,
        candidateSource: sourceType,
        sourceQualityWeight: sourceWeight,
        identityMatchConfidence: candIdentity.metadataConfidence,
        genreStyleSimilarity: breakdown.genreStyleSimilarity,
        moodSimilarity: breakdown.moodSimilarity,
        vocalArrangementSimilarity: breakdown.vocalArrangementSimilarity,
        tempoEnergySimilarity: breakdown.tempoEnergySimilarity,
        artistAffinity: breakdown.artistAffinity,
        listenerCoOccurrence: breakdown.listenerCoOccurrence,
        userPreferenceScore: breakdown.userPreferenceScore,
        rawSimilarityScore: breakdown.rawSimilarityScore,
        confidenceAdjustedScore: breakdown.confidenceAdjustedScore,
        metadataConfidence: breakdown.metadataConfidence,
        confidenceTier: breakdown.confidenceTier,
        discoveryTier: 'rejected',
        decision: 'rejected',
        rejectionReason: 'below_relevance_threshold',
        finalQueuePosition: null,
      });
      continue;
    }

    const discoveryTier: 'close_match' | 'adjacent_style' | 'discovery' =
      breakdown.genreStyleSimilarity >= 85 &&
      breakdown.confidenceAdjustedScore >= thresholds.mediumConfidence
        ? 'close_match'
        : breakdown.genreStyleSimilarity >= 60
        ? 'adjacent_style'
        : 'discovery';

    const diagEntry: CandidateDiagnosticEntry = {
      seedTitle: seedTrack.title,
      seedArtist: seedTrack.artist,
      candidateId: candTrack.id,
      candidateTitle: candTrack.title,
      candidateArtist: candTrack.artist,
      candidateLanguage: candIdentity.language,
      candidateSubgenre: candIdentity.subgenre,
      candidateSource: sourceType,
      sourceQualityWeight: sourceWeight,
      identityMatchConfidence: candIdentity.metadataConfidence,
      genreStyleSimilarity: breakdown.genreStyleSimilarity,
      moodSimilarity: breakdown.moodSimilarity,
      vocalArrangementSimilarity: breakdown.vocalArrangementSimilarity,
      tempoEnergySimilarity: breakdown.tempoEnergySimilarity,
      artistAffinity: breakdown.artistAffinity,
      listenerCoOccurrence: breakdown.listenerCoOccurrence,
      userPreferenceScore: breakdown.userPreferenceScore,
      rawSimilarityScore: breakdown.rawSimilarityScore,
      confidenceAdjustedScore: breakdown.confidenceAdjustedScore,
      metadataConfidence: breakdown.metadataConfidence,
      confidenceTier: breakdown.confidenceTier,
      discoveryTier,
      decision: 'accepted',
      rejectionReason: 'accepted',
      finalQueuePosition: null,
    };

    diagnosticEntries.push(diagEntry);
    acceptedTracksSoFar.push(candTrack);
    acceptedCandidates.push({
      track: candTrack,
      identity: candIdentity,
      sourceType,
      breakdown,
      discoveryTier,
      diagnosticRef: diagEntry,
    });
  }

  // Stage 8 & 9: Sequential Queue Reranking with Artist Diversity & Smooth Transitions
  const targetCount = Math.max(1, queueSize);
  const remaining = [...acceptedCandidates];
  const sequencedQueue: Track[] = [];
  const artistCountsInQueue = new Map<string, number>();

  // Seed artists start with 1 appearance (the seed track itself)
  const getCreditedArtistNorms = (id: NormalizedTrackIdentity): string[] => {
    const norms = id.artists
      .slice(0, 3)
      .map((a) => normalizeSearchText(a))
      .filter((a) => a.length >= 2);
    if (norms.length > 0) return norms;
    const fallback = normalizeSearchText(id.primaryArtist);
    return fallback ? [fallback] : [];
  };

  for (const aNorm of getCreditedArtistNorms(seedIdentity)) {
    artistCountsInQueue.set(aNorm, 1);
  }

  // Max appearances per artist (primary or featured) in a short queue (e.g. max 3 in a 12-track queue)
  const maxPerArtistStandard = Math.max(2, Math.ceil(targetCount * 0.25));

  let previousIdentity: NormalizedTrackIdentity = seedIdentity;
  const recentPrimaryArtistsWindow: string[] = [];
  const seedPrimaryInit = normalizeSearchText(seedIdentity.primaryArtist);
  if (seedPrimaryInit) recentPrimaryArtistsWindow.push(seedPrimaryInit);

  while (sequencedQueue.length < targetCount && remaining.length > 0) {
    const prevPrimaryNorm = normalizeSearchText(previousIdentity.primaryArtist);
    const prevAllNorms = getCreditedArtistNorms(previousIdentity);

    const hasDifferentPrimaryAvailable = remaining.some(
      (c) => normalizeSearchText(c.identity.primaryArtist) !== prevPrimaryNorm
    );
    const hasUnderCapArtistAvailable = remaining.some((c) => {
      const cNorms = getCreditedArtistNorms(c.identity);
      return cNorms.every((aNorm) => (artistCountsInQueue.get(aNorm) || 0) < maxPerArtistStandard);
    });

    // Strict 2–3 song primary artist cooldown window:
    // Prefer a 3-song gap, gracefully relaxing to 2-song -> 1-song only if the remaining pool lacks distinct artists.
    let activeCooldownGap = 1;
    for (let tryGap = 3; tryGap >= 2; tryGap--) {
      const blocked = new Set(recentPrimaryArtistsWindow.slice(-tryGap));
      const hasOutsideCooldown = remaining.some((c) => {
        const pNorm = normalizeSearchText(c.identity.primaryArtist);
        return !pNorm || !blocked.has(pNorm);
      });
      if (hasOutsideCooldown) {
        activeCooldownGap = tryGap;
        break;
      }
    }
    const cooldownBlockedArtists = new Set(recentPrimaryArtistsWindow.slice(-activeCooldownGap));

    // Controlled discovery target at current slot:
    // Every 4th slot prefers an 'adjacent_style' candidate if competitive, and slot 8 prefers 'discovery'
    const slotIdx = sequencedQueue.length;
    const preferredTierForSlot: 'close_match' | 'adjacent_style' | 'discovery' =
      slotIdx > 0 && slotIdx % 8 === 7
        ? 'discovery'
        : slotIdx > 0 && slotIdx % 4 === 3
        ? 'adjacent_style'
        : 'close_match';

    let bestIdx = -1;
    let bestUtility = -Infinity;
    let bestPrevCompat = 0;
    let bestNovelty = 0;

    for (let i = 0; i < remaining.length; i++) {
      const item = remaining[i];
      const candPrimaryNorm = normalizeSearchText(item.identity.primaryArtist);
      const candAllNorms = getCreditedArtistNorms(item.identity);
      const maxCreditedCount = candAllNorms.reduce(
        (maxC, aNorm) => Math.max(maxC, artistCountsInQueue.get(aNorm) || 0),
        0
      );

      // Hard rule 7.1a: Never place two tracks by the same primary artist back-to-back
      // when any other artist is available or when the queue already has tracks
      if (candPrimaryNorm === prevPrimaryNorm && (hasDifferentPrimaryAvailable || sequencedQueue.length > 0)) {
        continue;
      }

      // Hard rule 7.1a-cooldown: Enforce 2–3 song primary artist cooldown gap whenever eligible artists exist
      if (activeCooldownGap >= 2 && candPrimaryNorm && cooldownBlockedArtists.has(candPrimaryNorm)) {
        continue;
      }

      // Rule 7.1b: Avoid exceeding per-artist cap across primary OR featured artists when other relevant artists exist
      if (hasUnderCapArtistAvailable && maxCreditedCount >= maxPerArtistStandard) {
        continue;
      }

      const prevCompat = computePreviousTrackTransitionCompatibility(
        previousIdentity,
        item.identity
      );

      // Penalize back-to-back shared featured artist slightly so featured collaborators are also spaced out
      const sharesFeaturedWithPrev = candAllNorms.some((a) => prevAllNorms.includes(a));

      // Novelty rewards new artists not yet in the queue and controlled discovery tier alignment
      let novelty = maxCreditedCount === 0 ? 85 : maxCreditedCount === 1 ? 45 : 15;
      if (sharesFeaturedWithPrev) {
        novelty = Math.max(0, novelty - 25);
      }
      if (item.discoveryTier === preferredTierForSlot) {
        novelty = Math.min(100, novelty + 15);
      }

      const queueUtility =
        utilityWeights.seedSimilarity * item.breakdown.confidenceAdjustedScore +
        utilityWeights.previousTrackCompatibility * prevCompat +
        utilityWeights.appropriateNovelty * novelty;

      if (queueUtility > bestUtility) {
        bestUtility = queueUtility;
        bestIdx = i;
        bestPrevCompat = prevCompat;
        bestNovelty = novelty;
      }
    }

    if (bestIdx === -1) {
      // If no remaining candidate can be placed without creating consecutive same-artist repetition,
      // stop rather than stacking the same artist back-to-back at the end of the queue
      break;
    }

    const [chosen] = remaining.splice(bestIdx, 1);
    const chosenPrimaryNorm = normalizeSearchText(chosen.identity.primaryArtist);
    if (chosenPrimaryNorm) {
      recentPrimaryArtistsWindow.push(chosenPrimaryNorm);
    }
    for (const aNorm of getCreditedArtistNorms(chosen.identity)) {
      artistCountsInQueue.set(aNorm, (artistCountsInQueue.get(aNorm) || 0) + 1);
    }

    sequencedQueue.push(chosen.track);
    chosen.diagnosticRef.previousTrackCompatibility = bestPrevCompat;
    chosen.diagnosticRef.noveltyScore = bestNovelty;
    chosen.diagnosticRef.finalQueueUtilityScore = Math.round(bestUtility * 10) / 10;
    chosen.diagnosticRef.finalQueuePosition = sequencedQueue.length;
    previousIdentity = chosen.identity;
  }

  const report: RadioDiagnosticReport = {
    sessionId: `radio-${seedTrack.id}-${Date.now()}`,
    timestamp: new Date().toISOString(),
    seedTrack: {
      id: seedTrack.id,
      title: seedTrack.title,
      artist: seedTrack.artist,
      language: seedIdentity.language,
      subgenre: seedIdentity.subgenre,
      moods: seedIdentity.moods,
      arrangementStyle: seedIdentity.arrangementStyle,
    },
    totalCandidatesEvaluated: candidates.length,
    acceptedCount: sequencedQueue.length,
    rejectedCount: diagnosticEntries.filter((d) => d.decision === 'rejected').length,
    candidates: diagnosticEntries,
  };

  latestRadioDiagnosticReport = report;
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__VYBE_RADIO_DIAGNOSTICS__ = report;
  }

  return {
    stationTitle,
    seedTrack,
    seedIdentity,
    recommendations: sequencedQueue,
    diagnostics: report,
  };
}

// ============================================================================
// PHASE 14 — REPRESENTATIVE QUALITY BENCHMARK & RANKING METRICS
// ============================================================================

export interface RadioQualityMetrics {
  precisionAtK: number;
  recallAtK: number;
  ndcgAtK: number;
  duplicateRate: number;
  lowConfidenceRate: number;
  maxArtistConcentration: number;
}

/**
 * Evaluates standard information-retrieval and radio-quality metrics (Precision@K, Recall@K,
 * NDCG@K, Duplicate Rate, Low-Confidence Rate, and Max Artist Concentration) for a generated
 * radio output against ground-truth relevance grades (`0 = irrelevant`, `1 = moderate`, `2 = highly relevant`).
 */
export function evaluateRadioBenchmarkMetrics(
  output: GenerateRadioOutput,
  relevanceGrades: ReadonlyMap<string, 0 | 1 | 2>,
  k = 5
): RadioQualityMetrics {
  const topK = output.recommendations.slice(0, k);
  const effectiveK = Math.max(1, topK.length);

  let relevantInTopK = 0;
  let dcg = 0;

  for (let i = 0; i < topK.length; i++) {
    const track = topK[i];
    const grade = relevanceGrades.get(track.id) ?? 0;
    if (grade >= 1) {
      relevantInTopK++;
    }
    const gain = Math.pow(2, grade) - 1;
    dcg += gain / Math.log2(i + 2);
  }

  // Ideal DCG (IDCG@K)
  const allGradesSorted = Array.from(relevanceGrades.values()).sort((a, b) => b - a);
  const totalRelevantInPool = allGradesSorted.filter((g) => g >= 1).length;
  let idcg = 0;
  for (let i = 0; i < Math.min(k, allGradesSorted.length); i++) {
    const gain = Math.pow(2, allGradesSorted[i]) - 1;
    idcg += gain / Math.log2(i + 2);
  }

  // Duplicate rate in output recommendations
  let duplicateCount = 0;
  for (let i = 0; i < output.recommendations.length; i++) {
    for (let j = i + 1; j < output.recommendations.length; j++) {
      if (isSameRecording(output.recommendations[i], output.recommendations[j])) {
        duplicateCount++;
        break;
      }
    }
  }

  // Low-confidence recommendation rate
  const acceptedDiag = output.diagnostics.candidates.filter(
    (c) => c.finalQueuePosition !== null
  );
  const lowConfCount = acceptedDiag.filter((c) => c.confidenceTier === 'low').length;

  // Artist concentration
  const artistCounts = new Map<string, number>();
  for (const t of output.recommendations) {
    const pArtist = normalizeSearchText(extractNormalizedTrackIdentity(t).primaryArtist);
    artistCounts.set(pArtist, (artistCounts.get(pArtist) || 0) + 1);
  }
  const maxArtistCount =
    artistCounts.size > 0 ? Math.max(...Array.from(artistCounts.values())) : 0;

  return {
    precisionAtK:
      topK.length > 0 ? Math.round((relevantInTopK / effectiveK) * 100) / 100 : 0,
    recallAtK:
      totalRelevantInPool > 0
        ? Math.round((relevantInTopK / totalRelevantInPool) * 100) / 100
        : 1,
    ndcgAtK: idcg > 0 ? Math.round((dcg / idcg) * 100) / 100 : 0,
    duplicateRate:
      output.recommendations.length > 0
        ? Math.round((duplicateCount / output.recommendations.length) * 100) / 100
        : 0,
    lowConfidenceRate:
      acceptedDiag.length > 0
        ? Math.round((lowConfCount / acceptedDiag.length) * 100) / 100
        : 0,
    maxArtistConcentration:
      output.recommendations.length > 0
        ? Math.round((maxArtistCount / output.recommendations.length) * 100) / 100
        : 0,
  };
}

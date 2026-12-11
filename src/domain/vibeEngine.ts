import { Track } from './musicLogic';
import {
  GenreHierarchyNode,
  NormalizedTrackIdentity,
  extractNormalizedTrackIdentity,
} from './radioEngine';

export type VibeCluster =
  | 'mellow_romantic'
  | 'acoustic_chill'
  | 'melancholic_sufi'
  | 'midtempo_groove'
  | 'upbeat_dance'
  | 'aggressive_rap';

export type PrimaryVibeBucket =
  | 'ROMANTIC_SAD'
  | 'HIP_HOP_AGGRESSIVE'
  | 'DANCE_PARTY'
  | 'CHILL_ACOUSTIC';

export type EnergyTier = 'low' | 'mid' | 'high';

export interface TrackVibeProfile {
  cluster: VibeCluster;
  vibeBucket: PrimaryVibeBucket;
  energyTier: EnergyTier;
  label: string;
  estimatedEnergy: number; // 0..1
  estimatedBpm: number; // BPM estimate for continuity scoring (never mutates track.bpm)
  isExplicitEnergy: boolean;
  isExplicitBpm: boolean;
  primaryLanguage: string | null;
  subgenre: GenreHierarchyNode;
  moodTags: string[];
  releaseYear: number | null;
  isAggressiveOrLoud: boolean;
  isCalmOrRomantic: boolean;
}

export interface SessionVibeFeedback {
  skippedTrackIds: Set<string>;
  skippedArtists: Map<string, number>;
  skippedSubgenres: Map<GenreHierarchyNode, number>;
  skippedClusters: Map<VibeCluster, number>;
  skippedMoods: Map<string, number>;
  sessionLanguages: Set<string>;
  sessionClusters: Set<VibeCluster>;
  earlySkipCount: number;
}

export interface EarlySkipSignalResult {
  triggered: boolean;
  penalizedCluster: VibeCluster | null;
  penalizedSubgenre: GenreHierarchyNode | null;
  penalizedArtist: string | null;
}

export interface VibeSimilarityBreakdown {
  clusterContinuityScore: number;
  tempoEnergyScore: number;
  languageSubgenreScore: number;
  moodAlignmentScore: number;
  eraProximityScore: number;
  sessionPenalty: number;
}

export interface VibeSimilarityResult {
  score: number; // 0..100
  isVibeCompatible: boolean;
  hardBlocked: boolean;
  blockReason:
    | null
    | 'vibe_energy_clash'
    | 'language_mismatch'
    | 'era_mismatch'
    | 'session_skipped_track'
    | 'session_skipped_vibe'
    | 'session_skipped_artist';
  seedProfile: TrackVibeProfile;
  candidateProfile: TrackVibeProfile;
  breakdown: VibeSimilarityBreakdown;
}

export const EARLY_SKIP_THRESHOLD_SEC = 20;

const CLUSTER_METADATA: Record<
  VibeCluster,
  {
    label: string;
    vibeBucket: PrimaryVibeBucket;
    energyTier: EnergyTier;
    defaultEnergy: number;
    defaultBpm: number;
  }
> = {
  mellow_romantic: {
    label: 'Romantic & Mellow',
    vibeBucket: 'ROMANTIC_SAD',
    energyTier: 'low',
    defaultEnergy: 0.34,
    defaultBpm: 80,
  },
  acoustic_chill: {
    label: 'Acoustic & Chill',
    vibeBucket: 'CHILL_ACOUSTIC',
    energyTier: 'low',
    defaultEnergy: 0.28,
    defaultBpm: 78,
  },
  melancholic_sufi: {
    label: 'Soulful & Emotional',
    vibeBucket: 'ROMANTIC_SAD',
    energyTier: 'low',
    defaultEnergy: 0.3,
    defaultBpm: 74,
  },
  midtempo_groove: {
    label: 'Smooth Mid-Tempo',
    vibeBucket: 'CHILL_ACOUSTIC',
    energyTier: 'mid',
    defaultEnergy: 0.54,
    defaultBpm: 98,
  },
  upbeat_dance: {
    label: 'Upbeat & Dance',
    vibeBucket: 'DANCE_PARTY',
    energyTier: 'high',
    defaultEnergy: 0.83,
    defaultBpm: 122,
  },
  aggressive_rap: {
    label: 'Hip-Hop & Rap',
    vibeBucket: 'HIP_HOP_AGGRESSIVE',
    energyTier: 'high',
    defaultEnergy: 0.86,
    defaultBpm: 106,
  },
};

const AGGRESSIVE_RAP_PATTERNS: RegExp[] = [
  /\b(rap|hip[\s-]?hop|trap|drill|gangsta|gang|diss|cypher|freestyle|808|phonk|metal|hard rock|heavy bass|bass boosted|bars|52 bars|295|8 asle|asla|bandook|velly|badass|headliner|moosetape|king shit|cheques|still rollin|winning speech|chobbar|levels|brown munde|hood ambience|c walk|g\.?o\.?a\.?t\.?|wavy|antidote|ceo|luxury|jackpot|brownie|louie v|baba marley|california love|huthiyar|hathyar|hathiyaar|flower|bermuda triangle|area 51|street dreams|bipolar|daku|old skool|same beef|so high|bambiha bole|last ride|elevated|on top|dior|sit down son|loaded|white brown black)\b/i,
  /\b(sidhu moose wala|seedhe maut|krsna|kr\$na|divine|mc stan|raftaar|eminem|travis scott|kendrick|drake|future|21 savage|playboi carti|metro boomin|navaan sandhu|wazir patar|sukha|prem dhillon|shubh|arjan dhillon|karan aujla|cheema y|gur sidhu|jassa dhillon|chani nattan|dhanda nyoliwala|tegi pannu|gurinder gill|mxrci|ikky|manni sandhu|nseeb|sultaan|bohemia|korala maan|raf saperra|nirvair pannu|bhalwaan|byg byrd|karan randhawa|r nait|mankirt aulakh)\b/i,
];

const UPBEAT_DANCE_PATTERNS: RegExp[] = [
  /\b(edm|dubstep|techno|rave|club mix|club|party|bhangra|dance|remix|dj mix|mashup|tauba tauba|kala chashma|kar gayi chull|bom diggy|car nachdi|nachdi|nachde|bijlee bijlee|kya baat ay|naah|lahore|high rated gabru|suit suit|patiala peg|laembadgini|daru badnaam|pasand jatt di|jaani tera naa|kurta pajama|jatt|jatti|gabru|badshah|honey singh|yo yo honey singh|gippy grewal|harrdy sandhu|guru randhawa|sunanda sharma|jassie gill|millind gaba|mika singh|martin garrix|calvin harris|marshmello|skrillex|david guetta|hardwell|workout|gym|hype|banger)\b/i,
];

const ROMANTIC_MELLOW_TRACK_PATTERNS: RegExp[] = [
  /\b(romantic|ballad|love song|love|slowed|softly|lover|with you|admiring you|tum hi ho|kesariya|apna bana le|shayad|raataan lambiyan|mast magan|satranga|ve kamleya|pehle bhi main|sajni|heeriye|hawayein|kabira|ishq|pyaar|mohabbat|dil|mahiya|sohneya|akhiyaan|perfect|photograph|thinking out loud|all of me|until i found you|a thousand years|can't help falling|make you feel my love|tera ban jaunga|zaalima|gerua|enna sona|kaise hua|tujhe kitna chahne|jab tak|o maahi|chaleya|khuda jaane|pehli nazar|tere bin|jeene laga hoon|tu jaane na|raabta|samjhawan|waalian|tu hi ah|soch|backbone|tere hawale|phir kabhi|qaafirana|ranjha|kabhii tumhhe|hamdard|sun raha hai|chahun main ya naa|khaab|temporary pyar)\b/i,
];

const ACOUSTIC_CHILL_TRACK_PATTERNS: RegExp[] = [
  /\b(acoustic|unplugged|lo[\s-]?fi|lofi|chill|mellow|peaceful|calm|ambient|sleep|study|dreamy|piano|guitar|strings|lullaby|husn|baarishein|alag aasmaan|gul|kasoor|cold\/mess|cold mess|kho gaye hum kahan|wishes|khayaal|tu aake dekhle|ocean eyes|lovely|slow dancing|sunset|midnight|rain)\b/i,
];

const MELANCHOLIC_SUFI_TRACK_PATTERNS: RegExp[] = [
  /\b(sufi|ghazal|qawwali|sad|heartbreak|titliaan|titliyan|titliaan warga|yaarr ni milyaa|yaar ni milya|qismat|filhall|filhaal|mann bharrya|channa mereya|bekhayali|agar tum saath ho|pachtaoge|bewafa|judaa|judaai|dard|khairiyat|tera zikr|afsos|shikayat|bedardeya|kun faya kun|teri mitti|nadaan parindey|afreen afreen|challa|heer|jugni|joker|baatein ye kabhi na|classical|raga|sitar|flute|instrumental)\b/i,
];

const ROMANTIC_ARTIST_PATTERNS: RegExp[] = [
  /\b(arijit singh|atif aslam|shreya ghoshal|sonu nigam|vishal mishra|jubin nautiyal|darshan raval|mohit chauhan|armaan malik|palak muchhal|tulsi kumar|kk|amrinder gill|harnoor|prophec|prophecee|gurnam bhullar|akhil|prabh gill|ed sheeran|john legend|adele|sam smith|lana del rey|stephen sanchez|bruno major|laufey)\b/i,
];

const ACOUSTIC_CHILL_ARTIST_PATTERNS: RegExp[] = [
  /\b(anuv jain|prateek kuhad|aditya rikhari|talwiinder|mitraz|hasan raheem|zaeden|when chai met toast|the local train|ritviz|cigarettes after sex|bon iver|phoebe bridgers|billie eilish|clairo|men i trust|khruangbin|norah jones|john mayer|jack johnson)\b/i,
];

const MELANCHOLIC_SUFI_ARTIST_PATTERNS: RegExp[] = [
  /\b(satinder sartaaj|rahat fateh ali khan|nusrat fateh ali khan|kailash kher|b praak|jaani|afsana khan|hustinder|javed ali|rekha bhardwaj|kavita seth|kanwar grewal|gurdas maan|nirmaan)\b/i,
];

function normalizeText(value: string | null | undefined): string {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getNormalizedPrimaryArtist(track: Track): string {
  const raw = track.primaryArtist || track.artist.split(',')[0] || track.artist || '';
  return normalizeText(raw);
}

function getAllNormalizedCredits(track: Track): string[] {
  const rawList: string[] = [];
  if (track.primaryArtist) rawList.push(track.primaryArtist);
  if (Array.isArray(track.artists)) rawList.push(...track.artists);
  else if (track.artist) rawList.push(...track.artist.split(/,|&|\bfeat\.?\b|\bft\.?\b/i));
  if (Array.isArray(track.featuredArtists)) rawList.push(...track.featuredArtists);
  if (Array.isArray(track.musicDirectors)) rawList.push(...track.musicDirectors);
  return Array.from(new Set(rawList.map((s) => normalizeText(s)).filter((s) => s.length >= 2)));
}

export function extractValidReleaseYear(track: Track): number | null {
  if (typeof track.releaseYear === 'number' && track.releaseYear >= 1950 && track.releaseYear <= 2030) {
    return track.releaseYear;
  }
  if (typeof track.releaseDate === 'string' && track.releaseDate.trim()) {
    const match = track.releaseDate.match(/\b(19|20)\d{2}\b/);
    if (match) {
      const y = Number(match[0]);
      if (y >= 1950 && y <= 2030) return y;
    }
  }
  return null;
}

export function createSessionVibeFeedback(): SessionVibeFeedback {
  return {
    skippedTrackIds: new Set<string>(),
    skippedArtists: new Map<string, number>(),
    skippedSubgenres: new Map<GenreHierarchyNode, number>(),
    skippedClusters: new Map<VibeCluster, number>(),
    skippedMoods: new Map<string, number>(),
    sessionLanguages: new Set<string>(),
    sessionClusters: new Set<VibeCluster>(),
    earlySkipCount: 0,
  };
}

/**
 * Extracts a deterministic vibe & acoustic energy profile for a track,
 * mapping every track into one of 4 primary vibe buckets:
 * `ROMANTIC_SAD`, `HIP_HOP_AGGRESSIVE`, `DANCE_PARTY`, or `CHILL_ACOUSTIC`.
 * Song-level cues (title, album, genre, mood, explicit energy/acousticness/BPM)
 * take precedence over artist defaults so a soft romantic song by a versatile artist
 * (e.g., "Titliaan", "Softly", "Lover") is classified accurately by the track itself.
 */
export function extractTrackVibeProfile(
  track: Track,
  providedIdentity?: NormalizedTrackIdentity
): TrackVibeProfile {
  const identity = providedIdentity || extractNormalizedTrackIdentity(track);
  const trackText = normalizeText(`${track.title} ${track.album} ${track.genre} ${track.mood}`);
  const artistText = normalizeText(
    `${track.artist} ${(track.musicDirectors || []).join(' ')}`
  );
  const fullText = `${trackText} ${artistText}`.trim();

  const hasExplicitEnergy =
    typeof track.energy === 'number' && Number.isFinite(track.energy);
  const hasExplicitBpm =
    typeof track.bpm === 'number' && Number.isFinite(track.bpm) && track.bpm > 0;
  const hasExplicitAcoustic =
    typeof track.acousticness === 'number' && Number.isFinite(track.acousticness);

  // Track-level cues (title/album/genre/mood) FIRST
  const trackIsRomantic = ROMANTIC_MELLOW_TRACK_PATTERNS.some((rx) => rx.test(trackText));
  const trackIsAcousticChill = ACOUSTIC_CHILL_TRACK_PATTERNS.some((rx) => rx.test(trackText));
  const trackIsMelancholicSufi = MELANCHOLIC_SUFI_TRACK_PATTERNS.some((rx) => rx.test(trackText));
  const trackIsUpbeatDance = UPBEAT_DANCE_PATTERNS.some((rx) => rx.test(trackText));
  const trackIsAggressiveRap = AGGRESSIVE_RAP_PATTERNS[0].test(trackText);

  // Artist-level cues (secondary when track-level cues are neutral)
  const artistIsRomantic = ROMANTIC_ARTIST_PATTERNS.some((rx) => rx.test(artistText));
  const artistIsAcousticChill = ACOUSTIC_CHILL_ARTIST_PATTERNS.some((rx) => rx.test(artistText));
  const artistIsMelancholicSufi = MELANCHOLIC_SUFI_ARTIST_PATTERNS.some((rx) => rx.test(artistText));
  const artistIsAggressiveRap = AGGRESSIVE_RAP_PATTERNS[1].test(artistText);
  const artistIsUpbeatDance = UPBEAT_DANCE_PATTERNS.some((rx) => rx.test(artistText));

  let cluster: VibeCluster | null = null;

  // 1. Explicit audio feature overrides when very strong
  if (hasExplicitEnergy && (track.energy as number) <= 0.44) {
    if (trackIsAcousticChill || (hasExplicitAcoustic && (track.acousticness as number) >= 0.65)) {
      cluster = 'acoustic_chill';
    } else if (trackIsMelancholicSufi) {
      cluster = 'melancholic_sufi';
    } else {
      cluster = 'mellow_romantic';
    }
  } else if (hasExplicitEnergy && (track.energy as number) >= 0.78) {
    cluster =
      trackIsUpbeatDance ||
      identity.subgenre === 'global-electronic-edm' ||
      identity.subgenre === 'hindi-pop-dance' ||
      identity.subgenre === 'punjabi-pop-bhangra'
        ? 'upbeat_dance'
        : 'aggressive_rap';
  }

  // 2. Track-level lexical cues (song overrides artist!)
  if (!cluster) {
    if (trackIsAcousticChill && !trackIsUpbeatDance && !trackIsAggressiveRap) {
      cluster = 'acoustic_chill';
    } else if (trackIsMelancholicSufi && !trackIsUpbeatDance && !trackIsAggressiveRap) {
      cluster = 'melancholic_sufi';
    } else if (trackIsRomantic && !trackIsUpbeatDance && !trackIsAggressiveRap) {
      cluster = 'mellow_romantic';
    } else if (trackIsAggressiveRap && !trackIsUpbeatDance) {
      cluster = 'aggressive_rap';
    } else if (trackIsUpbeatDance) {
      cluster = 'upbeat_dance';
    } else if (trackIsAggressiveRap) {
      cluster = 'aggressive_rap';
    }
  }

  // 3. Subgenre & artist-level baseline
  if (!cluster) {
    switch (identity.subgenre) {
      case 'hindi-romantic-ballad':
      case 'punjabi-romantic-melodic':
        cluster = 'mellow_romantic';
        break;
      case 'hindi-indie-acoustic':
      case 'hindi-lofi-chill':
      case 'punjabi-chill-lofi':
      case 'global-indie-acoustic':
        cluster = 'acoustic_chill';
        break;
      case 'hindi-sufi-folk':
      case 'hindi-sad-melancholic':
      case 'punjabi-sufi-folk':
      case 'punjabi-sad-emotional':
      case 'indian-classical-instrumental':
        cluster = 'melancholic_sufi';
        break;
      case 'punjabi-hiphop':
      case 'hindi-hiphop-rap':
      case 'global-hiphop-rnb':
      case 'global-rock-anthemic':
        cluster = artistIsRomantic ? 'mellow_romantic' : 'aggressive_rap';
        break;
      case 'punjabi-pop-bhangra':
      case 'hindi-pop-dance':
      case 'global-electronic-edm':
      case 'south-indian-film':
        cluster = 'upbeat_dance';
        break;
      case 'global-pop':
      default: {
        if (artistIsAcousticChill) {
          cluster = 'acoustic_chill';
        } else if (artistIsMelancholicSufi) {
          cluster = 'melancholic_sufi';
        } else if (artistIsRomantic) {
          cluster = 'mellow_romantic';
        } else if (artistIsAggressiveRap) {
          cluster = 'aggressive_rap';
        } else if (artistIsUpbeatDance) {
          cluster = 'upbeat_dance';
        } else if (/\b(upbeat|energetic|party|hype|workout)\b/i.test(fullText)) {
          cluster = 'upbeat_dance';
        } else if (/\b(slow|soft|chill|mellow|calm|romantic|sad)\b/i.test(fullText)) {
          cluster = 'mellow_romantic';
        } else {
          cluster = 'midtempo_groove';
        }
        break;
      }
    }
  }

  const meta = CLUSTER_METADATA[cluster];

  // Estimate energy and BPM honestly inside VibeProfile (never mutating Track.bpm or identity.bpm)
  let estimatedEnergy = hasExplicitEnergy ? (track.energy as number) : meta.defaultEnergy;
  if (!hasExplicitEnergy) {
    if (track.isRemix) estimatedEnergy = Math.min(0.96, estimatedEnergy + 0.16);
    if (/\b(acoustic|unplugged|slowed|lofi|lo-fi|piano)\b/i.test(trackText)) {
      estimatedEnergy = Math.max(0.14, estimatedEnergy - 0.1);
    }
    if (/\b(bass|808|trap|drill|club|edm|metal)\b/i.test(trackText)) {
      estimatedEnergy = Math.min(0.97, estimatedEnergy + 0.08);
    }
  }

  let estimatedBpm = hasExplicitBpm ? (track.bpm as number) : meta.defaultBpm;
  if (!hasExplicitBpm && track.isRemix) {
    estimatedBpm = Math.min(132, estimatedBpm + 18);
  }

  const moodTags = new Set<string>(identity.moods.map((m) => m.toLowerCase()));
  if (cluster === 'mellow_romantic') moodTags.add('romantic');
  if (cluster === 'acoustic_chill') moodTags.add('chill');
  if (cluster === 'melancholic_sufi') moodTags.add('emotional');
  if (cluster === 'upbeat_dance') moodTags.add('energetic');
  if (cluster === 'aggressive_rap') moodTags.add('aggressive');

  const resolvedYear = identity.releaseYear ?? extractValidReleaseYear(track);

  return {
    cluster,
    vibeBucket: meta.vibeBucket,
    energyTier: meta.energyTier,
    label: meta.label,
    estimatedEnergy: Math.max(0, Math.min(1, Number(estimatedEnergy.toFixed(3)))),
    estimatedBpm: Math.round(estimatedBpm),
    isExplicitEnergy: hasExplicitEnergy,
    isExplicitBpm: hasExplicitBpm,
    primaryLanguage: identity.language,
    subgenre: identity.subgenre,
    moodTags: Array.from(moodTags),
    releaseYear: resolvedYear,
    isAggressiveOrLoud:
      meta.vibeBucket === 'HIP_HOP_AGGRESSIVE' || meta.vibeBucket === 'DANCE_PARTY',
    isCalmOrRomantic:
      meta.vibeBucket === 'ROMANTIC_SAD' ||
      cluster === 'mellow_romantic' ||
      cluster === 'acoustic_chill' ||
      cluster === 'melancholic_sufi',
  };
}

/**
 * Returns the primary 4-bucket vibe classification for a track:
 * `ROMANTIC_SAD` | `HIP_HOP_AGGRESSIVE` | `DANCE_PARTY` | `CHILL_ACOUSTIC`.
 */
export function getPrimaryVibeBucket(
  track: Track,
  providedIdentity?: NormalizedTrackIdentity
): PrimaryVibeBucket {
  return extractTrackVibeProfile(track, providedIdentity).vibeBucket;
}

/**
 * Returns true whenever `nextTrack` belongs to a different primary vibe bucket
 * than `previousTrack` (used to trigger fresh Autoplay queue regeneration on vibe change).
 */
export function hasVibeBucketChanged(
  previousTrack: Track | null | undefined,
  nextTrack: Track | null | undefined
): boolean {
  if (!previousTrack || !nextTrack) return false;
  return getPrimaryVibeBucket(previousTrack) !== getPrimaryVibeBucket(nextTrack);
}

/**
 * Era / Release Year Proximity Scorer (0..100):
 * - Boosts tracks released within ±2 years of the seed track (e.g., 2024–2026 for a 2026 track).
 * - Heavily penalizes tracks older than 4–5 years unless they share an exact primary artist,
 *   featured artist, or producer/music director with the seed track.
 */
export function computeEraProximityScore(
  seedTrack: Track,
  candidateTrack: Track,
  seedYearOverride?: number | null,
  candYearOverride?: number | null
): {
  score: number;
  yearDiff: number | null;
  sharesExactArtistOrProducer: boolean;
  isStaleLegacyMismatch: boolean;
} {
  const seedCredits = getAllNormalizedCredits(seedTrack);
  const candCredits = getAllNormalizedCredits(candidateTrack);
  const sharesExactArtistOrProducer = seedCredits.some(
    (c) => c.length >= 3 && candCredits.includes(c)
  );

  const seedYear = seedYearOverride ?? extractValidReleaseYear(seedTrack);
  const candYear = candYearOverride ?? extractValidReleaseYear(candidateTrack);

  if (!seedYear || !candYear) {
    return {
      score: 68,
      yearDiff: null,
      sharesExactArtistOrProducer,
      isStaleLegacyMismatch: false,
    };
  }

  const yearDiff = Math.abs(seedYear - candYear);
  const isCandidateMuchOlder = seedYear >= 2023 && seedYear - candYear >= 5;

  if (yearDiff <= 2) {
    return {
      score: yearDiff === 0 ? 100 : yearDiff === 1 ? 97 : 94,
      yearDiff,
      sharesExactArtistOrProducer,
      isStaleLegacyMismatch: false,
    };
  }
  if (yearDiff === 3) {
    return {
      score: 76,
      yearDiff,
      sharesExactArtistOrProducer,
      isStaleLegacyMismatch: false,
    };
  }
  if (yearDiff === 4) {
    return {
      score: sharesExactArtistOrProducer ? 82 : 42,
      yearDiff,
      sharesExactArtistOrProducer,
      isStaleLegacyMismatch: false,
    };
  }

  // 5+ years gap: exempt exact artist/featured/producer matches, heavily penalize unrelated legacy tracks
  if (sharesExactArtistOrProducer) {
    return {
      score: 72,
      yearDiff,
      sharesExactArtistOrProducer,
      isStaleLegacyMismatch: false,
    };
  }

  return {
    score: yearDiff >= 7 ? 8 : 16,
    yearDiff,
    sharesExactArtistOrProducer,
    isStaleLegacyMismatch: isCandidateMuchOlder,
  };
}

/**
 * Records a strong negative vibe signal when the user skips a suggested track
 * within the first 15–20 seconds.
 */
export function recordEarlySkipVibeSignal(
  feedback: SessionVibeFeedback,
  skippedTrack: Track,
  listenedSeconds: number,
  seedTrack?: Track | null
): EarlySkipSignalResult {
  if (!Number.isFinite(listenedSeconds) || listenedSeconds > EARLY_SKIP_THRESHOLD_SEC) {
    return {
      triggered: false,
      penalizedCluster: null,
      penalizedSubgenre: null,
      penalizedArtist: null,
    };
  }

  const skippedProfile = extractTrackVibeProfile(skippedTrack);
  const seedProfile = seedTrack ? extractTrackVibeProfile(seedTrack) : null;
  const artistKey = getNormalizedPrimaryArtist(skippedTrack);

  feedback.skippedTrackIds.add(skippedTrack.id);
  feedback.earlySkipCount += 1;

  if (artistKey) {
    feedback.skippedArtists.set(artistKey, (feedback.skippedArtists.get(artistKey) || 0) + 1);
  }

  // Always record skipped subgenre & cluster; when it differs from the seed's vibe, weight it immediately at 2x
  const clusterWeight = seedProfile && seedProfile.cluster !== skippedProfile.cluster ? 2 : 1;
  const subgenreWeight = seedProfile && seedProfile.subgenre !== skippedProfile.subgenre ? 2 : 1;

  feedback.skippedClusters.set(
    skippedProfile.cluster,
    (feedback.skippedClusters.get(skippedProfile.cluster) || 0) + clusterWeight
  );
  if (skippedProfile.subgenre !== 'unknown') {
    feedback.skippedSubgenres.set(
      skippedProfile.subgenre,
      (feedback.skippedSubgenres.get(skippedProfile.subgenre) || 0) + subgenreWeight
    );
  }

  for (const mood of skippedProfile.moodTags) {
    if (!seedProfile || !seedProfile.moodTags.includes(mood)) {
      feedback.skippedMoods.set(mood, (feedback.skippedMoods.get(mood) || 0) + 1);
    }
  }

  return {
    triggered: true,
    penalizedCluster: skippedProfile.cluster,
    penalizedSubgenre: skippedProfile.subgenre,
    penalizedArtist: artistKey || null,
  };
}

/**
 * Records positive session listening signals (e.g., played >= 25s or completed)
 * so intentional multi-language or multi-vibe sessions are respected.
 */
export function recordPositiveSessionTrack(
  feedback: SessionVibeFeedback,
  track: Track
): void {
  const profile = extractTrackVibeProfile(track);
  if (profile.primaryLanguage) {
    feedback.sessionLanguages.add(profile.primaryLanguage);
  }
  feedback.sessionClusters.add(profile.cluster);
}

const CLUSTER_CONTINUITY_MATRIX: Record<VibeCluster, Record<VibeCluster, number>> = {
  mellow_romantic: {
    mellow_romantic: 100,
    acoustic_chill: 88,
    melancholic_sufi: 86,
    midtempo_groove: 56,
    upbeat_dance: 6,
    aggressive_rap: 4,
  },
  acoustic_chill: {
    mellow_romantic: 88,
    acoustic_chill: 100,
    melancholic_sufi: 86,
    midtempo_groove: 56,
    upbeat_dance: 6,
    aggressive_rap: 4,
  },
  melancholic_sufi: {
    mellow_romantic: 86,
    acoustic_chill: 86,
    melancholic_sufi: 100,
    midtempo_groove: 48,
    upbeat_dance: 6,
    aggressive_rap: 4,
  },
  midtempo_groove: {
    mellow_romantic: 68,
    acoustic_chill: 64,
    melancholic_sufi: 54,
    midtempo_groove: 100,
    upbeat_dance: 40,
    aggressive_rap: 35,
  },
  upbeat_dance: {
    mellow_romantic: 10,
    acoustic_chill: 8,
    melancholic_sufi: 6,
    midtempo_groove: 58,
    upbeat_dance: 100,
    aggressive_rap: 36,
  },
  aggressive_rap: {
    mellow_romantic: 8,
    acoustic_chill: 6,
    melancholic_sufi: 4,
    midtempo_groove: 38,
    upbeat_dance: 24,
    aggressive_rap: 100,
  },
};

function computeTempoEnergyContinuity(
  seed: TrackVibeProfile,
  cand: TrackVibeProfile
): number {
  const energyDelta = Math.abs(seed.estimatedEnergy - cand.estimatedEnergy);
  // Smooth steep decay: delta 0 => 100, 0.15 => 82, 0.30 => 52, 0.50 => 12
  const energyScore = Math.max(0, Math.round(100 * Math.exp(-Math.pow(energyDelta / 0.34, 1.8))));

  const bpmA = seed.estimatedBpm;
  const bpmB = cand.estimatedBpm;
  const bpmDiff = Math.min(
    Math.abs(bpmA - bpmB),
    Math.abs(bpmA - bpmB * 2),
    Math.abs(bpmA * 2 - bpmB)
  );
  const bpmScore = Math.max(0, Math.round(100 * Math.exp(-Math.pow(bpmDiff / 28, 1.5))));

  return Math.round(energyScore * 0.65 + bpmScore * 0.35);
}

function computeLanguageSubgenreAlignment(
  seed: TrackVibeProfile,
  cand: TrackVibeProfile,
  sessionFeedback?: SessionVibeFeedback,
  allowCandidateLanguage = false
): { score: number; hardLanguageMismatch: boolean } {
  const seedLang = seed.primaryLanguage;
  const candLang = cand.primaryLanguage;
  const sessionMixesCandidateLang =
    allowCandidateLanguage ||
    Boolean(candLang && sessionFeedback && sessionFeedback.sessionLanguages.has(candLang));

  let langScore = 72;
  let hardLanguageMismatch = false;

  if (seedLang && candLang) {
    if (seedLang === candLang) {
      langScore = 100;
    } else if (sessionMixesCandidateLang) {
      langScore = 82;
    } else if (
      (seedLang === 'hindi' && candLang === 'punjabi') ||
      (seedLang === 'punjabi' && candLang === 'hindi') ||
      (seedLang === 'hindi' && candLang === 'urdu') ||
      (seedLang === 'urdu' && candLang === 'hindi')
    ) {
      langScore = 66;
    } else if (
      ['tamil', 'telugu', 'malayalam', 'kannada', 'bhojpuri', 'marathi', 'bengali'].includes(
        candLang
      ) &&
      seedLang !== candLang
    ) {
      langScore = 0;
      hardLanguageMismatch = true;
    } else if (seedLang === 'english' && !['english'].includes(candLang)) {
      langScore = 18;
      hardLanguageMismatch = true;
    } else if (['hindi', 'punjabi'].includes(seedLang) && candLang === 'english') {
      // Only allow English with Hindi/Punjabi if session explicitly mixes English
      langScore = 24;
      hardLanguageMismatch = true;
    } else {
      langScore = 20;
      hardLanguageMismatch = true;
    }
  }

  let subgenreScore = 68;
  if (seed.subgenre !== 'unknown' && cand.subgenre !== 'unknown') {
    if (seed.subgenre === cand.subgenre) {
      subgenreScore = 100;
    } else if (seed.vibeBucket === cand.vibeBucket) {
      subgenreScore = 86;
    } else if (
      (seed.vibeBucket === 'ROMANTIC_SAD' && cand.vibeBucket === 'CHILL_ACOUSTIC') ||
      (seed.vibeBucket === 'CHILL_ACOUSTIC' && cand.vibeBucket === 'ROMANTIC_SAD')
    ) {
      subgenreScore = 80;
    } else {
      subgenreScore = 16;
    }
  }

  return {
    score: Math.round(langScore * 0.58 + subgenreScore * 0.42),
    hardLanguageMismatch,
  };
}

/**
 * Vibe Similarity Scorer:
 * Enforces Hard Vibe Lock across the 4 primary vibe buckets (`ROMANTIC_SAD`, `CHILL_ACOUSTIC`,
 * `HIP_HOP_AGGRESSIVE`, `DANCE_PARTY`), tempo/energy continuity, language/sub-genre alignment,
 * release-year era proximity, and live session early-skip (<=20s) negative signals.
 */
export function scoreVibeSimilarity(
  seedTrack: Track,
  candidateTrack: Track,
  sessionFeedback?: SessionVibeFeedback,
  options?: {
    seedIdentity?: NormalizedTrackIdentity;
    candidateIdentity?: NormalizedTrackIdentity;
    allowCandidateLanguage?: boolean;
  }
): VibeSimilarityResult {
  const seedProfile = extractTrackVibeProfile(seedTrack, options?.seedIdentity);
  const candidateProfile = extractTrackVibeProfile(
    candidateTrack,
    options?.candidateIdentity
  );

  const clusterContinuityScore =
    CLUSTER_CONTINUITY_MATRIX[seedProfile.cluster][candidateProfile.cluster];
  const tempoEnergyScore = computeTempoEnergyContinuity(seedProfile, candidateProfile);
  const { score: languageSubgenreScore, hardLanguageMismatch } =
    computeLanguageSubgenreAlignment(
      seedProfile,
      candidateProfile,
      sessionFeedback,
      Boolean(options?.allowCandidateLanguage)
    );

  const eraProximity = computeEraProximityScore(
    seedTrack,
    candidateTrack,
    seedProfile.releaseYear,
    candidateProfile.releaseYear
  );

  const seedMoodSet = new Set(seedProfile.moodTags);
  const sharedMoods = candidateProfile.moodTags.filter((m) => seedMoodSet.has(m)).length;
  const totalMoodUnion = new Set([...seedProfile.moodTags, ...candidateProfile.moodTags]).size;
  const moodAlignmentScore =
    totalMoodUnion > 0
      ? Math.round(
          (sharedMoods / totalMoodUnion) * 75 +
            (seedProfile.isCalmOrRomantic === candidateProfile.isCalmOrRomantic ? 25 : 0)
        )
      : 50;

  let hardBlocked = false;
  let blockReason: VibeSimilarityResult['blockReason'] = null;

  const sessionMixesBothTiers = Boolean(
    sessionFeedback &&
      sessionFeedback.sessionClusters.has(seedProfile.cluster) &&
      sessionFeedback.sessionClusters.has(candidateProfile.cluster) &&
      sessionFeedback.sessionClusters.size >= 2
  );

  const seedBucket = seedProfile.vibeBucket;
  const candBucket = candidateProfile.vibeBucket;

  // 1. HARD VIBE LOCK (Zero Jarring Mood Jumps):
  // - ROMANTIC_SAD or CHILL_ACOUSTIC strictly excludes HIP_HOP_AGGRESSIVE and DANCE_PARTY!
  // - HIP_HOP_AGGRESSIVE strictly excludes ROMANTIC_SAD / CHILL_ACOUSTIC and unrelated DANCE_PARTY pop/bhangra!
  // - DANCE_PARTY strictly excludes ROMANTIC_SAD / CHILL_ACOUSTIC!
  if (
    (seedBucket === 'ROMANTIC_SAD' || seedBucket === 'CHILL_ACOUSTIC') &&
    (candBucket === 'HIP_HOP_AGGRESSIVE' || candBucket === 'DANCE_PARTY')
  ) {
    hardBlocked = true;
    blockReason = 'vibe_energy_clash';
  } else if (
    seedBucket === 'HIP_HOP_AGGRESSIVE' &&
    (candBucket === 'ROMANTIC_SAD' || candBucket === 'CHILL_ACOUSTIC') &&
    !sessionMixesBothTiers
  ) {
    hardBlocked = true;
    blockReason = 'vibe_energy_clash';
  } else if (
    seedBucket === 'HIP_HOP_AGGRESSIVE' &&
    candBucket === 'DANCE_PARTY' &&
    !sessionMixesBothTiers &&
    !eraProximity.sharesExactArtistOrProducer &&
    !(options?.allowCandidateLanguage && candidateProfile.primaryLanguage !== seedProfile.primaryLanguage)
  ) {
    // Strictly separate Hip-Hop / Gangsta Rap / Trap from Commercial Pop / Bhangra (e.g. "Bijlee Bijlee", "Car Nachdi")
    hardBlocked = true;
    blockReason = 'vibe_energy_clash';
  } else if (
    seedBucket === 'DANCE_PARTY' &&
    (candBucket === 'ROMANTIC_SAD' || candBucket === 'CHILL_ACOUSTIC') &&
    !sessionMixesBothTiers
  ) {
    hardBlocked = true;
    blockReason = 'vibe_energy_clash';
  } else if (hardLanguageMismatch) {
    hardBlocked = true;
    blockReason = 'language_mismatch';
  }

  // 2. Era Guard: Prevent outdated 5+ year legacy tracks by unrelated artists from hijacking modern hip-hop/dance sessions
  if (
    !hardBlocked &&
    seedBucket === 'HIP_HOP_AGGRESSIVE' &&
    eraProximity.isStaleLegacyMismatch &&
    !eraProximity.sharesExactArtistOrProducer
  ) {
    hardBlocked = true;
    blockReason = 'era_mismatch';
  }

  // 3. Session Negative Vibe Signals (15–20s Early Skips)
  let sessionPenalty = 0;
  if (sessionFeedback) {
    if (sessionFeedback.skippedTrackIds.has(candidateTrack.id)) {
      hardBlocked = true;
      blockReason = 'session_skipped_track';
      sessionPenalty += 100;
    }

    const candArtist = getNormalizedPrimaryArtist(candidateTrack);
    const artistSkips = candArtist ? sessionFeedback.skippedArtists.get(candArtist) || 0 : 0;
    if (artistSkips >= 1) {
      sessionPenalty += artistSkips * 30;
      if (artistSkips >= 2) {
        hardBlocked = true;
        blockReason = blockReason || 'session_skipped_artist';
      }
    }

    const clusterSkipWeight = sessionFeedback.skippedClusters.get(candidateProfile.cluster) || 0;
    if (clusterSkipWeight > 0) {
      if (candidateProfile.cluster !== seedProfile.cluster) {
        // User early-skipped a track of a different vibe cluster -> immediately block that cluster!
        sessionPenalty += 45;
        hardBlocked = true;
        blockReason = blockReason || 'session_skipped_vibe';
      } else if (clusterSkipWeight >= 3) {
        sessionPenalty += 22;
      }
    }

    const subgenreSkipWeight =
      candidateProfile.subgenre !== 'unknown'
        ? sessionFeedback.skippedSubgenres.get(candidateProfile.subgenre) || 0
        : 0;
    if (subgenreSkipWeight > 0) {
      if (candidateProfile.subgenre !== seedProfile.subgenre) {
        sessionPenalty += 38;
        if (subgenreSkipWeight >= 2) {
          hardBlocked = true;
          blockReason = blockReason || 'session_skipped_vibe';
        }
      } else if (subgenreSkipWeight >= 3) {
        sessionPenalty += 16;
      }
    }

    let skippedMoodHits = 0;
    for (const mood of candidateProfile.moodTags) {
      if ((sessionFeedback.skippedMoods.get(mood) || 0) > 0) {
        skippedMoodHits += 1;
      }
    }
    if (skippedMoodHits > 0) {
      sessionPenalty += Math.min(24, skippedMoodHits * 12);
    }
  }

  const rawWeighted =
    clusterContinuityScore * 0.36 +
    tempoEnergyScore * 0.22 +
    languageSubgenreScore * 0.22 +
    eraProximity.score * 0.12 +
    moodAlignmentScore * 0.08;

  let eraExtraPenalty = 0;
  if (eraProximity.isStaleLegacyMismatch && !eraProximity.sharesExactArtistOrProducer) {
    eraExtraPenalty = 20;
  }

  let finalScore = Math.max(
    0,
    Math.min(100, Math.round(rawWeighted - sessionPenalty - eraExtraPenalty))
  );
  if (hardBlocked) {
    finalScore = Math.min(finalScore, 15);
  }

  return {
    score: finalScore,
    isVibeCompatible: !hardBlocked && finalScore >= 48,
    hardBlocked,
    blockReason,
    seedProfile,
    candidateProfile,
    breakdown: {
      clusterContinuityScore,
      tempoEnergyScore,
      languageSubgenreScore,
      moodAlignmentScore,
      eraProximityScore: eraProximity.score,
      sessionPenalty,
    },
  };
}

/**
 * Vibe-specific catalog fallback queries used only when primary recommendation waves
 * return too few tracks — strictly locked to the active track's vibe bucket, producer/artist,
 * release era, and language so sessions NEVER fall back to mismatched genres or generic hits.
 */
export function buildVibeMatchedFallbackQueries(seedTrack: Track): string[] {
  const profile = extractTrackVibeProfile(seedTrack);
  const lang = profile.primaryLanguage || 'hindi';
  const primaryArtist = (seedTrack.primaryArtist || seedTrack.artist.split(',')[0] || '').trim();
  const producer = (seedTrack.musicDirectors || [])[0]?.trim() || '';
  const eraSuffix =
    profile.releaseYear && profile.releaseYear >= 2024 ? ` ${profile.releaseYear}` : '';

  if (profile.vibeBucket === 'ROMANTIC_SAD') {
    if (profile.cluster === 'melancholic_sufi') {
      if (lang === 'punjabi') {
        return [
          'B Praak sad punjabi songs',
          'Afsana Khan emotional punjabi',
          'Hustinder emotional punjabi',
          'Satinder Sartaaj sufi punjabi',
          'Amrinder Gill sad melodic',
        ];
      }
      return [
        'Rahat Fateh Ali Khan sufi',
        'Arijit Singh sad emotional songs',
        'Mohit Chauhan soulful hindi',
        'Kailash Kher sufi hits',
      ];
    }
    if (lang === 'punjabi') {
      return [
        'Amrinder Gill romantic punjabi songs',
        'Harnoor romantic punjabi',
        'PropheC romantic melodic',
        'Gurnam Bhullar romantic songs',
      ];
    }
    if (lang === 'english') {
      return [
        'Ed Sheeran acoustic ballad',
        'John Legend romantic songs',
        'Laufey romantic acoustic',
        'Adele slow love songs',
      ];
    }
    return [
      'Arijit Singh romantic songs',
      'Atif Aslam romantic ballads',
      'Vishal Mishra romantic hindi',
      'Jubin Nautiyal romantic acoustic',
    ];
  }

  if (profile.vibeBucket === 'CHILL_ACOUSTIC') {
    if (lang === 'punjabi') {
      return [
        'Talwiinder chill songs',
        'Harnoor acoustic chill',
        'PropheC chill punjabi',
        'Amrinder Gill unplugged',
      ];
    }
    if (lang === 'english') {
      return [
        'Cigarettes After Sex chill',
        'Billie Eilish acoustic slow',
        'Bon Iver indie acoustic',
        'John Mayer acoustic chill',
      ];
    }
    return [
      'Anuv Jain acoustic songs',
      'Prateek Kuhad indie acoustic',
      'Mitraz chill hindi',
      'Arijit Singh unplugged lofi',
    ];
  }

  if (profile.vibeBucket === 'HIP_HOP_AGGRESSIVE') {
    if (lang === 'punjabi') {
      const queries: string[] = [];
      if (primaryArtist && producer && primaryArtist.toLowerCase() !== producer.toLowerCase()) {
        queries.push(`${primaryArtist} ${producer}`);
        queries.push(`${producer} punjabi hip hop${eraSuffix || ' 2025'}`);
      }
      queries.push(
        `Navaan Sandhu${eraSuffix}`,
        `Prem Dhillon${eraSuffix}`,
        `Karan Aujla${eraSuffix}`,
        `Shubh${eraSuffix}`,
        `Arjan Dhillon${eraSuffix}`
      );
      return Array.from(new Set(queries.map((q) => q.trim()))).slice(0, 5);
    }
    if (lang === 'english') {
      return [
        `Travis Scott hip hop${eraSuffix}`,
        `Kendrick Lamar rap${eraSuffix}`,
        `Drake hip hop${eraSuffix}`,
        `Metro Boomin trap${eraSuffix}`,
      ];
    }
    return [
      `Seedhe Maut hip hop${eraSuffix}`,
      `KRSNA rap${eraSuffix}`,
      `Divine hindi rap${eraSuffix}`,
      `Raftaar hip hop${eraSuffix}`,
    ];
  }

  // DANCE_PARTY
  if (lang === 'punjabi') {
    return [
      `Diljit Dosanjh bhangra${eraSuffix}`,
      `AP Dhillon party${eraSuffix}`,
      `Karan Aujla Ikky${eraSuffix}`,
    ];
  }
  if (lang === 'english') {
    return ['Dua Lipa dance pop', 'Calvin Harris edm', 'The Weeknd upbeat pop'];
  }
  return ['Badshah party songs', 'Sachin Jigar dance hits', 'Pritam upbeat dance'];
}

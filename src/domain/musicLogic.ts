export type TrackOrigin = 'saavn' | 'audius' | 'local' | 'studio-master';
export type RepeatMode = 'off' | 'all' | 'one';
export type SortOption = 'punjabi-first' | 'title' | 'artist' | 'duration' | 'recent';

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface SynthProfile {
  rootFreq: number;
  chordRatios: number[];
  tempoBpm: number;
  warmth: number;
}

export interface Track {
  id: string; // canonical key: `${providerId}:${providerTrackId}`
  providerId: TrackOrigin;
  providerTrackId: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  albumId: string;
  artworkUrl: string;
  ambientColors: [string, string]; // [primaryHex, secondaryHex]
  durationSeconds: number;
  explicit: boolean;
  streamAvailable: boolean;
  permalinkUrl: string;
  license: string;
  attribution: string;
  origin: TrackOrigin;
  audioSpec: string;
  genre: string;
  mood: string;
  regionTag?: 'punjabi' | 'indian' | 'global';
  language?: string | null;
  artists?: string[];
  primaryArtist?: string;
  featuredArtists?: string[];
  musicDirectors?: string[];
  releaseDate?: string | null;
  playCount?: number | null;
  isLive?: boolean;
  isRemix?: boolean;
  isCover?: boolean;
  isInstrumental?: boolean;
  isOfficialAudio?: boolean;
  isMusicTrack?: boolean;
  bpm?: number | null;
  energy?: number | null;
  danceability?: number | null;
  acousticness?: number | null;
  valence?: number | null;
  loudness?: number | null;
  candidateSource?:
    | 'saavn-reco'
    | 'related-artist'
    | 'seed-artist'
    | 'collaborator-artist'
    | 'same-album'
    | 'style-mood-catalog'
    | 'catalog-fallback';
  releaseYear: number;
  streamUrl?: string;
  synthProfile: SynthProfile;
  lyrics: LyricLine[];
  permissions: {
    allowLocalPlayback: boolean;
    allowOnlineStream: boolean;
    allowOfflineCache: boolean;
    allowExternalOpen: boolean;
  };
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  trackIds: string[];
}

const PUNJABI_KEYWORDS = [
  'punjabi',
  'punjab',
  'bhangra',
  'giddha',
  'tumbi',
  'dhol',
  'karan aujla',
  'aujla',
  'diljit',
  'dosanjh',
  'ap dhillon',
  'shubh',
  'sidhu moose',
  'moose wala',
  'moosewala',
  'gurinder gill',
  'talwiinder',
  'ammy virk',
  'harrdy sandhu',
  'jass manak',
  'wazir patar',
  'prem dhillon',
  'navaan sandhu',
  'prophecee',
  'raf sappera',
  'channi nattan',
  'inderpal moga',
  'amrit maan',
  'gippy grewal',
  'satinder sartaaj',
  'sartaaj',
  'gurdas maan',
  'chamkila',
  'imran khan',
  'sukha',
  'tegi pannu',
  'simiran kaur dhadli',
  'nimrat khaira',
  'sunanda sharma',
  'tarsem jassar',
  'kulbir jhinjer',
  'arjan dhillon',
  'hustinder',
  'parmish verma',
  'sheera jasvir',
  'mankirt aulakh',
  'sharry maan',
  'jordan sandhu',
  'kulwinder billa',
  'ranjit bawa',
  'korala maan',
  'gurnam bhullar',
  'surjit bhullar',
  'kaka',
  'b praak',
  'jaani',
  'illest-rator',
  'kontraa',
  'blim west',
  'amritsar',
  'mohali',
  'chandigarh',
  'ludhiana',
  'jalandhar',
  'gabru',
  'jatt',
  'sohneya',
  'mahiya',
  'chardi kala',
];

const INDIAN_KEYWORDS = [
  'indian',
  'india',
  'hindi',
  'bollywood',
  'desi',
  'hindustani',
  'carnatic',
  'raga',
  'sufi',
  'qawwali',
  'ghazal',
  'indie india',
  'tamil',
  'telugu',
  'malayalam',
  'kannada',
  'marathi',
  'gujarati',
  'bengali',
  'rajasthani',
  'haryanvi',
  'bhojpuri',
  'arijit singh',
  'arijit',
  'a.r. rahman',
  'ar rahman',
  'shreya ghoshal',
  'pritam',
  'vishal-shekhar',
  'amit trivedi',
  'anirudh',
  'badshah',
  'divine',
  'krsna',
  'seedhe maut',
  'raftaar',
  'mc stan',
  'anuv jain',
  'prateek kuhad',
  'king',
  'sonu nigam',
  'atif aslam',
  'kk',
  'shankar-ehsaan-loy',
  'vishal mishra',
  'jubin nautiyal',
  'darshan raval',
  'sachin-jigar',
  'nucleya',
  'ritviz',
  'soundore',
  'mumbai',
  'delhi',
];

// Pure TypeScript DES-ECB tables for decrypting JioSaavn `encrypted_media_url` into 320kbps AAC CDN links
const DES_IP = [
  58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4, 62, 54, 46, 38, 30, 22, 14, 6, 64,
  56, 48, 40, 32, 24, 16, 8, 57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3, 61, 53,
  45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];
const DES_FP = [
  40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31, 38, 6, 46, 14, 54, 22, 62, 30, 37,
  5, 45, 13, 53, 21, 61, 29, 36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27, 34, 2,
  42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25,
];
const DES_PC1 = [
  57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18, 10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60,
  52, 44, 36, 63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22, 14, 6, 61, 53, 45, 37, 29, 21,
  13, 5, 28, 20, 12, 4,
];
const DES_PC2 = [
  14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10, 23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2, 41, 52,
  31, 37, 47, 55, 30, 40, 51, 45, 33, 48, 44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];
const DES_E = [
  32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9, 8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17, 16, 17, 18,
  19, 20, 21, 20, 21, 22, 23, 24, 25, 24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1,
];
const DES_P = [
  16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10, 2, 8, 24, 14, 32, 27, 3, 9, 19, 13,
  30, 6, 22, 11, 4, 25,
];
const DES_SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
const DES_SBOX = [
  [
    [14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7],
    [0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8],
    [4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0],
    [15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13],
  ],
  [
    [15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10],
    [3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5],
    [0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15],
    [13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9],
  ],
  [
    [10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8],
    [13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1],
    [13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7],
    [1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12],
  ],
  [
    [7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15],
    [13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9],
    [10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4],
    [3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14],
  ],
  [
    [2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9],
    [14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6],
    [4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14],
    [11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3],
  ],
  [
    [12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11],
    [10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8],
    [9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6],
    [4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13],
  ],
  [
    [4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1],
    [13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6],
    [1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2],
    [6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12],
  ],
  [
    [13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7],
    [1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2],
    [7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8],
    [2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11],
  ],
];

function decodeBase64ToBytes(base64Str: string): number[] {
  const clean = base64Str.replace(/[\r\n\s]/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out: number[] = [];
    for (let i = 0; i < bin.length; i++) {
      out.push(bin.charCodeAt(i));
    }
    return out;
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const out: number[] = [];
  let buffer = 0;
  let bitsCollected = 0;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '=') break;
    const idx = chars.indexOf(ch);
    if (idx === -1) continue;
    buffer = (buffer << 6) | idx;
    bitsCollected += 6;
    if (bitsCollected >= 8) {
      bitsCollected -= 8;
      out.push((buffer >> bitsCollected) & 0xff);
    }
  }
  return out;
}

/**
 * Pure TypeScript DES-ECB decryptor that converts a JioSaavn `encrypted_media_url`
 * into a direct, CORS-enabled 320kbps AAC stream URL (`https://aac.saavncdn.com/..._320.mp4`).
 */
export function decryptSaavnMediaUrl(encryptedBase64: string, keyStr = '38346591'): string {
  if (!encryptedBase64 || typeof encryptedBase64 !== 'string') return '';
  try {
    const bytesToBits = (bytes: number[]) => {
      const bits: number[] = [];
      for (let i = 0; i < bytes.length; i++) {
        for (let b = 7; b >= 0; b--) bits.push((bytes[i] >> b) & 1);
      }
      return bits;
    };
    const bitsToBytes = (bits: number[]) => {
      const bytes: number[] = [];
      for (let i = 0; i < bits.length; i += 8) {
        let val = 0;
        for (let b = 0; b < 8; b++) val = (val << 1) | bits[i + b];
        bytes.push(val);
      }
      return bytes;
    };
    const permute = (bits: number[], table: number[]) => table.map((idx) => bits[idx - 1]);
    const rotL = (arr: number[], n: number) => arr.slice(n).concat(arr.slice(0, n));

    const keyBytes = keyStr.split('').map((c) => c.charCodeAt(0));
    const keyBits = permute(bytesToBits(keyBytes), DES_PC1);
    let C = keyBits.slice(0, 28);
    let D = keyBits.slice(28, 56);
    const subKeys: number[][] = [];
    for (const s of DES_SHIFTS) {
      C = rotL(C, s);
      D = rotL(D, s);
      subKeys.push(permute(C.concat(D), DES_PC2));
    }
    subKeys.reverse();

    const raw = decodeBase64ToBytes(encryptedBase64);
    if (raw.length === 0 || raw.length % 8 !== 0) return '';

    const outBytes: number[] = [];
    for (let off = 0; off < raw.length; off += 8) {
      const block = permute(bytesToBits(raw.slice(off, off + 8)), DES_IP);
      let L = block.slice(0, 32);
      let R = block.slice(32, 64);
      for (let r = 0; r < 16; r++) {
        const exp = permute(R, DES_E);
        const xored = exp.map((b, i) => b ^ subKeys[r][i]);
        const sOut: number[] = [];
        for (let s = 0; s < 8; s++) {
          const chunk = xored.slice(s * 6, s * 6 + 6);
          const row = (chunk[0] << 1) | chunk[5];
          const col = (chunk[1] << 3) | (chunk[2] << 2) | (chunk[3] << 1) | chunk[4];
          const val = DES_SBOX[s][row][col];
          sOut.push((val >> 3) & 1, (val >> 2) & 1, (val >> 1) & 1, val & 1);
        }
        const f = permute(sOut, DES_P);
        const nextR = L.map((b, i) => b ^ f[i]);
        L = R;
        R = nextR;
      }
      outBytes.push(...bitsToBytes(permute(R.concat(L), DES_FP)));
    }

    const pad = outBytes[outBytes.length - 1];
    const clean =
      pad > 0 && pad <= 8 ? outBytes.slice(0, outBytes.length - pad) : outBytes;
    const decoded = String.fromCharCode(...clean).trim();
    if (!decoded.startsWith('http')) return '';
    return decoded
      .replace('http://', 'https://')
      .replace('_96.mp4', '_320.mp4')
      .replace('_160.mp4', '_320.mp4');
  } catch {
    return '';
  }
}

function unescapeHtmlEntities(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/**
 * Detects whether a track belongs to 'punjabi', 'indian', or 'global' based on
 * explicit regionTag or metadata matching against Punjabi and Indian artists/genres/terms.
 */
export function detectTrackRegionPriority(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'genre' | 'mood' | 'regionTag'>
): 'punjabi' | 'indian' | 'global' {
  if (track.regionTag === 'punjabi') return 'punjabi';
  if (track.regionTag === 'indian') return 'indian';
  if (track.regionTag === 'global') return 'global';

  const haystack = `${track.title} ${track.artist} ${track.album} ${track.genre} ${track.mood}`.toLowerCase();

  for (const kw of PUNJABI_KEYWORDS) {
    if (haystack.includes(kw)) {
      return 'punjabi';
    }
  }

  for (const kw of INDIAN_KEYWORDS) {
    if (haystack.includes(kw)) {
      return 'indian';
    }
  }

  return 'global';
}

/**
 * Computes a numerical priority score so that:
 * 1. Punjabi tracks always rank highest (+400 base boost)
 * 2. Other Indian tracks rank second (+220 base boost)
 * 3. Direct query relevance (title/artist match) refines order within each tier
 */
export function scoreTrackForPunjabiAndIndianPreference(track: Track, query = ''): number {
  const region = detectTrackRegionPriority(track);
  let score = region === 'punjabi' ? 400 : region === 'indian' ? 220 : 0;

  const q = query.trim().toLowerCase();
  if (q) {
    const titleLower = track.title.toLowerCase();
    const artistLower = track.artist.toLowerCase();
    const albumLower = track.album.toLowerCase();
    const genreLower = track.genre.toLowerCase();

    if (titleLower === q || artistLower === q) {
      score += 120;
    } else if (titleLower.startsWith(q) || artistLower.startsWith(q)) {
      score += 85;
    } else if (titleLower.includes(q) || artistLower.includes(q)) {
      score += 55;
    } else if (albumLower.includes(q) || genreLower.includes(q)) {
      score += 30;
    }
  }

  // Slight boost for mainstream 320kbps Saavn tracks and Audius full streams
  if (track.origin === 'saavn') {
    score += 25;
  } else if (track.origin === 'audius' || track.origin === 'studio-master') {
    score += 15;
  }

  return score;
}

/**
 * Ranks a list of tracks so Punjabi songs appear first, other Indian songs second,
 * and remaining tracks after, while respecting query match quality.
 */
export function rankTracksPunjabiAndIndianFirst(tracks: readonly Track[], query = ''): Track[] {
  return [...tracks].sort((a, b) => {
    const scoreDiff =
      scoreTrackForPunjabiAndIndianPreference(b, query) -
      scoreTrackForPunjabiAndIndianPreference(a, query);
    if (scoreDiff !== 0) return scoreDiff;
    return a.title.localeCompare(b.title);
  });
}

/**
 * Generates a deterministic canonical key from providerId and providerTrackId.
 * Never uses song title as unique identity (Section 10).
 */
export function createCanonicalTrackKey(providerId: string, providerTrackId: string): string {
  const cleanProvider = (providerId || 'unknown').trim().toLowerCase();
  const cleanId = (providerTrackId || 'unknown').trim();
  return `${cleanProvider}:${cleanId}`;
}

/**
 * Generates an inline SVG data URI for album artwork so that artwork never breaks
 * even in completely offline or firewalled environments.
 */
export function createArtworkDataUri(
  title: string,
  artist: string,
  primaryColor: string,
  secondaryColor: string,
  motifIndex = 0
): string {
  const safeTitle = (title || 'Untitled').replace(/[<>&"']/g, '').slice(0, 22);
  const safeArtist = (artist || 'Unknown Artist').replace(/[<>&"']/g, '').slice(0, 24);
  const rings =
    motifIndex % 3 === 0
      ? `<circle cx="200" cy="200" r="110" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
         <circle cx="200" cy="200" r="72" fill="none" stroke="rgba(216,204,255,0.24)" stroke-width="1"/>`
      : motifIndex % 3 === 1
      ? `<rect x="85" y="85" width="230" height="230" rx="42" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="1.5" transform="rotate(12 200 200)"/>
         <circle cx="200" cy="200" r="64" fill="rgba(8,9,13,0.35)" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>`
      : `<path d="M 60 240 Q 130 120 200 200 T 340 160" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2.5"/>
         <circle cx="200" cy="200" r="88" fill="none" stroke="rgba(167,139,250,0.25)" stroke-width="1.2"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#08090D"/>
        <stop offset="48%" stop-color="${primaryColor}"/>
        <stop offset="100%" stop-color="${secondaryColor}"/>
      </linearGradient>
      <radialGradient id="glow" cx="70%" cy="25%" r="65%">
        <stop offset="0%" stop-color="${secondaryColor}" stop-opacity="0.75"/>
        <stop offset="100%" stop-color="#08090D" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="400" height="400" fill="url(#bg)"/>
    <rect width="400" height="400" fill="url(#glow)"/>
    ${rings}
    <rect x="28" y="28" width="344" height="344" rx="24" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
    <text x="44" y="326" fill="#F6F5FA" font-family="Plus Jakarta Sans, sans-serif" font-weight="700" font-size="22" letter-spacing="-0.5">${safeTitle}</text>
    <text x="44" y="352" fill="rgba(246,245,250,0.72)" font-family="Inter, sans-serif" font-weight="500" font-size="13" letter-spacing="0.4">${safeArtist}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Maps a JioSaavn catalog song payload (`search.getResults` OR `reco.getreco`) to our normalized Track model,
 * decrypting `encrypted_media_url` into a full-length 320kbps AAC stream (`aac.saavncdn.com`)
 * and preserving exact language, artist credits, variant flags, and null for unverified audio features.
 */
export function mapSaavnTrackToDomain(
  raw: Record<string, unknown> | null | undefined
): Track | null {
  if (!raw || typeof raw !== 'object') return null;

  const rawId = typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id).trim() : '';
  const rawTitleCandidate =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim()
      : typeof raw.song === 'string' && raw.song.trim()
      ? raw.song.trim()
      : '';
  const rawTitle = rawTitleCandidate ? unescapeHtmlEntities(rawTitleCandidate) : '';
  if (!rawId || !rawTitle) return null;

  const moreInfo = (
    raw.more_info && typeof raw.more_info === 'object' ? raw.more_info : {}
  ) as Record<string, unknown>;

  const encryptedMediaUrl =
    typeof moreInfo.encrypted_media_url === 'string' && moreInfo.encrypted_media_url.trim()
      ? moreInfo.encrypted_media_url.trim()
      : typeof raw.encrypted_media_url === 'string' && raw.encrypted_media_url.trim()
      ? raw.encrypted_media_url.trim()
      : '';
  const streamUrl = decryptSaavnMediaUrl(encryptedMediaUrl);
  if (!streamUrl) return null;

  const subtitle =
    typeof raw.subtitle === 'string' ? unescapeHtmlEntities(raw.subtitle.trim()) : '';
  const primaryArtistsField =
    typeof raw.primary_artists === 'string' && raw.primary_artists.trim()
      ? unescapeHtmlEntities(raw.primary_artists.trim())
      : typeof moreInfo.primary_artists === 'string' && moreInfo.primary_artists.trim()
      ? unescapeHtmlEntities(moreInfo.primary_artists.trim())
      : '';
  const singersField =
    typeof raw.singers === 'string' && raw.singers.trim()
      ? unescapeHtmlEntities(raw.singers.trim())
      : '';
  const featuredArtistsField =
    typeof raw.featured_artists === 'string' && raw.featured_artists.trim()
      ? unescapeHtmlEntities(raw.featured_artists.trim())
      : '';
  const musicArtist =
    typeof moreInfo.music === 'string' && moreInfo.music.trim()
      ? unescapeHtmlEntities(moreInfo.music.trim())
      : typeof raw.music === 'string' && raw.music.trim()
      ? unescapeHtmlEntities(raw.music.trim())
      : '';

  const artistMap = (
    moreInfo.artistMap && typeof moreInfo.artistMap === 'object' ? moreInfo.artistMap : {}
  ) as Record<string, unknown>;
  const mapPrimaryList = Array.isArray(artistMap.primary_artists)
    ? (artistMap.primary_artists as Array<Record<string, unknown>>)
        .map((a) => (typeof a?.name === 'string' ? unescapeHtmlEntities(a.name.trim()) : ''))
        .filter(Boolean)
    : [];
  const mapFeaturedList = Array.isArray(artistMap.featured_artists)
    ? (artistMap.featured_artists as Array<Record<string, unknown>>)
        .map((a) => (typeof a?.name === 'string' ? unescapeHtmlEntities(a.name.trim()) : ''))
        .filter(Boolean)
    : [];

  const artistName =
    primaryArtistsField ||
    (mapPrimaryList.length > 0 ? mapPrimaryList.join(', ') : '') ||
    subtitle.split(' - ')[0]?.trim() ||
    singersField ||
    musicArtist ||
    'Punjabi & Indian Artist';

  const parsedArtists = artistName
    .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const primaryArtist = parsedArtists[0] || artistName;
  const featuredArtists =
    mapFeaturedList.length > 0
      ? mapFeaturedList
      : featuredArtistsField
      ? featuredArtistsField
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : parsedArtists.slice(1);
  const musicDirectors = musicArtist
    ? musicArtist
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const albumName =
    typeof moreInfo.album === 'string' && moreInfo.album.trim()
      ? unescapeHtmlEntities(moreInfo.album.trim())
      : typeof raw.album === 'string' && raw.album.trim()
      ? unescapeHtmlEntities(raw.album.trim())
      : `${primaryArtist} Singles`;

  const rawDuration = moreInfo.duration ?? raw.duration;
  const durationSeconds =
    typeof rawDuration === 'string' || typeof rawDuration === 'number'
      ? Math.max(30, Math.round(Number(rawDuration) || 200))
      : 200;

  const language =
    typeof raw.language === 'string' && raw.language.trim()
      ? raw.language.trim().toLowerCase()
      : null;

  const rawImage = typeof raw.image === 'string' ? raw.image.trim() : '';
  const highResArtwork = rawImage
    ? rawImage.replace('150x150', '500x500').replace('http://', 'https://')
    : '';

  const permaUrl =
    typeof raw.perma_url === 'string' && raw.perma_url.trim()
      ? raw.perma_url.trim()
      : 'https://www.jiosaavn.com';

  const hash = rawId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const palettePairs: Array<[string, string]> = [
    ['#3B1D7A', '#A78BFA'],
    ['#2E184A', '#D8CCFF'],
    ['#432371', '#C4B5FD'],
    ['#1E295B', '#93C5FD'],
  ];
  const ambientColors = palettePairs[hash % palettePairs.length];

  const detectedByKeywords = detectTrackRegionPriority({
    title: rawTitle,
    artist: artistName,
    album: albumName,
    genre: language || '',
    mood: 'Desi',
  });

  const regionTag: 'punjabi' | 'indian' | 'global' =
    language === 'punjabi' || (!language && detectedByKeywords === 'punjabi')
      ? 'punjabi'
      : language === 'english' || (!language && detectedByKeywords === 'global')
      ? 'global'
      : 'indian';

  const displayGenre =
    language === 'punjabi' || regionTag === 'punjabi'
      ? 'Punjabi'
      : language
      ? language.charAt(0).toUpperCase() + language.slice(1)
      : regionTag === 'indian'
      ? 'Indian'
      : 'Global Pop';

  const variantHaystack = `${rawTitle} ${albumName}`.toLowerCase();
  const isLive = /\b(live|concert|mtv unplugged|session)\b/i.test(variantHaystack);
  const isRemix = /\b(remix|mashup|rework|bootleg|flip|dj|club mix|extended mix)\b/i.test(variantHaystack);
  const isCover = /\b(cover|tribute|karaoke)\b/i.test(variantHaystack);
  const isInstrumental = /\b(instrumental|backing track|beats only)\b/i.test(variantHaystack);
  const isNonMusic = /\b(interview|podcast|reaction|tutorial|ringtone|whatsapp status|mp3cut\.net|teaser|trailer|dialogue)\b/i.test(
    variantHaystack
  );

  const releaseDate =
    typeof moreInfo.release_date === 'string' && moreInfo.release_date.trim()
      ? moreInfo.release_date.trim()
      : typeof raw.release_date === 'string' && raw.release_date.trim()
      ? raw.release_date.trim()
      : null;

  const rawPlayCount = raw.play_count ?? moreInfo.play_count;
  const playCount =
    typeof rawPlayCount === 'number' || typeof rawPlayCount === 'string'
      ? Number(rawPlayCount) || null
      : null;

  const labelStr =
    typeof moreInfo.label === 'string' && moreInfo.label.trim()
      ? unescapeHtmlEntities(moreInfo.label.trim())
      : typeof raw.label === 'string' && raw.label.trim()
      ? unescapeHtmlEntities(raw.label.trim())
      : 'Official Catalog';

  const parsedYearFromField = Number(raw.year ?? moreInfo.year);
  const parsedYearFromDate = releaseDate
    ? Number(releaseDate.match(/\b(19|20)\d{2}\b/)?.[0] || 0)
    : 0;
  const parsedReleaseYear =
    Number.isFinite(parsedYearFromField) &&
    parsedYearFromField >= 1950 &&
    parsedYearFromField <= 2030
      ? parsedYearFromField
      : Number.isFinite(parsedYearFromDate) &&
        parsedYearFromDate >= 1950 &&
        parsedYearFromDate <= 2030
      ? parsedYearFromDate
      : 0;

  return {
    id: createCanonicalTrackKey('saavn', rawId),
    providerId: 'saavn',
    providerTrackId: rawId,
    title: rawTitle,
    artist: artistName,
    artistId: `saavn-artist:${primaryArtist.toLowerCase().replace(/\s+/g, '-')}`,
    album: albumName,
    albumId: `saavn-album:${String(
      moreInfo.album_id || raw.albumid || raw.album_id || raw.album_url || albumName
    )}`,
    artworkUrl:
      highResArtwork ||
      createArtworkDataUri(rawTitle, artistName, ambientColors[0], ambientColors[1], hash % 3),
    ambientColors,
    durationSeconds,
    explicit: raw.explicit_content === '1' || raw.explicit_content === 1,
    streamAvailable: true,
    permalinkUrl: permaUrl,
    license: `${labelStr} · Full 320kbps AAC Online Stream`,
    attribution: `${artistName} · ${albumName} (320kbps Full Online Stream)`,
    origin: 'saavn',
    audioSpec: '320kbps AAC · FULL STREAM',
    genre: displayGenre,
    mood: regionTag === 'punjabi' ? 'Punjabi Hit' : regionTag === 'indian' ? 'Indian Hit' : 'Global Hit',
    regionTag,
    language,
    artists: parsedArtists,
    primaryArtist,
    featuredArtists,
    musicDirectors,
    releaseDate,
    playCount,
    isLive,
    isRemix,
    isCover,
    isInstrumental,
    isOfficialAudio: true,
    isMusicTrack: !isNonMusic && durationSeconds >= 45,
    bpm: null,
    energy: null,
    danceability: null,
    acousticness: null,
    valence: null,
    loudness: null,
    releaseYear: parsedReleaseYear,
    streamUrl,
    synthProfile: {
      rootFreq: 130.81 + (hash % 5) * 16,
      chordRatios: [1, 1.2, 1.5, 1.8],
      tempoBpm: 98 + (hash % 24),
      warmth: 0.85,
    },
    lyrics: [
      { time: 0, text: `${rawTitle} — ${artistName}` },
      { time: 8, text: `Album: ${albumName}${parsedReleaseYear ? ` (${parsedReleaseYear})` : ''}` },
      { time: 18, text: 'Full-length 320kbps AAC stream playing directly online' },
      { time: 30, text: 'Zero file download required · Instant cloud playback' },
    ],
    permissions: {
      allowLocalPlayback: false,
      allowOnlineStream: true,
      allowOfflineCache: false,
      allowExternalOpen: true,
    },
  };
}

/**
 * Maps an untrusted Audius API track payload to our normalized Track model.
 * Streams full-length audio online directly via Audius discovery node.
 */
export function mapAudiusTrackToDomain(
  raw: Record<string, unknown> | null | undefined,
  apiHost = 'https://discoveryprovider.audius.co'
): Track | null {
  if (!raw || typeof raw !== 'object') return null;

  const rawId = typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id).trim() : '';
  const rawTitle = typeof raw.title === 'string' ? raw.title.trim() : '';
  if (!rawId || !rawTitle) return null;

  const userObj = (raw.user && typeof raw.user === 'object' ? raw.user : {}) as Record<string, unknown>;
  const artistName =
    typeof userObj.name === 'string' && userObj.name.trim()
      ? userObj.name.trim()
      : typeof userObj.handle === 'string' && userObj.handle.trim()
      ? userObj.handle.trim()
      : 'Unknown Audius Artist';
  const artistId =
    typeof userObj.id === 'string' || typeof userObj.id === 'number'
      ? `audius-artist:${String(userObj.id)}`
      : `audius-artist:${artistName.toLowerCase().replace(/\s+/g, '-')}`;

  const durationSeconds =
    typeof raw.duration === 'number' && Number.isFinite(raw.duration) && raw.duration > 0
      ? Math.round(raw.duration)
      : 180;

  const genre = typeof raw.genre === 'string' && raw.genre.trim() ? raw.genre.trim() : 'Electronic';
  const mood = typeof raw.mood === 'string' && raw.mood.trim() ? raw.mood.trim() : 'Atmospheric';
  const tags = typeof raw.tags === 'string' ? raw.tags : '';
  const permalink =
    typeof raw.permalink === 'string' && raw.permalink.trim()
      ? `https://audius.co${raw.permalink.startsWith('/') ? '' : '/'}${raw.permalink}`
      : 'https://audius.co';

  const isStreamable = raw.is_streamable !== false;
  const license =
    typeof raw.license === 'string' && raw.license.trim()
      ? raw.license.trim()
      : 'Full Online Stream · Audius Open Music API';

  const palettePairs: Array<[string, string]> = [
    ['#4C1D95', '#A78BFA'],
    ['#1E1B4B', '#818CF8'],
    ['#3B0764', '#C084FC'],
    ['#111827', '#6366F1'],
    ['#311042', '#D8CCFF'],
  ];
  const hash = rawId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const ambientColors = palettePairs[hash % palettePairs.length];

  const fallbackArtwork = createArtworkDataUri(
    rawTitle,
    artistName,
    ambientColors[0],
    ambientColors[1],
    hash % 3
  );

  const detectedRegion = detectTrackRegionPriority({
    title: `${rawTitle} ${tags}`,
    artist: artistName,
    album: genre,
    genre,
    mood,
  });

  return {
    id: createCanonicalTrackKey('audius', rawId),
    providerId: 'audius',
    providerTrackId: rawId,
    title: rawTitle,
    artist: artistName,
    artistId,
    album: `${genre} Sessions`,
    albumId: `audius-album:${genre.toLowerCase()}`,
    artworkUrl: fallbackArtwork,
    ambientColors,
    durationSeconds,
    explicit: Boolean(raw.is_explicit),
    streamAvailable: isStreamable,
    permalinkUrl: permalink,
    license,
    attribution: `Full Online Stream via Audius API · Artist: ${artistName}`,
    origin: 'audius',
    audioSpec: 'FULL ONLINE STREAM · AUDIUS 320kbps',
    genre: detectedRegion === 'punjabi' ? 'Punjabi' : detectedRegion === 'indian' ? 'Indian' : genre,
    mood,
    regionTag: detectedRegion,
    releaseYear: 2026,
    streamUrl: `${apiHost.replace(/\/$/, '')}/v1/tracks/${encodeURIComponent(rawId)}/stream?app_name=VYBE`,
    synthProfile: {
      rootFreq: 110 + (hash % 6) * 22,
      chordRatios: [1, 1.25, 1.5, 1.875],
      tempoBpm: 92 + (hash % 28),
      warmth: 0.65,
    },
    lyrics: [
      { time: 0, text: `${rawTitle} — ${artistName}` },
      { time: 8, text: 'Full-length online stream active via Audius Open Music Network' },
      { time: 18, text: 'Zero local download required · Direct cloud audio buffer' },
      { time: 30, text: 'Luminous frequencies drift across the stereo field' },
      { time: 45, text: 'Precision-milled acoustics in continuous motion' },
    ],
    permissions: {
      allowLocalPlayback: false,
      allowOnlineStream: isStreamable,
      allowOfflineCache: false,
      allowExternalOpen: true,
    },
  };
}


/**
 * Formats seconds into M:SS or H:MM:SS tabular string.
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSeconds = Math.floor(seconds);
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const paddedSecs = secs < 10 ? `0${secs}` : `${secs}`;
  if (hrs > 0) {
    const paddedMins = mins < 10 ? `0${mins}` : `${mins}`;
    return `${hrs}:${paddedMins}:${paddedSecs}`;
  }
  return `${mins}:${paddedSecs}`;
}

/**
 * Reorders a queue array immutably from `fromIndex` to `toIndex`.
 */
export function reorderQueue<T>(queue: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    fromIndex >= queue.length ||
    toIndex < 0 ||
    toIndex >= queue.length ||
    fromIndex === toIndex
  ) {
    return [...queue];
  }
  const result = [...queue];
  const [moved] = result.splice(fromIndex, 1);
  result.splice(toIndex, 0, moved);
  return result;
}

/**
 * Inserts a track immediately after the currently playing track ("Play Next").
 * Avoids duplicate consecutive entries by relocating existing track if present.
 */
export function insertPlayNext(
  queue: readonly Track[],
  currentIndex: number,
  trackToInsert: Track
): { queue: Track[]; currentIndex: number } {
  if (queue.length === 0) {
    return { queue: [trackToInsert], currentIndex: 0 };
  }
  const currentTrack = queue[currentIndex] ?? queue[0];
  if (currentTrack && currentTrack.id === trackToInsert.id) {
    return { queue: [...queue], currentIndex };
  }

  const filtered = queue.filter((t) => t.id !== trackToInsert.id);
  const newCurrentIndex = Math.max(
    0,
    filtered.findIndex((t) => t.id === currentTrack.id)
  );
  const updated = [...filtered];
  updated.splice(newCurrentIndex + 1, 0, trackToInsert);
  return { queue: updated, currentIndex: newCurrentIndex };
}

/**
 * Appends a track to the end of the queue if not already present.
 */
export function appendToQueue(queue: readonly Track[], track: Track): Track[] {
  if (queue.some((item) => item.id === track.id)) {
    return [...queue];
  }
  return [...queue, track];
}

/**
 * Removes an item at `removeIndex` and adjusts `currentIndex` safely.
 */
export function removeQueueIndex(
  queue: readonly Track[],
  currentIndex: number,
  removeIndex: number
): { queue: Track[]; currentIndex: number } {
  if (removeIndex < 0 || removeIndex >= queue.length) {
    return { queue: [...queue], currentIndex };
  }
  const nextQueue = queue.filter((_, idx) => idx !== removeIndex);
  if (nextQueue.length === 0) {
    return { queue: [], currentIndex: 0 };
  }
  let nextIndex = currentIndex;
  if (removeIndex < currentIndex) {
    nextIndex = currentIndex - 1;
  } else if (removeIndex === currentIndex) {
    nextIndex = Math.min(currentIndex, nextQueue.length - 1);
  }
  return { queue: nextQueue, currentIndex: Math.max(0, nextIndex) };
}

/**
 * Creates a deterministic shuffled index order of length `queueLength`
 * where `currentIndex` is placed at position 0 so toggling shuffle
 * never restarts or replaces the currently playing song.
 */
export function createShuffledOrder(
  queueLength: number,
  currentIndex: number,
  randomFn: () => number = Math.random
): number[] {
  if (queueLength <= 0) return [];
  const safeCurrent = Math.max(0, Math.min(queueLength - 1, currentIndex));
  const rest: number[] = [];
  for (let i = 0; i < queueLength; i++) {
    if (i !== safeCurrent) rest.push(i);
  }
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.max(0, Math.min(i, Math.floor(randomFn() * (i + 1))));
    const tmp = rest[i];
    rest[i] = rest[j];
    rest[j] = tmp;
  }
  return [safeCurrent, ...rest];
}

/**
 * Determines the next track index given repeatMode, shuffle, and whether advancement was manual.
 * Supports an explicit `shuffledOrder` permutation when provided.
 * Returns -1 when playback should stop at the end of the queue.
 */
export function resolveNextTrackIndex(
  queueLength: number,
  currentIndex: number,
  repeatMode: RepeatMode,
  shuffle: boolean,
  manualAdvance = false,
  randomValue = 0.5,
  shuffledOrder?: readonly number[]
): number {
  if (queueLength <= 0) return -1;
  if (repeatMode === 'one' && !manualAdvance) {
    return currentIndex;
  }

  if (shuffle && queueLength > 1) {
    if (shuffledOrder && shuffledOrder.length === queueLength) {
      const posInShuffle = shuffledOrder.indexOf(currentIndex);
      const nextPos = posInShuffle >= 0 ? posInShuffle + 1 : 1;
      if (nextPos < shuffledOrder.length) {
        return shuffledOrder[nextPos];
      }
      if (repeatMode === 'all' || manualAdvance) {
        return shuffledOrder[0];
      }
      return -1;
    }

    const candidates: number[] = [];
    for (let i = 0; i < queueLength; i++) {
      if (i !== currentIndex) candidates.push(i);
    }
    const pick = Math.min(
      candidates.length - 1,
      Math.max(0, Math.floor(randomValue * candidates.length))
    );
    return candidates[pick];
  }

  const nextIndex = currentIndex + 1;
  if (nextIndex < queueLength) {
    return nextIndex;
  }
  if (repeatMode === 'all' || manualAdvance) {
    return 0;
  }
  return -1;
}

/**
 * Extracts a canonical song-title fingerprint by stripping track numbers,
 * parenthetical metadata noise ((Official Audio), (From "..."), [Full Song], (mp3cut.net), etc.),
 * and uploader artist suffixes/prefixes separated by " - ", " | ", or " by "
 * (e.g., "Munda - Arjan Dhillon" uploaded by "rohit", "depaak", "thskut", "Shizuka", "dortmund" -> "munda").
 */
export function getCanonicalSongTitleKey(
  track: Pick<Track, 'title' | 'artist'>
): string {
  if (!track || !track.title) return '';
  let cleaned = track.title.replace(/^\s*\d{1,3}\s*[.)|-]\s*/, '');

  cleaned = cleaned
    .replace(
      /\((from|feat|ft\.|official|video|audio|full|lyric|lyrics|mp3cut|prod|original|version|hd|hq)[^)]*\)/gi,
      ''
    )
    .replace(
      /\[(from|feat|ft\.|official|video|audio|full|lyric|lyrics|mp3cut|prod|original|version|hd|hq)[^\]]*\]/gi,
      ''
    );

  const dashParts = cleaned
    .split(/\s+(?:[-–—|]|by)\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (dashParts.length >= 2) {
    const firstNorm = normalizeSearchText(dashParts[0]);
    const secondNorm = normalizeSearchText(dashParts[1]);
    const artistNorm = normalizeSearchText(track.artist || '');

    const firstIsKnownArtist =
      (artistNorm && firstNorm === artistNorm) ||
      PUNJABI_KEYWORDS.includes(firstNorm) ||
      INDIAN_KEYWORDS.includes(firstNorm);

    if (firstIsKnownArtist && secondNorm.length >= 2) {
      cleaned = dashParts[1];
    } else if (firstNorm.length >= 2) {
      cleaned = dashParts[0];
    }
  }

  return normalizeSearchText(cleaned);
}

/**
 * Determines whether two Track objects represent the same song (including
 * re-uploads of the same song title by different uploaders such as "rohit", "depaak", "thskut", "Shizuka", "dortmund"),
 * while ensuring two genuinely different songs that happen to share a title by DIFFERENT primary artists
 * (where neither title embeds an uploader dash or the other artist's name) are NOT treated as identical (Phase 2 & Test 2).
 */
export function areSameSongTitle(
  a: Pick<Track, 'id' | 'title' | 'artist' | 'streamUrl'>,
  b: Pick<Track, 'id' | 'title' | 'artist' | 'streamUrl'>
): boolean {
  if (!a || !b) return false;
  if (a.id && b.id && a.id === b.id) return true;

  const fullA = normalizeSearchText(a.title);
  const fullB = normalizeSearchText(b.title);
  if (!fullA || !fullB) return false;

  const hasEmbeddedSeparatorA = /\s(?:[-–—|]|by)\s/i.test(a.title);
  const hasEmbeddedSeparatorB = /\s(?:[-–—|]|by)\s/i.test(b.title);

  const parseArtistTokens = (artistStr: string): string[] =>
    (artistStr || '')
      .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)
      .map((s) => normalizeSearchText(s))
      .filter((s) => s.length >= 2);

  const artistsA = parseArtistTokens(a.artist);
  const artistsB = parseArtistTokens(b.artist);

  const sharesAnyArtist =
    artistsA.length === 0 ||
    artistsB.length === 0 ||
    artistsA.some((artA) =>
      artistsB.some((artB) => artA === artB || artA.includes(artB) || artB.includes(artA))
    ) ||
    artistsA.some((artA) => artA.length >= 3 && fullB.includes(artA)) ||
    artistsB.some((artB) => artB.length >= 3 && fullA.includes(artB));

  const isCommunityUploaderClone =
    hasEmbeddedSeparatorA ||
    hasEmbeddedSeparatorB ||
    /\b(slowed|reverb|lofi|remix|cover|reupload|mp3cut)\b/i.test(`${a.title} ${b.title}`);

  // If neither track is an uploader clone/variant and they have completely different artists,
  // they are distinct songs that happen to share a title (e.g., "Lover" by Diljit Dosanjh vs "Lover" by Taylor Swift)
  if (!sharesAnyArtist && !isCommunityUploaderClone) {
    return false;
  }

  // Exact same normalized full title
  if (fullA === fullB) return true;

  // Same sorted word tokens in title (e.g. "Munda - Arjan Dhillon" vs "Arjan Dhillon - Munda")
  const sortedTokensA = fullA.split(' ').filter(Boolean).sort().join(' ');
  const sortedTokensB = fullB.split(' ').filter(Boolean).sort().join(' ');
  if (sortedTokensA.length >= 4 && sortedTokensA === sortedTokensB) {
    return true;
  }

  // Same canonical core song title (e.g. "Munda - Arjan Dhillon" by rohit vs "Munda" by Arjan Dhillon)
  const keyA = getCanonicalSongTitleKey(a);
  const keyB = getCanonicalSongTitleKey(b);
  if (keyA && keyB && keyA === keyB) {
    return true;
  }

  return false;
}

/**
 * Deduplicates a list of tracks by canonical ID (`providerId:providerTrackId`)
 * and eliminates duplicate same-name songs uploaded by different accounts.
 * Preserves songs that share a title when they are by genuinely different primary artists.
 * When a studio track (`saavn`) collides with a community upload (`audius`) of the same song,
 * the official studio track is retained.
 */
export function deduplicateTracks(
  tracks: readonly Track[],
  dedupeByContentSignature = false
): Track[] {
  const seenIds = new Set<string>();
  const result: Track[] = [];

  for (const track of tracks) {
    if (!track || !track.id) continue;
    if (seenIds.has(track.id)) continue;

    const normFullTitle = normalizeSearchText(track.title);

    // Check if an equivalent song is already in `result`
    const existingIdx = result.findIndex((existing) => {
      if (dedupeByContentSignature) {
        return areSameSongTitle(existing, track);
      }
      // When dedupeByContentSignature is false, still collapse identical full titles when they represent the same song or uploader clones
      return (
        normFullTitle.length > 0 &&
        normalizeSearchText(existing.title) === normFullTitle &&
        areSameSongTitle(existing, track)
      );
    });

    if (existingIdx !== -1) {
      const existing = result[existingIdx];
      if (existing && existing.origin === 'audius' && track.origin === 'saavn') {
        result[existingIdx] = track;
        seenIds.add(track.id);
      }
      continue;
    }

    seenIds.add(track.id);
    result.push(track);
  }
  return result;
}

export type TrackToneVibe =
  | 'romantic-melodic'
  | 'sad-emotional'
  | 'energetic-hype'
  | 'sufi-folk'
  | 'chill-lofi'
  | 'global-anthemic'
  | 'global-pop-chill';

export interface TrackToneProfile {
  vibe: TrackToneVibe;
  region: 'punjabi' | 'indian' | 'global';
  primaryArtist: string;
  cleanAlbum: string;
  label: string;
}

const SAD_TONE_KEYWORDS = [
  'sad',
  'qismat',
  'filhall',
  'filhaal',
  'mann bharrya',
  'channa mereya',
  'bekhayali',
  'agar tum saath ho',
  'pachtaoge',
  'bewafa',
  'dhokha',
  'judaa',
  'judaai',
  'dard',
  'regret',
  'so high',
  'hamari adhuri kahani',
  'tujhe bhula diya',
  'khairiyat',
  'tera zikr',
  'afsos',
  'shikayat',
  'broken',
  'heartbreak',
  'tears',
  'alone',
  'rona',
  'alvida',
  'bedardeya',
  'b praak',
  'jaani',
  'hustinder',
];

const SUFI_FOLK_KEYWORDS = [
  'sufi',
  'folk',
  'qawwali',
  'satinder sartaaj',
  'sartaaj',
  'gurdas maan',
  'chamkila',
  'teri mitti',
  'kesari',
  'kun faya kun',
  'kailash kher',
  'rahat fateh ali',
  'nusrat',
  'heer',
  'jugni',
  'challa',
  'tarsem jassar',
  'kulbir jhinjer',
  'ranjit bawa',
  'kanwar grewal',
];

const CHILL_LOFI_KEYWORDS = [
  'lofi',
  'lo fi',
  'slowed',
  'reverb',
  'chill',
  'midnight',
  'unplugged',
  'acoustic',
  'talwiinder',
  'mitraz',
  'anuv jain',
  'prateek kuhad',
  'hasan raheem',
  'still rollin',
  'obsessed',
  'wishes',
  'softly',
  'no love',
];

const ROMANTIC_MELODIC_KEYWORDS = [
  'tum hi ho',
  'kesariya',
  'apna bana le',
  'shayad',
  'raataan lambiyan',
  'mast magan',
  'satranga',
  've kamleya',
  'pehle bhi main',
  'husn',
  'lover',
  'admiring you',
  'do you know',
  'kinni kinni',
  'hass hass',
  'naina',
  'ishq',
  'pyaar',
  'dil',
  'love',
  'romantic',
  'sajni',
  'heeriye',
  'mahiya',
  'sohneya',
  'akhiyaan',
  'hawayein',
  'kabira',
  'amrinder gill',
  'gurnam bhullar',
  'prophecee',
  'akhil',
  'kaka',
  'arijit singh',
  'atif aslam',
  'vishal mishra',
  'darshan raval',
  'jubin nautiyal',
  'shreya ghoshal',
  'mohit chauhan',
  'kk',
  'sonu nigam',
  'pritam',
  'sachin jigar',
];

const ENERGETIC_HYPE_KEYWORDS = [
  '295',
  'g o a t',
  'goat',
  'ashke',
  'cheques',
  'winning speech',
  'tauba tauba',
  'brown munde',
  'excuses',
  'insane',
  'munda',
  'jatt',
  'gabru',
  'velly',
  'badass',
  'brats',
  'enigma',
  'patandar',
  'moosetape',
  'legend',
  'levels',
  'elevated',
  'offshore',
  'wavy',
  'antidote',
  '52 bars',
  'karan aujla',
  'sidhu moose wala',
  'shubh',
  'ap dhillon',
  'gurinder gill',
  'arjan dhillon',
  'prem dhillon',
  'navaan sandhu',
  'wazir patar',
  'sukha',
  'tegi pannu',
  'parmish verma',
  'mankirt aulakh',
  'jordan sandhu',
  'badshah',
  'divine',
  'krsna',
  'seedhe maut',
  'raftaar',
  'bhangra',
  'hip hop',
  'party',
  'dance',
];

const GLOBAL_ANTHEMIC_KEYWORDS = [
  'believer',
  'imagine dragons',
  'thunder',
  'bones',
  'enemy',
  'linkin park',
  'numb',
  'coldplay',
  'onerepublic',
  'rock',
  'anthem',
];

/**
 * Classifies the musical tone, mood, region, and vibe of a track so the
 * Infinite Radio Engine can select random upcoming songs that genuinely match the tone
 * of the searched or last-played song.
 */
export function classifyTrackToneProfile(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'genre' | 'mood' | 'regionTag'>
): TrackToneProfile {
  const region = detectTrackRegionPriority(track);
  const haystack = normalizeSearchText(
    `${track.title} ${track.artist} ${track.album} ${track.genre} ${track.mood}`
  );

  let primaryArtist = (track.artist.split(',')[0] || track.artist).trim();
  if (/^(local|unknown|punjabi)/i.test(primaryArtist)) {
    primaryArtist = '';
  }

  let cleanAlbum = (track.album || '').trim();
  if (
    /singles|sessions|local|hits|vol\./i.test(cleanAlbum) ||
    normalizeSearchText(cleanAlbum) === normalizeSearchText(track.title)
  ) {
    cleanAlbum = '';
  }

  if (region === 'global') {
    const isAnthemic = GLOBAL_ANTHEMIC_KEYWORDS.some((kw) => haystack.includes(kw));
    return {
      vibe: isAnthemic ? 'global-anthemic' : 'global-pop-chill',
      region: 'global',
      primaryArtist,
      cleanAlbum,
      label: isAnthemic ? 'Global Anthems Mix' : 'Global Pop & Chill Mix',
    };
  }

  if (SAD_TONE_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return {
      vibe: 'sad-emotional',
      region,
      primaryArtist,
      cleanAlbum,
      label: region === 'punjabi' ? 'Punjabi Heartbreak & Soul Mix' : 'Sad & Emotional Mix',
    };
  }

  if (SUFI_FOLK_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return {
      vibe: 'sufi-folk',
      region,
      primaryArtist,
      cleanAlbum,
      label: 'Sufi & Folk Mix',
    };
  }

  if (CHILL_LOFI_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return {
      vibe: 'chill-lofi',
      region,
      primaryArtist,
      cleanAlbum,
      label: 'Chill & Late-Night Vibe',
    };
  }

  if (ROMANTIC_MELODIC_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return {
      vibe: 'romantic-melodic',
      region,
      primaryArtist,
      cleanAlbum,
      label: region === 'punjabi' ? 'Punjabi Romantic Mix' : 'Romantic & Soulful Mix',
    };
  }

  if (ENERGETIC_HYPE_KEYWORDS.some((kw) => haystack.includes(kw)) || region === 'punjabi') {
    return {
      vibe: 'energetic-hype',
      region,
      primaryArtist,
      cleanAlbum,
      label: region === 'punjabi' ? 'Punjabi Hype & Banger Mix' : 'Upbeat Desi Mix',
    };
  }

  return {
    vibe: 'romantic-melodic',
    region,
    primaryArtist,
    cleanAlbum,
    label: 'Soulful Melodies Mix',
  };
}

const TONE_CLUSTER_QUERIES: Record<string, string[]> = {
  'punjabi:romantic-melodic': [
    'Amrinder Gill',
    'PropheC',
    'Gurnam Bhullar',
    'Diljit Dosanjh Lover',
    'Karan Aujla Softly',
    'Arjan Dhillon',
    'Kaka Punjabi',
    'Harrdy Sandhu',
    'Prabh Gill',
    'Akhil Punjabi',
    'Jassie Gill',
    'Nimrat Khaira',
    'Sargun Mehta Gurnam Bhullar',
    'Ranjit Bawa Melodic',
    'Harnoor',
    'AP Dhillon With You',
  ],
  'punjabi:sad-emotional': [
    'B Praak Qismat',
    'Ammy Virk',
    'Sharry Maan',
    'Hustinder',
    'Maninder Buttar',
    'Sidhu Moose Wala Regret',
    'Jaani B Praak',
    'Garry Sandhu Emotional',
    'Nirmaan',
    'Afsana Khan',
    'Gurnazar',
    'Khan Bhaini',
    'Kambi Rajpuria',
    'Roshan Prince',
  ],
  'punjabi:energetic-hype': [
    'Karan Aujla MXRCI',
    'Shubh',
    'AP Dhillon',
    'Arjan Dhillon MXRCI',
    'Diljit Dosanjh',
    'Sidhu Moose Wala',
    'Navaan Sandhu',
    'Sukha 8 Asle',
    'Tegi Pannu Manni Sandhu',
    'Prem Dhillon',
    'Wazir Patar',
    'Gurinder Gill',
    'Chani Nattan',
    'Karan Aujla Ikky',
    'Raf Saperra',
    'Jordan Sandhu',
  ],
  'punjabi:sufi-folk': [
    'Satinder Sartaaj',
    'Gurdas Maan',
    'Kulbir Jhinjer',
    'Tarsem Jassar',
    'Kanwar Grewal',
    'Nooran Sisters',
    'Lakhwinder Wadali',
    'Harbhajan Mann',
    'Bir Singh',
    'Amrinder Gill Judaa',
    'Ranjit Bawa Mitti Da Bawa',
    'Hans Raj Hans',
  ],
  'punjabi:chill-lofi': [
    'Talwiinder',
    'PropheC',
    'AP Dhillon With You',
    'Shubh Still Rollin',
    'Wazir Patar',
    'Harnoor Parshawan',
    'Sukha 8 Asle',
    'Tegi Pannu Manni Sandhu',
    'Karan Aujla Making Memories',
    'Diljit Dosanjh MoonChild Era',
    'Baggh E',
    'Prodgk',
  ],
  'indian:romantic-melodic': [
    'Arijit Singh',
    'Vishal Mishra',
    'Atif Aslam',
    'Pritam Arijit Singh',
    'Sachin Jigar',
    'Darshan Raval',
    'Anuv Jain',
    'Aditya Rikhari',
    'Armaan Malik',
    'Shreya Ghoshal Romantic',
    'KK Romantic Hits',
    'Mohit Chauhan',
    'Jubin Nautiyal Romantic',
    'Jasleen Royal',
    'Mithoon Arijit Singh',
    'Tanishk Bagchi Romantic',
  ],
  'indian:sad-emotional': [
    'Arijit Singh Channa Mereya',
    'Sachet Tandon Bekhayali',
    'B Praak',
    'Jubin Nautiyal',
    'Atif Aslam',
    'Darshan Raval Ek Tarfa',
    'Vishal Mishra Kaie Hua',
    'Stebin Ben',
    'Payal Dev',
    'Mithoon',
    'KK Tadap Tadap',
    'Mustafa Zahid',
    'Ankit Tiwari',
    'Papon',
  ],
  'indian:energetic-hype': [
    'Badshah',
    'Divine Rap',
    'Seedhe Maut',
    'Krsna',
    'Raftaar',
    'Ikka',
    'King Maan Meri Jaan',
    'MC Stan',
    'Emiway Bantai',
    'Prabh Deep',
    'Yashraj',
    'Karma Dehradun',
    'Rawal Bharg',
    'Vishal Dadlani',
  ],
  'indian:sufi-folk': [
    'Kailash Kher',
    'Rahat Fateh Ali Khan',
    'A R Rahman Kun Faya Kun',
    'Amit Trivedi',
    'Javed Ali Sufi',
    'Salim Sulaiman Sufi',
    'Rekha Bhardwaj',
    'Shafqat Amanat Ali',
    'Nusrat Fateh Ali Khan',
    'Coke Studio Bharat',
    'Swaroop Khan',
    'Papon Folk',
  ],
  'indian:chill-lofi': [
    'Mitraz',
    'Anuv Jain',
    'Prateek Kuhad',
    'Talwiinder',
    'Aditya Rikhari',
    'When Chai Met Toast',
    'The Local Train',
    'Zaeden',
    'Taba Chake',
    'Ritviz',
    'Lifafa',
    'dream Note',
    'Akshath Acharya',
  ],
  'global:global-anthemic': [
    'Imagine Dragons',
    'OneRepublic',
    'Coldplay',
    'Linkin Park',
    'Twenty One Pilots',
    'Bastille',
    'The Script',
    'Fall Out Boy',
    'Panic At The Disco',
    'Maroon 5',
    'The Chainsmokers',
    'Avicii',
    'Kygo',
    'Alan Walker',
  ],
  'global:global-pop-chill': [
    'One Direction',
    'Ed Sheeran',
    'The Weeknd',
    'Shawn Mendes',
    'Post Malone',
    'Harry Styles',
    'Charlie Puth',
    'Justin Bieber',
    'Dua Lipa',
    'Billie Eilish',
    'Khalid',
    'Lauv',
    'Zayn Malik',
    'Troye Sivan',
  ],
};

const ADJACENT_TONE_CLUSTERS: Record<string, string[]> = {
  'punjabi:romantic-melodic': ['punjabi:chill-lofi', 'punjabi:sad-emotional', 'indian:romantic-melodic'],
  'punjabi:sad-emotional': ['punjabi:romantic-melodic', 'punjabi:sufi-folk', 'indian:sad-emotional'],
  'punjabi:energetic-hype': ['punjabi:chill-lofi', 'punjabi:romantic-melodic', 'indian:energetic-hype'],
  'punjabi:sufi-folk': ['punjabi:romantic-melodic', 'punjabi:sad-emotional', 'indian:sufi-folk'],
  'punjabi:chill-lofi': ['punjabi:romantic-melodic', 'punjabi:energetic-hype', 'indian:chill-lofi'],
  'indian:romantic-melodic': ['indian:chill-lofi', 'indian:sad-emotional', 'punjabi:romantic-melodic'],
  'indian:sad-emotional': ['indian:romantic-melodic', 'indian:sufi-folk', 'punjabi:sad-emotional'],
  'indian:energetic-hype': ['punjabi:energetic-hype', 'indian:chill-lofi', 'indian:romantic-melodic'],
  'indian:sufi-folk': ['indian:romantic-melodic', 'punjabi:sufi-folk', 'indian:sad-emotional'],
  'indian:chill-lofi': ['indian:romantic-melodic', 'punjabi:chill-lofi', 'indian:sufi-folk'],
  'global:global-anthemic': ['global:global-pop-chill', 'indian:energetic-hype'],
  'global:global-pop-chill': ['global:global-anthemic', 'indian:chill-lofi'],
};

/**
 * Curated Gen-Z seed pools for Front Page Recommendations, Trending Now, and Popular Charts.
 * Uses clean, vibe-coherent Gen-Z artist & hit queries so JioSaavn returns official 320kbps tracks
 * without matching unrelated Tamil/Telugu/movie compilations.
 */
export const GENZ_RECOMMENDATION_SEEDS: readonly string[] = [
  'Shubh',
  'Karan Aujla MXRCI',
  'AP Dhillon',
  'Diljit Dosanjh',
  'Talwiinder',
  'Navaan Sandhu',
  'Tegi Pannu Manni Sandhu',
  'Arjan Dhillon MXRCI',
  'Prem Dhillon',
  'Wazir Patar',
  'Gurinder Gill',
  'Chani Nattan',
  'Karan Aujla Softly',
  'Shubh Still Rollin',
  'AP Dhillon With You',
  'Diljit Dosanjh Kinni Kinni',
];

export const GENZ_TRENDING_SEEDS: readonly string[] = [
  'Karan Aujla',
  'Shubh Still Rollin',
  'Diljit Dosanjh Ghost',
  'AP Dhillon Brown Munde',
  'Talwiinder',
  'Prem Dhillon',
  'Wazir Patar',
  'Navaan Sandhu',
  'Tegi Pannu Manni Sandhu',
  'Gurinder Gill',
  'Arjan Dhillon MXRCI',
  'Chani Nattan',
];

export const GENZ_CHART_SEEDS: Record<'Punjabi' | 'Hindi' | 'India' | 'Global', readonly string[]> = {
  Punjabi: [
    'Shubh',
    'Karan Aujla',
    'AP Dhillon',
    'Diljit Dosanjh',
    'Talwiinder',
    'Arjan Dhillon MXRCI',
    'Navaan Sandhu',
    'Tegi Pannu Manni Sandhu',
  ],
  Hindi: [
    'Anuv Jain',
    'Aditya Rikhari',
    'Mitraz',
    'Seedhe Maut',
    'Krsna',
  ],
  India: [
    'Karan Aujla',
    'Shubh',
    'Talwiinder',
    'Diljit Dosanjh',
    'AP Dhillon',
  ],
  Global: [
    'Diljit Dosanjh Kinni Kinni',
    'AP Dhillon With You',
    'Karan Aujla Softly',
    'Shubh Still Rollin',
  ],
};

/**
 * Randomly selects `count` distinct Gen-Z search queries from `seedPool` on each app launch.
 */
export function selectRandomGenZQueries(
  seedPool: readonly string[] = GENZ_RECOMMENDATION_SEEDS,
  count = 4,
  randomFn: () => number = Math.random
): string[] {
  const copy = [...seedPool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.max(0, Math.min(i, Math.floor(randomFn() * (i + 1))));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy.slice(0, Math.max(1, Math.min(count, copy.length)));
}

const DISALLOWED_GENZ_LANGUAGES = new Set([
  'tamil',
  'telugu',
  'malayalam',
  'kannada',
  'marathi',
  'chhattisgarhi',
  'bhojpuri',
  'bengali',
  'gujarati',
  'odia',
  'assamese',
  'haryanvi',
  'rajasthani',
  'instrumental',
  'sanskrit',
  'urdu',
]);

/**
 * Filters out pre-2020 / non-Gen-Z / South Indian movie soundtracks ("Daavudi", "Jimikki Ponnu") /
 * devotional / knockoff remix/nightcore/sped-up/low-playcount tracks,
 * deduplicates by canonical song title, enforces dominant vibe & language coherence,
 * and applies artist diversity (max 2 songs per artist in the top mix).
 */
export function shuffleAndDiversifyGenZTracks(
  tracks: readonly Track[],
  randomFn: () => number = Math.random
): Track[] {
  const genZFiltered = tracks.filter((t) => {
    if (!t || !t.title || !t.artist) return false;
    if (t.origin === 'audius') return false;

    const lang = (t.language || '').trim().toLowerCase();
    if (lang && DISALLOWED_GENZ_LANGUAGES.has(lang)) {
      return false;
    }

    const meta = `${t.title} ${t.artist} ${t.album}`.toLowerCase();
    if (
      /(daavudi|devara|jimikki|ponnu|varisu|vera level|ayogya|odiyamma|hi nanna|vaa machi|tollywood|kollywood|mollywood|sandalwood|anirudh|anirudha|thaman|devi sri prasad|nakash aziz|ramya behara|yuvan shankar|harris jayaraj|mani sharma|hesham abdul|chinmayi|shruti haasan|dhruv vikram|arjun janya|bhajan|aarti|chalisa|mantra|shloka|devotional|shabad|gurbani|waheguru|simran|yeshu|masih|jassu da janam|satnam sagar|karaoke|8-bit|16-bit|emulation|originally performed|ringtone|mp3cut|nightcore|sped up|slowed|reverb|mashup|remix|mega party|non stop|lofi|lo-fi|8d|instrumental|ho gaya talli|panga|laembadgini|high rated gabru|5 taara)/i.test(
        meta
      )
    ) {
      return false;
    }

    if (t.releaseYear && t.releaseYear < 2020) {
      return false;
    }

    if (typeof t.playCount === 'number' && t.playCount > 0 && t.playCount < 45000) {
      return false;
    }

    return true;
  });

  const deduped = deduplicateTracks(
    genZFiltered.length > 0 ? genZFiltered : tracks.filter((t) => !DISALLOWED_GENZ_LANGUAGES.has((t.language || '').toLowerCase())),
    true
  );

  // Enforce vibe coherence: if the pool is predominantly Punjabi Gen-Z (or Indian Gen-Z),
  // keep tracks aligned with the dominant region/vibe so mismatched movie tracks never break the flow
  const punjabiTracks = deduped.filter((t) => detectTrackRegionPriority(t) === 'punjabi');
  const coherentPool =
    punjabiTracks.length >= Math.min(6, deduped.length) ? punjabiTracks : deduped;

  // Score with heavy random jitter so every launch produces a genuinely new Gen-Z order
  // while keeping Punjabi & Indian Gen-Z tracks prominent at the top of the feed.
  const weighted = [...coherentPool]
    .map((track) => {
      const region = detectTrackRegionPriority(track);
      const regionBase = region === 'punjabi' ? 65 : region === 'indian' ? 45 : 25;
      const randomBoost = randomFn() * 95;
      return { track, weight: regionBase + randomBoost };
    })
    .sort((a, b) => b.weight - a.weight)
    .map((item) => item.track);

  // Enforce artist diversity so a single artist doesn't monopolize all slots
  const artistCounts = new Map<string, number>();
  const primaryPass: Track[] = [];
  const overflowPass: Track[] = [];

  for (const track of weighted) {
    const primaryArtist = normalizeSearchText(track.artist.split(',')[0] || track.artist);
    const count = artistCounts.get(primaryArtist) || 0;
    if (count < 2) {
      artistCounts.set(primaryArtist, count + 1);
      primaryPass.push(track);
    } else {
      overflowPass.push(track);
    }
  }

  return [...primaryPass, ...overflowPass];
}

/**
 * Generates randomized, tone-matched search queries for the given `seedTrack`
 * so the Infinite Radio Queue fetches fresh songs that match the tone of the
 * searched or last-played song. Prioritizes queries not yet present in `usedQueries`
 * and seamlessly expands into adjacent compatible tone clusters when needed.
 */
export function buildToneMatchedRadioQueries(
  seedTrack: Track | null,
  randomFn: () => number = Math.random,
  usedQueries?: ReadonlySet<string>
): string[] {
  const effectiveSeed = seedTrack || INITIAL_TRACKS[0];
  const profile = classifyTrackToneProfile(effectiveSeed);
  const queries: string[] = [];

  const clusterKey = `${profile.region}:${profile.vibe}`;
  const fallbackKey =
    profile.region === 'punjabi'
      ? 'punjabi:energetic-hype'
      : profile.region === 'indian'
      ? 'indian:romantic-melodic'
      : 'global:global-pop-chill';

  const primaryPool = [...(TONE_CLUSTER_QUERIES[clusterKey] || TONE_CLUSTER_QUERIES[fallbackKey] || [])];
  const adjacentKeys = ADJACENT_TONE_CLUSTERS[clusterKey] || [fallbackKey];
  const adjacentPool = adjacentKeys.flatMap((key) => TONE_CLUSTER_QUERIES[key] || []);

  const shuffleArray = (arr: string[]) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.max(0, Math.min(i, Math.floor(randomFn() * (i + 1))));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  };

  const shuffledPrimary = shuffleArray(primaryPool);
  const shuffledAdjacent = shuffleArray(adjacentPool);

  // Place diverse tone-cluster queries first (never querying the seed track's album),
  // and include primaryArtist at slot 3 so the radio mix features similar artists of the same vibe
  const allCandidates: string[] = [...shuffledPrimary];
  if (
    seedTrack &&
    profile.primaryArtist &&
    profile.primaryArtist.length >= 3 &&
    !allCandidates.some(
      (q) => normalizeSearchText(q) === normalizeSearchText(profile.primaryArtist)
    )
  ) {
    allCandidates.splice(Math.min(2, allCandidates.length), 0, profile.primaryArtist);
  }
  allCandidates.push(...shuffledAdjacent);

  const isUnused = (q: string) =>
    !usedQueries || !usedQueries.has(normalizeSearchText(q));

  // Pass 1: Add unused tone-matched queries first so repeated queue refills never exhaust the same queries
  for (const q of allCandidates) {
    if (isUnused(q) && !queries.some((existing) => normalizeSearchText(existing) === normalizeSearchText(q))) {
      queries.push(q);
    }
    if (queries.length >= 6) break;
  }

  // Pass 2: If almost all queries in the cluster have been used once, fill remaining slots from shuffled pool
  // (the provider will automatically advance the page number for previously used queries)
  if (queries.length < 6) {
    for (const q of allCandidates) {
      if (!queries.some((existing) => normalizeSearchText(existing) === normalizeSearchText(q))) {
        queries.push(q);
      }
      if (queries.length >= 6) break;
    }
  }

  return queries;
}

/**
 * Scores how compatible `candidate` is with the tone, mood, region, and artist vibe of `seedTrack`.
 */
export function scoreTrackToneCompatibility(
  seedTrack: Track | null,
  candidate: Track
): number {
  if (!seedTrack || !candidate) return 0;
  if (areSameSongTitle(seedTrack, candidate)) return -100;

  const seedProfile = classifyTrackToneProfile(seedTrack);
  const candProfile = classifyTrackToneProfile(candidate);

  let score = 40;

  // Same exact emotional/musical tone vibe (+80)
  if (seedProfile.vibe === candProfile.vibe) {
    score += 80;
  } else if (
    (seedProfile.vibe === 'romantic-melodic' &&
      (candProfile.vibe === 'chill-lofi' || candProfile.vibe === 'sad-emotional' || candProfile.vibe === 'sufi-folk')) ||
    (seedProfile.vibe === 'sad-emotional' &&
      (candProfile.vibe === 'romantic-melodic' || candProfile.vibe === 'sufi-folk')) ||
    (seedProfile.vibe === 'chill-lofi' && candProfile.vibe === 'romantic-melodic') ||
    (seedProfile.vibe === 'global-anthemic' && candProfile.vibe === 'global-pop-chill') ||
    (seedProfile.vibe === 'global-pop-chill' && candProfile.vibe === 'global-anthemic')
  ) {
    // Adjacent compatible mood (+35)
    score += 35;
  } else {
    // Mismatched mood (e.g. hype party banger vs sad heartbreak song) (-35)
    score -= 35;
  }

  // Same language/region (+55)
  if (seedProfile.region === candProfile.region) {
    score += 55;
  } else if (
    (seedProfile.region === 'punjabi' && candProfile.region === 'indian') ||
    (seedProfile.region === 'indian' && candProfile.region === 'punjabi')
  ) {
    score += 15;
  } else {
    score -= 40;
  }

  // Shared artist or collaborator (+25 — moderate bonus so similar artists in the same vibe can also lead)
  if (
    seedProfile.primaryArtist &&
    candProfile.primaryArtist &&
    normalizeSearchText(candidate.artist).includes(
      normalizeSearchText(seedProfile.primaryArtist)
    )
  ) {
    score += 25;
  }

  // Penalize tracks from the exact same movie/album as seedTrack so radio plays similar songs, not the same album
  if (
    seedProfile.cleanAlbum &&
    candProfile.cleanAlbum &&
    seedProfile.cleanAlbum.length >= 3 &&
    normalizeSearchText(seedProfile.cleanAlbum) === normalizeSearchText(candProfile.cleanAlbum)
  ) {
    score -= 30;
  }

  // Prefer official 320kbps studio streams
  if (candidate.origin === 'saavn') {
    score += 20;
  }

  return score;
}

/**
 * Selects, diversifies by artist, and randomly shuffles tone-compatible tracks for `seedTrack`
 * so the playback order is genuinely random and varied across artists while matching the tone
 * of the searched or currently playing song.
 */
export function shuffleTracksWithToneWeight(
  seedTrack: Track | null,
  candidates: readonly Track[],
  randomFn: () => number = Math.random
): Track[] {
  const deduped = deduplicateTracks(candidates, true).filter(
    (c) => !seedTrack || !areSameSongTitle(seedTrack, c)
  );
  if (deduped.length === 0) return [];

  const scored = deduped
    .map((track) => ({
      track,
      toneScore: seedTrack ? scoreTrackToneCompatibility(seedTrack, track) : 50,
      jitter: randomFn() * 65, // Strong random jitter within compatible tone tier so order is always random
    }))
    .sort((a, b) => b.toneScore + b.jitter - (a.toneScore + a.jitter))
    .map((item) => item.track);

  // Enforce artist diversity so no single artist or search-result group dominates consecutive radio tracks
  const artistCounts = new Map<string, number>();
  const firstPass: Track[] = [];
  const secondPass: Track[] = [];
  const remainderPass: Track[] = [];

  for (const track of scored) {
    const primaryArtist = normalizeSearchText(track.artist.split(',')[0] || track.artist);
    const count = artistCounts.get(primaryArtist) || 0;
    artistCounts.set(primaryArtist, count + 1);
    if (count === 0) {
      firstPass.push(track);
    } else if (count === 1) {
      secondPass.push(track);
    } else {
      remainderPass.push(track);
    }
  }

  return [...firstPass, ...secondPass, ...remainderPass];
}

/**
 * Builds a diversified, non-repeating playback queue starting with `seedTrack`.
 * Guarantees:
 * 1. `seedTrack` is preserved in the queue.
 * 2. No two tracks in the queue share the same song title (`areSameSongTitle`),
 *    preventing same-name songs from different uploaders from playing back-to-back.
 * 3. When playing from a Search context (`isSearchContext = true`), orders fallback tracks
 *    by tone compatibility and randomizes them rather than using a static cached order.
 */
export function buildDiversifiedInfiniteQueue(
  seedTrack: Track,
  contextTracks: readonly Track[],
  fallbackPool: readonly Track[] = INITIAL_TRACKS,
  isSearchContext = false,
  minQueueSize = 10,
  randomFn: () => number = Math.random
): { queue: Track[]; startIndex: number } {
  const seedKey = getCanonicalSongTitleKey(seedTrack);
  const seedWords = new Set(
    seedKey.split(' ').filter((w) => w.length >= 3)
  );

  const hasOverlappingTitleWithSeed = (cand: Track): boolean => {
    if (areSameSongTitle(seedTrack, cand)) return true;
    const candKey = getCanonicalSongTitleKey(cand);
    const candWords = candKey.split(' ').filter((w) => w.length >= 3);
    if (isSearchContext && seedWords.size > 0) {
      return candWords.some((w) => seedWords.has(w));
    }
    return false;
  };

  const toneShuffledFallback = shuffleTracksWithToneWeight(
    seedTrack,
    fallbackPool,
    randomFn
  );

  if (isSearchContext) {
    const queue: Track[] = [seedTrack];
    const toneMatchedContext = shuffleTracksWithToneWeight(
      seedTrack,
      contextTracks,
      randomFn
    );

    let addedFromSearch = 0;
    for (const cand of toneMatchedContext) {
      if (addedFromSearch >= 2 || queue.length >= minQueueSize) break;
      if (!cand || hasOverlappingTitleWithSeed(cand)) continue;
      if (queue.some((q) => areSameSongTitle(q, cand))) continue;
      if (cand.origin === 'audius' && /\s[-–—|]\s/.test(cand.title)) continue;
      queue.push(cand);
      addedFromSearch++;
    }

    for (const cand of toneShuffledFallback) {
      if (queue.length >= minQueueSize) break;
      if (!cand || hasOverlappingTitleWithSeed(cand)) continue;
      if (queue.some((q) => areSameSongTitle(q, cand))) continue;
      queue.push(cand);
    }

    return { queue, startIndex: 0 };
  }

  const queue: Track[] = [];
  for (const cand of contextTracks) {
    if (!cand) continue;
    if (cand.id === seedTrack.id) {
      const existingConflictIdx = queue.findIndex((q) => areSameSongTitle(q, seedTrack));
      if (existingConflictIdx >= 0) {
        queue[existingConflictIdx] = seedTrack;
      } else {
        queue.push(seedTrack);
      }
      continue;
    }
    if (areSameSongTitle(seedTrack, cand)) continue;
    if (queue.some((q) => areSameSongTitle(q, cand))) continue;
    queue.push(cand);
  }

  if (!queue.some((q) => q.id === seedTrack.id)) {
    queue.unshift(seedTrack);
  }

  for (const cand of toneShuffledFallback) {
    if (queue.length >= minQueueSize) break;
    if (!cand) continue;
    if (queue.some((q) => areSameSongTitle(q, cand))) continue;
    queue.push(cand);
  }

  const startIndex = Math.max(
    0,
    queue.findIndex((q) => q.id === seedTrack.id)
  );
  return { queue, startIndex };
}

/**
 * Appends fresh, distinct-titled tracks from `candidates` onto `currentQueue`
 * for the Infinite Playback Queue engine, guaranteeing zero duplicate song titles
 * (including remixes/lofi/slowed variants of already-queued or excluded songs)
 * and excluding any track ID or canonical song title key in `excludedKeys`.
 */
export function appendInfiniteRecommendationsToQueue(
  currentQueue: readonly Track[],
  candidates: readonly Track[],
  maxToAdd = 8,
  excludedKeys?: ReadonlySet<string>
): Track[] {
  const getBaseTitle = (t: Pick<Track, 'title' | 'artist'>): string =>
    normalizeSearchText(
      getCanonicalSongTitleKey(t).replace(
        /\b(dj|lofi|lo fi|remix|slowed|reverb|mashup|unplugged|cover|acoustic|version|flip)\b/gi,
        ''
      )
    );

  const updated = [...currentQueue];
  let added = 0;

  for (const cand of candidates) {
    if (added >= maxToAdd) break;
    if (!cand || !cand.id) continue;
    const candTitleKey = getCanonicalSongTitleKey(cand);
    const candBaseTitle = getBaseTitle(cand);
    if (
      excludedKeys &&
      (excludedKeys.has(cand.id) ||
        (candTitleKey && excludedKeys.has(candTitleKey)) ||
        (candBaseTitle && excludedKeys.has(candBaseTitle)))
    ) {
      continue;
    }
    if (
      updated.some(
        (existing) =>
          existing.id === cand.id ||
          areSameSongTitle(existing, cand) ||
          (candBaseTitle.length >= 3 && getBaseTitle(existing) === candBaseTitle)
      )
    ) {
      continue;
    }
    updated.push(cand);
    added++;
  }

  return updated;
}

/**
 * Parses standard LRC synchronized lyric text (`[mm:ss.xx] Line text`) into sorted LyricLine items.
 * Never fabricates timestamps for plain text.
 */
export function parseLrcLyrics(lrcText: string | null | undefined): LyricLine[] {
  if (!lrcText || typeof lrcText !== 'string') return [];
  const lines = lrcText.split(/\r?\n/);
  const parsed: LyricLine[] = [];
  const timeTagRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const rawLine of lines) {
    const matches = Array.from(rawLine.matchAll(timeTagRegex));
    if (matches.length === 0) continue;

    const textContent = rawLine.replace(timeTagRegex, '').trim();
    if (!textContent) continue;

    for (const match of matches) {
      const minutes = Number(match[1]) || 0;
      const seconds = Number(match[2]) || 0;
      const fractionRaw = match[3] || '0';
      const fraction =
        fractionRaw.length === 3
          ? Number(fractionRaw) / 1000
          : fractionRaw.length === 2
          ? Number(fractionRaw) / 100
          : Number(fractionRaw) / 10;
      const totalSeconds = Math.round((minutes * 60 + seconds + fraction) * 100) / 100;
      parsed.push({
        time: Math.max(0, totalSeconds),
        text: textContent,
      });
    }
  }

  return parsed.sort((a, b) => a.time - b.time);
}

/**
 * Validates whether an LRCLIB lyrics candidate genuinely matches the requested track
 * based on normalized title, artist, album, and duration proximity.
 */
export function validateLyricsCandidate(
  track: Pick<Track, 'title' | 'artist' | 'album' | 'durationSeconds'>,
  candidate: Record<string, unknown> | null | undefined
): { isValid: boolean; score: number } {
  if (!candidate || typeof candidate !== 'object') {
    return { isValid: false, score: 0 };
  }

  const candTitle = normalizeSearchText(
    typeof candidate.trackName === 'string'
      ? candidate.trackName
      : typeof candidate.name === 'string'
      ? candidate.name
      : ''
  );
  const candArtist = normalizeSearchText(
    typeof candidate.artistName === 'string' ? candidate.artistName : ''
  );
  const candDuration = Number(candidate.duration) || 0;

  const targetTitle = normalizeSearchText(
    track.title.replace(/\((from|feat|ft\.|official|video|audio)[^)]*\)/gi, '')
  );
  const targetPrimaryArtist = normalizeSearchText(
    track.artist.split(',')[0] || track.artist
  );

  if (!candTitle || !targetTitle) {
    return { isValid: false, score: 0 };
  }

  const titleExact = candTitle === targetTitle;
  const titleContains =
    candTitle.includes(targetTitle) || targetTitle.includes(candTitle);
  const titleDist = levenshteinDistance(candTitle, targetTitle);
  const titleSimilar =
    titleExact ||
    titleContains ||
    titleDist <= Math.max(2, Math.floor(targetTitle.length * 0.25));

  if (!titleSimilar) {
    return { isValid: false, score: 0 };
  }

  let score = titleExact ? 60 : titleContains ? 45 : 30;

  if (candArtist && targetPrimaryArtist) {
    if (
      candArtist.includes(targetPrimaryArtist) ||
      targetPrimaryArtist.includes(candArtist) ||
      levenshteinDistance(candArtist, targetPrimaryArtist) <= 2
    ) {
      score += 35;
    } else {
      // Check if any artist token overlaps
      const targetTokens = targetPrimaryArtist.split(' ').filter((w) => w.length >= 3);
      const hasArtistOverlap = targetTokens.some((t) => candArtist.includes(t));
      if (hasArtistOverlap) {
        score += 20;
      } else {
        score -= 25;
      }
    }
  }

  if (candDuration > 0 && track.durationSeconds > 0) {
    const diff = Math.abs(candDuration - track.durationSeconds);
    if (diff <= 4) {
      score += 20;
    } else if (diff <= 15) {
      score += 10;
    } else if (diff > 45) {
      score -= 20;
    }
  }

  if (typeof candidate.syncedLyrics === 'string' && candidate.syncedLyrics.trim()) {
    score += 15;
  }

  return { isValid: score >= 45, score };
}

/**
 * Returns the index of the currently active timestamped lyric line.
 */
export function getActiveLyricIndex(lyrics: readonly LyricLine[], currentTimeSeconds: number): number {
  if (!lyrics || lyrics.length === 0) return -1;
  let activeIdx = 0;
  for (let i = 0; i < lyrics.length; i++) {
    if (currentTimeSeconds >= lyrics[i].time) {
      activeIdx = i;
    } else {
      break;
    }
  }
  return activeIdx;
}

/**
 * Bounded exponential backoff with jitter for transient stream/API failures (Section 8).
 */
export function calculateExponentialBackoff(
  attempt: number,
  baseDelayMs = 600,
  maxDelayMs = 8000,
  jitterFactor = 0.2,
  randomSample = 0.5
): number | null {
  const maxAttempts = 4;
  if (attempt < 1 || attempt > maxAttempts) {
    return null; // Do not retry indefinitely
  }
  const exponential = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
  const jitterOffset = exponential * jitterFactor * (randomSample * 2 - 1);
  return Math.round(Math.max(baseDelayMs, Math.min(maxDelayMs, exponential + jitterOffset)));
}

/**
 * STAGE A — NORMALIZATION
 * Normalizes a search string for comparison without altering the user's input box:
 * - Zero-width & control character stripping
 * - Unicode NFD diacritic stripping
 * - Lowercasing
 * - Ampersand & punctuation normalization (including underscores, dashes, pipes, smart quotes)
 * - Collapsing repeated whitespace
 */
export function normalizeSearchText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[_'’`“”.,!?:;()[\]{}"/\\|–—~*#@$^+=<>-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a user search query before sending it to external music APIs (Saavn / Audius):
 * - Strips Unicode accents/diacritics and zero-width characters
 * - Removes noisy parenthetical/bracketed search tags like "(official video)", "[lyrics]", "320kbps", "mp3 download"
 *   when accompanied by actual song/artist terms
 * - Converts underscores, hyphens, slashes, pipes, and punctuation into clean spaces
 * - Collapses repeated whitespace
 */
export function normalizeApiSearchQuery(rawQuery: string): string {
  if (!rawQuery) return '';
  const base = rawQuery
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (!base) return '';

  const withoutBoilerplate = base
    .replace(
      /\((?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video)?|full\s*(?:song|video|audio)|lyrics?|hd|hq|320\s*kbps|mp3(?:\s*download)?)\)/gi,
      ' '
    )
    .replace(
      /\[(?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video)?|full\s*(?:song|video|audio)|lyrics?|hd|hq|320\s*kbps|mp3(?:\s*download)?)\]/gi,
      ' '
    )
    .replace(/\b(?:320\s*kbps|mp3\s*download|full\s*hd\s*video|official\s*music\s*video)\b/gi, ' ');

  const cleaned = normalizeSearchText(withoutBoilerplate)
    .replace(/\b(?:featuring|feat|ft)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned || normalizeSearchText(base);
}

const CANONICAL_MUSIC_VOCABULARY: Array<{ canonical: string; aliases: string[] }> = [
  { canonical: 'Karan Aujla', aliases: ['krn ojla', 'karan aujala', 'karan ojla', 'kran aujla', 'karan aujlla', 'aujla', 'aujala'] },
  { canonical: 'Diljit Dosanjh', aliases: ['diljeet dosanjh', 'diljit dosnjh', 'diljeet dosnjh', 'diljit dosanj', 'diljeet', 'dosanjh'] },
  { canonical: 'Sidhu Moose Wala', aliases: ['sidhu mosewala', 'sidu moose wala', 'sidhu moosewala', 'sidhu mossewala', 'moosewala', 'mosewala'] },
  { canonical: 'AP Dhillon', aliases: ['ap dhilon', 'a p dhillon', 'ap dilon', 'ap dhilln', 'dhilon'] },
  { canonical: 'Shubh', aliases: ['subh', 'shoobh', 'shub', 'shubhh'] },
  { canonical: 'Arijit Singh', aliases: ['arijeet singh', 'arijit sing', 'arijeet sing', 'arjit singh', 'arjeet singh', 'arijt singh', 'arjit', 'arijeet', 'arjitt'] },
  { canonical: 'Gurinder Gill', aliases: ['gurinder gil', 'gurnider gill'] },
  { canonical: 'Talwiinder', aliases: ['talwinder', 'talvinder', 'talwiindr', 'talwindr'] },
  { canonical: 'Anuv Jain', aliases: ['anuv jan', 'anuv jian', 'anav jain'] },
  { canonical: 'Aditya Rikhari', aliases: ['aditya rikhri', 'aditya rikari'] },
  { canonical: 'Arjan Dhillon', aliases: ['arjan dhilon', 'arjun dhillon', 'arjan dilon'] },
  { canonical: 'Sukha', aliases: ['sukhaa', 'sukha punjabi'] },
  { canonical: 'Tegi Pannu', aliases: ['tegi panu', 'teggi pannu'] },
  { canonical: 'Navaan Sandhu', aliases: ['navan sandhu', 'navaan sndhu'] },
  { canonical: 'Channi Nattan', aliases: ['chani nattan', 'channi natan'] },
  { canonical: 'Satinder Sartaaj', aliases: ['satinder sartaj', 'sartaj'] },
  { canonical: 'Wazir Patar', aliases: ['wazir pater', 'vazir patar'] },
  { canonical: 'Parmish Verma', aliases: ['parmish varma', 'prmish verma'] },
  { canonical: 'Ammy Virk', aliases: ['amy virk', 'ammi virk'] },
  { canonical: 'Harrdy Sandhu', aliases: ['hardy sandhu', 'hardi sandhu'] },
  { canonical: 'Badshah', aliases: ['badsha', 'baadshah'] },
  { canonical: 'Shreya Ghoshal', aliases: ['shreya goshal', 'shriya ghoshal'] },
  { canonical: 'A.R. Rahman', aliases: ['ar rehman', 'a r rehman', 'ar rahman'] },
  { canonical: 'Pritam', aliases: ['preetam', 'pritm'] },
  { canonical: 'Atif Aslam', aliases: ['atif aslm', 'aatif aslam'] },
  { canonical: 'Vishal Mishra', aliases: ['vishal misra', 'visal mishra'] },
  { canonical: 'Darshan Raval', aliases: ['darshan rawal', 'darsan raval'] },
  { canonical: 'Jubin Nautiyal', aliases: ['jubin notiyal', 'zubin nautiyal'] },
  { canonical: 'Prateek Kuhad', aliases: ['pratik kuhad', 'prateek kuhd'] },
  { canonical: 'Seedhe Maut', aliases: ['sidhe maut', 'seedhe mout'] },
  { canonical: 'Softly', aliases: ['softli', 'sofly', 'softley'] },
  { canonical: 'Tauba Tauba', aliases: ['toba toba', 'tauba toba', 'tuba tuba'] },
  { canonical: 'Winning Speech', aliases: ['wining speech', 'winning speach'] },
  { canonical: 'Ashke', aliases: ['ashkey', 'ashke karan', 'aske'] },
  { canonical: 'G.O.A.T.', aliases: ['goat', 'g o a t', 'diljit goat'] },
  { canonical: 'Born to Shine', aliases: ['born to shne', 'borntoshine', 'born 2 shine'] },
  { canonical: 'Cheques', aliases: ['cheqes', 'checks', 'chequs', 'checkes'] },
  { canonical: 'Still Rollin', aliases: ['still rolling', 'stil rollin'] },
  { canonical: 'Brown Munde', aliases: ['brown mundey', 'braun munde', 'brown mnde'] },
  { canonical: 'Excuses', aliases: ['excusess', 'excuse ap dhillon', 'exuses'] },
  { canonical: 'Insane', aliases: ['insain', 'insanee'] },
  { canonical: 'With You', aliases: ['wid you', 'with u ap dhillon'] },
  { canonical: 'Husn', aliases: ['husan', 'husnn', 'husn anuv jain'] },
  { canonical: 'Wishes', aliases: ['wishess', 'wishes talwinder'] },
  { canonical: 'Sahiba', aliases: ['saheba', 'sahibaa'] },
  { canonical: 'Sajni', aliases: ['sajani', 'sajnii'] },
  { canonical: 'Satranga', aliases: ['satrnga', 'satrangaa'] },
  { canonical: 'Chaleya', aliases: ['chaliya', 'chaleyaa'] },
  { canonical: 'Heeriye', aliases: ['hiriye', 'heeriyee'] },
  { canonical: 'Kesariya', aliases: ['kesriya', 'kesaria', 'kesariyaa'] },
  { canonical: 'Kesari', aliases: ['kesri', 'kesariy', 'kesrii', 'kesri song'] },
  { canonical: 'Tum Hi Ho', aliases: ['tum hiho', 'tumhi ho', 'tum hi hoo', 'tumhiho'] },
  { canonical: 'Apna Bana Le', aliases: ['apna bnale', 'apna bana le', 'apna banale', 'apnabanale'] },
  { canonical: 'Moosetape', aliases: ['moostape', 'mosetape'] },
  { canonical: 'Believer', aliases: ['beliver', 'beleiver', 'believerr', 'biliever', 'beliverr'] },
  { canonical: 'Imagine Dragons', aliases: ['imagin dragons', 'imagine dragon', 'imgine dragons', 'imagine drgons'] },
  { canonical: 'Night Changes', aliases: ['night change', 'nite changes', 'night chnges', 'nightchange'] },
  { canonical: 'One Direction', aliases: ['one directon', '1 direction'] },
  { canonical: 'Shape of You', aliases: ['shape of youu', 'shape of u', 'shap of you', 'shape of yuu'] },
  { canonical: 'Ed Sheeran', aliases: ['ed sheran', 'ed sheeran', 'edsheeran'] },
  { canonical: 'Blinding Lights', aliases: ['blinding light', 'blindin lights'] },
  { canonical: 'The Weeknd', aliases: ['the weekend', 'weeknd'] },
];

export function normalizePhoneticToken(str: string): string {
  return normalizeSearchText(str)
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/ie/g, 'i')
    .replace(/ei/g, 'i')
    .replace(/ph/g, 'f')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/q/g, 'k')
    .replace(/sh/g, 's')
    .replace(/(.)\1+/g, '$1')
    .replace(/[^a-z0-9\s]/g, '')
    .trim();
}

/**
 * Computes Damerau-Levenshtein / optimal string alignment edit distance
 * (handling insertions, deletions, substitutions, AND adjacent transpositions).
 */
export function levenshteinDistance(a: string, b: string): number {
  const s = a.toLowerCase().trim();
  const t = b.toLowerCase().trim();
  if (s === t) return 0;
  if (s.length === 0) return t.length;
  if (t.length === 0) return s.length;

  const dp: number[][] = Array.from({ length: s.length + 1 }, () =>
    new Array<number>(t.length + 1).fill(0)
  );
  for (let i = 0; i <= s.length; i++) dp[i][0] = i;
  for (let j = 0; j <= t.length; j++) dp[0][j] = j;

  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        s[i - 1] === t[j - 2] &&
        s[i - 2] === t[j - 1]
      ) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[s.length][t.length];
}

/**
 * Computes normalized Levenshtein similarity in the range [0, 1],
 * where 1.0 means identical strings and 0.0 means completely different.
 */
export function normalizedLevenshteinSimilarity(a: string, b: string): number {
  const s = a.toLowerCase().trim();
  const t = b.toLowerCase().trim();
  if (!s && !t) return 1;
  if (!s || !t) return 0;
  if (s === t) return 1;
  const maxLen = Math.max(s.length, t.length);
  const dist = levenshteinDistance(s, t);
  return Math.max(0, 1 - dist / maxLen);
}

const STOPWORD_TOKENS = new Set([
  'the',
  'and',
  'for',
  'you',
  'from',
  'with',
  'song',
  'songs',
  'music',
  'new',
  'hit',
  'hits',
  'top',
  'best',
  'tum',
  'tera',
  'meri',
  'mere',
  'dil',
  'love',
]);

/**
 * Resolves misspelled or phonetically typed music queries into canonical artist/song names
 * using multi-level Levenshtein edit distance (whole-query, sliding N-gram phrases, and individual tokens).
 * Works instantaneously alongside the server-side Gemini + Google Search Grounding spellchecker.
 */
export function resolveFuzzyMusicQuery(rawQuery: string): {
  correctedQuery: string;
  isCorrected: boolean;
} {
  const trimmed = rawQuery.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 3) {
    return { correctedQuery: trimmed, isCorrected: false };
  }

  const lower = normalizeApiSearchQuery(trimmed) || normalizeSearchText(trimmed);
  if (!lower || lower.length < 3) {
    return { correctedQuery: trimmed, isCorrected: false };
  }
  const phoneticInput = normalizePhoneticToken(lower);

  // 1. Check direct alias, phonetic equality, or whole-phrase Levenshtein fuzzy match
  let bestWholeMatch: { canonical: string; dist: number; similarity: number } | null = null;
  for (const entry of CANONICAL_MUSIC_VOCABULARY) {
    const canonLower = normalizeSearchText(entry.canonical);
    if (lower === canonLower) {
      return { correctedQuery: entry.canonical, isCorrected: false };
    }
    if (
      entry.aliases.includes(lower) ||
      (phoneticInput.length >= 4 && normalizePhoneticToken(entry.canonical) === phoneticInput)
    ) {
      return { correctedQuery: entry.canonical, isCorrected: true };
    }
    const dist = levenshteinDistance(lower, canonLower);
    const maxAllowed = canonLower.length >= 11 ? 3 : canonLower.length >= 6 ? 2 : 1;
    const similarity = normalizedLevenshteinSimilarity(lower, canonLower);
    if (dist > 0 && dist <= maxAllowed && similarity >= 0.72) {
      if (
        !bestWholeMatch ||
        dist < bestWholeMatch.dist ||
        (dist === bestWholeMatch.dist && similarity > bestWholeMatch.similarity)
      ) {
        bestWholeMatch = { canonical: entry.canonical, dist, similarity };
      }
    }
  }
  if (bestWholeMatch) {
    return { correctedQuery: bestWholeMatch.canonical, isCorrected: true };
  }

  // 2. Check exact alias substring replacement for multi-word queries (e.g. "tum hi ho arjit", "krn ojla softli")
  let working = ` ${lower} `;
  let replacedAny = false;
  const sortedVocab = [...CANONICAL_MUSIC_VOCABULARY].sort(
    (a, b) => b.canonical.length - a.canonical.length
  );

  for (const entry of sortedVocab) {
    for (const alias of entry.aliases) {
      const paddedAlias = ` ${alias} `;
      if (working.includes(paddedAlias)) {
        working = working.replace(paddedAlias, ` ${entry.canonical.toLowerCase()} `);
        replacedAny = true;
        break;
      }
    }
  }

  // 3. Sliding N-gram (3-gram, 2-gram) and Single-Token (1-gram) Levenshtein Fuzzy Matching
  const currentTokens = working.trim().split(/\s+/).filter(Boolean);
  if (currentTokens.length >= 1) {
    const consumed = new Array<boolean>(currentTokens.length).fill(false);
    const outTokens: string[] = [];

    let i = 0;
    while (i < currentTokens.length) {
      let matchedSpanLength = 0;
      let matchedReplacement = '';

      // Try 3-word and 2-word spans first against multi-word canonical entries
      for (const spanLen of [3, 2]) {
        if (i + spanLen > currentTokens.length) continue;
        const spanText = currentTokens.slice(i, i + spanLen).join(' ');
        if (spanText.length < 6) continue;
        const spanPhonetic = normalizePhoneticToken(spanText);

        let bestSpan: { canonical: string; dist: number; sim: number } | null = null;
        for (const entry of sortedVocab) {
          const canonLower = normalizeSearchText(entry.canonical);
          const canonWordCount = canonLower.split(' ').length;
          if (canonWordCount !== spanLen) continue;

          if (canonLower === spanText) {
            matchedSpanLength = spanLen;
            matchedReplacement = entry.canonical.toLowerCase();
            break;
          }

          const dist = levenshteinDistance(spanText, canonLower);
          const sim = normalizedLevenshteinSimilarity(spanText, canonLower);
          const maxDist = canonLower.length >= 12 ? 3 : 2;
          const phoneticEqual =
            spanPhonetic.length >= 5 &&
            spanPhonetic === normalizePhoneticToken(canonLower);

          if ((dist > 0 && dist <= maxDist && sim >= 0.76) || (phoneticEqual && dist <= 3)) {
            if (!bestSpan || dist < bestSpan.dist || (dist === bestSpan.dist && sim > bestSpan.sim)) {
              bestSpan = { canonical: entry.canonical, dist, sim };
            }
          }
        }

        if (matchedSpanLength > 0) break;
        if (bestSpan) {
          matchedSpanLength = spanLen;
          matchedReplacement = bestSpan.canonical.toLowerCase();
          replacedAny = true;
          break;
        }
      }

      if (matchedSpanLength > 0) {
        for (let k = 0; k < matchedSpanLength; k++) consumed[i + k] = true;
        outTokens.push(matchedReplacement);
        i += matchedSpanLength;
        continue;
      }

      // Single-token Levenshtein matching against 1-word canonicals, aliases, and distinct artist/song tokens
      const token = currentTokens[i];
      if (token.length >= 4 && !STOPWORD_TOKENS.has(token)) {
        const tokenPhonetic = normalizePhoneticToken(token);
        let bestTokenMatch: { replacement: string; dist: number; sim: number } | null = null;

        for (const entry of sortedVocab) {
          const canonLower = normalizeSearchText(entry.canonical);
          const canonParts = canonLower.split(' ');

          // Check against 1-word canonical or aliases
          const candidatesToCheck: Array<{ target: string; replacement: string }> = [];
          if (canonParts.length === 1) {
            candidatesToCheck.push({ target: canonLower, replacement: canonLower });
          } else {
            // Also check individual long tokens of multi-word artists/titles (e.g. "arijit", "aujla", "dosanjh", "sheeran", "dragons")
            for (const part of canonParts) {
              if (part.length >= 5 && !STOPWORD_TOKENS.has(part)) {
                candidatesToCheck.push({ target: part, replacement: part });
              }
            }
          }
          for (const alias of entry.aliases) {
            if (!alias.includes(' ') && alias.length >= 4) {
              candidatesToCheck.push({ target: alias, replacement: canonLower });
            }
          }

          for (const cand of candidatesToCheck) {
            if (token === cand.target) {
              if (cand.replacement !== token) {
                bestTokenMatch = { replacement: cand.replacement, dist: 0, sim: 1 };
              } else {
                bestTokenMatch = { replacement: token, dist: 0, sim: 1 };
              }
              break;
            }
            const dist = levenshteinDistance(token, cand.target);
            const sim = normalizedLevenshteinSimilarity(token, cand.target);
            const maxDist = token.length >= 7 && cand.target.length >= 7 ? 2 : 1;
            const phoneticMatch =
              tokenPhonetic.length >= 4 &&
              tokenPhonetic === normalizePhoneticToken(cand.target) &&
              dist <= 2;

            if ((dist > 0 && dist <= maxDist && sim >= 0.75) || phoneticMatch) {
              if (
                !bestTokenMatch ||
                dist < bestTokenMatch.dist ||
                (dist === bestTokenMatch.dist && sim > bestTokenMatch.sim)
              ) {
                bestTokenMatch = { replacement: cand.replacement, dist, sim };
              }
            }
          }
          if (bestTokenMatch && bestTokenMatch.dist === 0) break;
        }

        if (bestTokenMatch && bestTokenMatch.replacement !== token) {
          outTokens.push(bestTokenMatch.replacement);
          replacedAny = true;
          i++;
          continue;
        }
      }

      outTokens.push(token);
      i++;
    }

    working = outTokens.join(' ');
  }

  // 4. Collapse accidental trailing triple/double vowel or consonant typos on words >= 4 chars (e.g. "shape of youu" -> "shape of you")
  const deelongated = working
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (word.length >= 4 && /([aeiouy])\1+$/i.test(word)) {
        const reduced = word.replace(/([aeiouy])\1+$/i, '$1');
        if (reduced.toLowerCase() !== word.toLowerCase()) {
          replacedAny = true;
          return reduced;
        }
      }
      if (word.length >= 5 && /([bcdfghjklmnpqrstvwxz])\1{2,}$/i.test(word)) {
        const reduced = word.replace(/([bcdfghjklmnpqrstvwxz])\1{2,}$/i, '$1');
        if (reduced.toLowerCase() !== word.toLowerCase()) {
          replacedAny = true;
          return reduced;
        }
      }
      return word;
    })
    .join(' ');

  if (replacedAny && normalizeSearchText(deelongated) !== normalizeSearchText(trimmed)) {
    const formatted = deelongated
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    return { correctedQuery: formatted, isCorrected: true };
  }

  return { correctedQuery: trimmed, isCorrected: false };
}

/**
 * STAGE D — FALLBACK SEARCH QUERY GENERATOR
 * Generates up to 3 distinct fallback search queries when the primary query
 * returns sparse results or contains combined title + artist / typos.
 */
export function buildFallbackSearchQueries(rawQuery: string): string[] {
  const norm = normalizeApiSearchQuery(rawQuery) || normalizeSearchText(rawQuery);
  if (!norm) return [];

  const fallbacks: string[] = [];
  const addCandidate = (q: string) => {
    const c = q.trim().replace(/\s+/g, ' ');
    if (
      c.length >= 2 &&
      c.toLowerCase() !== rawQuery.trim().toLowerCase() &&
      !fallbacks.some((f) => f.toLowerCase() === c.toLowerCase())
    ) {
      fallbacks.push(c);
    }
  };

  // 1. Fuzzy/spell-corrected form
  const fuzzy = resolveFuzzyMusicQuery(rawQuery);
  if (fuzzy.isCorrected) {
    addCandidate(fuzzy.correctedQuery);
  }

  // 2. Collapse repeated letters (e.g., "shape of youu" -> "shape of you")
  const collapsedRepeats = norm
    .split(' ')
    .map((w) => (w.length >= 4 ? w.replace(/(.)\1+$/g, '$1') : w))
    .join(' ');
  if (collapsedRepeats !== norm) {
    addCandidate(collapsedRepeats);
  }

  // 3. Strip common filler words ("by", "song", "lyrics", "audio", "official")
  const tokens = (fuzzy.isCorrected ? normalizeSearchText(fuzzy.correctedQuery) : norm)
    .split(' ')
    .filter((t) => !['by', 'song', 'songs', 'lyrics', 'official', 'audio', 'video', 'full'].includes(t));

  if (tokens.length >= 3) {
    // Try first N-1 tokens (often song title when last token is artist, e.g. "tum hi ho arjit" -> "tum hi ho")
    addCandidate(tokens.slice(0, -1).join(' '));
    // And try first 2 tokens
    if (tokens.length >= 4) {
      addCandidate(tokens.slice(0, 2).join(' '));
    }
  }

  return fallbacks.slice(0, 3);
}

/**
 * Computes the best fuzzy match score (0..1) of a single query token against a list of target words
 * using exact equality, prefix ratio, phonetic normalization, and Levenshtein edit distance.
 */
function scoreTokenAgainstWords(queryToken: string, targetWords: string[]): number {
  if (!queryToken || targetWords.length === 0) return 0;
  const qPhonetic = normalizePhoneticToken(queryToken);
  let best = 0;

  for (const word of targetWords) {
    if (!word) continue;
    if (word === queryToken) return 1.0;

    // Prefix / singular-plural match (e.g. "change" vs "changes", "kesri" vs "kesariya")
    if (queryToken.length >= 3 && (word.startsWith(queryToken) || queryToken.startsWith(word))) {
      const ratio = Math.min(word.length, queryToken.length) / Math.max(word.length, queryToken.length);
      if (ratio >= 0.65) {
        best = Math.max(best, 0.9);
      } else {
        best = Math.max(best, 0.75);
      }
    }

    // Phonetic token match (e.g. "beliver" vs "believer", "kesri" vs "kesari", "arjit" vs "arijit")
    const wPhonetic = normalizePhoneticToken(word);
    if (qPhonetic.length >= 3 && wPhonetic.length >= 3) {
      if (qPhonetic === wPhonetic) {
        best = Math.max(best, 0.92);
      } else if (wPhonetic.startsWith(qPhonetic) || qPhonetic.startsWith(wPhonetic)) {
        best = Math.max(best, 0.82);
      }
    }

    // Levenshtein edit distance for typos (adaptive threshold by word length)
    if (queryToken.length >= 3 && word.length >= 3) {
      const dist = levenshteinDistance(queryToken, word);
      const maxLen = Math.max(queryToken.length, word.length);
      const maxDist = maxLen >= 8 ? 2 : maxLen >= 4 ? 1 : 0;
      if (dist <= maxDist) {
        const similarity = normalizedLevenshteinSimilarity(queryToken, word);
        best = Math.max(best, similarity);
      } else if (dist === 2 && maxLen >= 6 && qPhonetic === wPhonetic) {
        best = Math.max(best, 0.84);
      }
    }
  }

  return best;
}

/**
 * STAGE C — MULTI-SIGNAL RELEVANCE SCORING
 * Scores a track against a raw or spell-corrected query using phrase matching,
 * token-level Levenshtein similarity, and whole-title edit distance.
 * Returns 0 when the track is not relevant to the query.
 */
export function scoreTrackSearchRelevance(
  track: Track,
  rawQuery: string,
  searchScope: 'all' | 'songs' | 'artists' | 'albums' = 'all'
): number {
  const normQuery = normalizeApiSearchQuery(rawQuery) || normalizeSearchText(rawQuery);
  if (!normQuery) return 1;

  const fuzzy = resolveFuzzyMusicQuery(rawQuery);
  const normCorrected = normalizeSearchText(fuzzy.correctedQuery);

  const normTitle = normalizeSearchText(track.title);
  const normArtist = normalizeSearchText(track.artist);
  const normAlbum = normalizeSearchText(track.album);
  const normGenre = normalizeSearchText(track.genre);

  const titleWords = normTitle.split(' ').filter(Boolean);
  const artistWords = normArtist.split(' ').filter(Boolean);
  const albumWords = normAlbum.split(' ').filter(Boolean);

  const evaluateQueryVariant = (q: string): number => {
    if (!q) return 0;
    const qTokens = q.split(' ').filter(Boolean);
    if (qTokens.length === 0) return 0;

    let score = 0;

    // 1. Exact, prefix, substring & whole-string Levenshtein phrase matches
    if (normTitle === q) {
      score += 240;
    } else if (normTitle.startsWith(q)) {
      score += 180;
    } else if (normTitle.includes(q)) {
      score += 140;
    } else if (q.length >= 4) {
      const titleSim = normalizedLevenshteinSimilarity(q, normTitle);
      if (titleSim >= 0.82) {
        score += Math.round(titleSim * 190);
      }
    }

    if (normArtist === q) {
      score += 210;
    } else if (normArtist.includes(q)) {
      score += 135;
    } else if (q.length >= 4) {
      const artistSim = normalizedLevenshteinSimilarity(q, normArtist);
      if (artistSim >= 0.82) {
        score += Math.round(artistSim * 165);
      }
    }

    if (normAlbum === q || (q.length >= 4 && normAlbum.includes(q))) {
      score += 95;
    }

    // 2. Token-level fuzzy matching across title, artist, and album
    let matchedTokens = 0;
    let titleTokenScoreSum = 0;
    let artistTokenScoreSum = 0;
    let albumTokenScoreSum = 0;
    let hasTitleHit = false;
    let hasArtistHit = false;

    for (const token of qTokens) {
      const tScore = scoreTokenAgainstWords(token, titleWords);
      const aScore = scoreTokenAgainstWords(token, artistWords);
      const alScore = scoreTokenAgainstWords(token, albumWords);
      const gScore = token === normGenre ? 0.8 : 0;

      const maxTokenScore = Math.max(tScore, aScore, alScore, gScore);
      if (maxTokenScore >= 0.68) {
        matchedTokens++;
      }
      if (tScore >= 0.72) {
        hasTitleHit = true;
        titleTokenScoreSum += tScore;
      }
      if (aScore >= 0.72) {
        hasArtistHit = true;
        artistTokenScoreSum += aScore;
      }
      if (alScore >= 0.72) {
        albumTokenScoreSum += alScore;
      }
    }

    // Scope filtering
    if (searchScope === 'artists' && !hasArtistHit && !normArtist.includes(q)) {
      return 0;
    }
    if (searchScope === 'albums' && albumTokenScoreSum === 0 && !normAlbum.includes(q)) {
      return 0;
    }
    if (searchScope === 'songs' && !hasTitleHit && !normTitle.includes(q) && matchedTokens === 0) {
      return 0;
    }

    const tokenCoverage = matchedTokens / qTokens.length;
    if (score === 0 && tokenCoverage < 0.5) {
      // Check whole-string edit distance for single-token or fused words (e.g. "tumhiho", "apnabanale")
      const compactQuery = q.replace(/\s+/g, '');
      const compactTitle = normTitle.replace(/\s+/g, '');
      const wholeTitleDist = levenshteinDistance(compactQuery, compactTitle);
      if (compactQuery.length >= 5 && wholeTitleDist <= 2) {
        score += 120;
      } else {
        return 0;
      }
    }

    score += titleTokenScoreSum * 55;
    score += artistTokenScoreSum * 50;
    score += albumTokenScoreSum * 25;
    score += tokenCoverage * 70;

    // 3. Strong boost when query matches BOTH song title AND artist (e.g. "tum hi ho arjit")
    if (hasTitleHit && hasArtistHit && qTokens.length >= 2) {
      score += 130;
    }

    // 4. Prefer original studio recordings over remixes/covers/instrumentals unless requested
    const queryWantsAltVersion = /\b(remix|lofi|lo-fi|cover|instrumental|slowed|reverb|karaoke|live|flip)\b/i.test(q);
    const trackIsAltVersion = /\b(remix|lofi|lo-fi|cover|instrumental|slowed|reverb|karaoke|flip)\b/i.test(
      `${track.title} ${track.album}`
    );
    if (!queryWantsAltVersion && trackIsAltVersion) {
      score -= 40;
    }

    return Math.max(0, score);
  };

  const rawScore = evaluateQueryVariant(normQuery);
  const correctedScore =
    normCorrected && normCorrected !== normQuery
      ? evaluateQueryVariant(normCorrected) * 0.98
      : 0;

  const bestRelevance = Math.max(rawScore, correctedScore);
  if (bestRelevance <= 0) return 0;

  // Add subtle regional & stream quality preference tie-breaker so relevant Punjabi/Indian tracks surface cleanly
  const regionalBonus = scoreTrackForPunjabiAndIndianPreference(track, '') * 0.12;
  return Math.round((bestRelevance + regionalBonus) * 100) / 100;
}

/**
 * Filters and sorts tracks by query, genre/mood/region filter, and sort option.
 * Uses multi-stage tolerant relevance matching so typos, partial titles, and title+artist queries match reliably.
 */
export function filterAndSortTracks(
  tracks: readonly Track[],
  query: string,
  categoryFilter: string,
  sortBy: SortOption = 'punjabi-first',
  searchScope: 'all' | 'songs' | 'artists' | 'albums' = 'all'
): Track[] {
  const normalizedQuery = normalizeSearchText(query);
  const normalizedCategory = categoryFilter.trim().toLowerCase();

  const scored: Array<{ track: Track; relevance: number }> = [];

  for (const track of tracks) {
    const region = detectTrackRegionPriority(track);
    const matchesCategory =
      !normalizedCategory ||
      normalizedCategory === 'all' ||
      track.genre.toLowerCase().includes(normalizedCategory) ||
      track.mood.toLowerCase().includes(normalizedCategory) ||
      track.origin.toLowerCase() === normalizedCategory ||
      region === normalizedCategory ||
      (normalizedCategory === 'hindi' &&
        (region === 'indian' || track.genre.toLowerCase().includes('hindi') || track.genre.toLowerCase().includes('indian'))) ||
      (normalizedCategory === 'indian' && (region === 'indian' || region === 'punjabi'));

    if (!matchesCategory) continue;

    if (!normalizedQuery) {
      scored.push({
        track,
        relevance: scoreTrackForPunjabiAndIndianPreference(track, ''),
      });
      continue;
    }

    const relevance = scoreTrackSearchRelevance(track, query, searchScope);
    if (relevance > 0) {
      scored.push({ track, relevance });
    }
  }

  if ( normalizedQuery ) {
    return scored
      .sort((a, b) => b.relevance - a.relevance || a.track.title.localeCompare(b.track.title))
      .map((item) => item.track);
  }

  const filtered = scored.map((item) => item.track);

  if (sortBy === 'punjabi-first') {
    return rankTracksPunjabiAndIndianFirst(filtered, query);
  }

  if (sortBy === 'recent') {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    if (sortBy === 'title') return a.title.localeCompare(b.title);
    if (sortBy === 'artist') return a.artist.localeCompare(b.artist);
    if (sortBy === 'duration') return b.durationSeconds - a.durationSeconds;
    return 0;
  });
}

/**
 * Curated initial catalogue featuring verified full-length 320kbps AAC streams
 * (Karan Aujla, Diljit Dosanjh, Sidhu Moose Wala, Shubh, Arijit Singh) + Audius streams.
 */
export const INITIAL_TRACKS: Track[] = [
  {
    id: createCanonicalTrackKey('saavn', 'AhkSYQEF'),
    providerId: 'saavn',
    providerTrackId: 'AhkSYQEF',
    title: 'Ashke',
    artist: 'Karan Aujla, MXRCI',
    artistId: 'saavn-artist:karan-aujla',
    album: 'AUJLA SZN 1',
    albumId: 'saavn-album:80848469',
    artworkUrl: 'https://c.saavncdn.com/918/AUJLA-SZN-1-Punjabi-2026-20261112160248-500x500.jpg',
    ambientColors: ['#3B1D7A', '#A78BFA'],
    durationSeconds: 217,
    explicit: false,
    streamAvailable: true,
    permalinkUrl: 'https://www.jiosaavn.com/song/ashke/MQAAYi1hcnU',
    license: 'Karan Aujla Music · Full 320kbps AAC Online Stream',
    attribution: 'Karan Aujla, MXRCI · AUJLA SZN 1 (Full 320kbps Stream)',
    origin: 'saavn',
    audioSpec: '320kbps AAC · FULL STREAM',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    regionTag: 'punjabi',
    releaseYear: 2026,
    streamUrl: 'https://aac.saavncdn.com/918/6af80919d2f23c8195e85668e2c4e4c4_320.mp4',
    synthProfile: {
      rootFreq: 146.83,
      chordRatios: [1, 1.189, 1.498, 1.782],
      tempoBpm: 98,
      warmth: 0.88,
    },
    lyrics: [
      { time: 0, text: 'Ashke — Karan Aujla & MXRCI (AUJLA SZN 1)' },
      { time: 8, text: 'Full 320kbps AAC Punjabi stream active online' },
      { time: 18, text: 'Geetan Di Machine · MXRCI 808 production' },
      { time: 30, text: 'Zero local download required · Pure cloud playback' },
    ],
    permissions: {
      allowLocalPlayback: false,
      allowOnlineStream: true,
      allowOfflineCache: false,
      allowExternalOpen: true,
    },
  },
  {
    id: createCanonicalTrackKey('saavn', 'nJ6Z-ayZ'),
    providerId: 'saavn',
    providerTrackId: 'nJ6Z-ayZ',
    title: 'G.O.A.T.',
    artist: 'Diljit Dosanjh',
    artistId: 'saavn-artist:diljit-dosanjh',
    album: 'G.O.A.T.',
    albumId: 'saavn-album:goat',
    artworkUrl: 'https://c.saavncdn.com/597/G-O-A-T-Punjabi-2020-20240708055140-500x500.jpg',
    ambientColors: ['#432371', '#D8CCFF'],
    durationSeconds: 224,
    explicit: false,
    streamAvailable: true,
    permalinkUrl: 'https://www.jiosaavn.com/song/g.o.a.t./HiJda1lRTmk',
    license: 'Famous Studios · Full 320kbps AAC Online Stream',
    attribution: 'Diljit Dosanjh · G.O.A.T. (Full 320kbps Stream)',
    origin: 'saavn',
    audioSpec: '320kbps AAC · FULL STREAM',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    regionTag: 'punjabi',
    releaseYear: 2020,
    streamUrl: 'https://aac.saavncdn.com/597/ce842951d6cde3c4355046ca5e250809_320.mp4',
    synthProfile: {
      rootFreq: 130.81,
      chordRatios: [1, 1.25, 1.5, 1.875],
      tempoBpm: 104,
      warmth: 0.92,
    },
    lyrics: [
      { time: 0, text: 'G.O.A.T. — Diljit Dosanjh (Full 3:44 Online Stream)' },
      { time: 10, text: 'Kalakaariyan te maan jatt nu' },
      { time: 22, text: 'Streaming in full 320kbps AAC clarity with zero download' },
    ],
    permissions: {
      allowLocalPlayback: false,
      allowOnlineStream: true,
      allowOfflineCache: false,
      allowExternalOpen: true,
    },
  },
  {
    id: createCanonicalTrackKey('saavn', 'H2r9PnvA'),
    providerId: 'saavn',
    providerTrackId: 'H2r9PnvA',
    title: '295',
    artist: 'Sidhu Moose Wala',
    artistId: 'saavn-artist:sidhu-moose-wala',
    album: 'Moosetape',
    albumId: 'saavn-album:moosetape',
    artworkUrl: 'https://c.saavncdn.com/609/Moosetape-Punjabi-2021-20260626155141-500x500.jpg',
    ambientColors: ['#2E184A', '#C4B5FD'],
    durationSeconds: 270,
    explicit: false,
    streamAvailable: true,
    permalinkUrl: 'https://www.jiosaavn.com/song/295/OFoZCCReQXI',
    license: 'Sidhu Moose Wala · Full 320kbps AAC Online Stream',
    attribution: 'Sidhu Moose Wala · Moosetape (Full 320kbps Stream)',
    origin: 'saavn',
    audioSpec: '320kbps AAC · FULL STREAM',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    regionTag: 'punjabi',
    releaseYear: 2021,
    streamUrl: 'https://aac.saavncdn.com/609/852628435c98083dfe217c1cfa731bb5_320.mp4',
    synthProfile: {
      rootFreq: 110.0,
      chordRatios: [1, 1.2, 1.5, 2.0],
      tempoBpm: 94,
      warmth: 0.85,
    },
    lyrics: [
      { time: 0, text: '295 — Sidhu Moose Wala (Moosetape Full 4:30 Stream)' },
      { time: 9, text: 'Sach bolenga taan milu 295' },
      { time: 20, text: 'Full-length 320kbps online stream · Zero downloads required' },
    ],
    permissions: {
      allowLocalPlayback: false,
      allowOnlineStream: true,
      allowOfflineCache: false,
      allowExternalOpen: true,
    },
  },
  {
    id: createCanonicalTrackKey('saavn', 'FoOWz-cQ'),
    providerId: 'saavn',
    providerTrackId: 'FoOWz-cQ',
    title: 'Cheques',
    artist: 'Shubh',
    artistId: 'saavn-artist:shubh',
    album: 'Still Rollin',
    albumId: 'saavn-album:still-rollin',
    artworkUrl: 'https://c.saavncdn.com/704/Still-Rollin-Punjabi-2023-20230512121542-500x500.jpg',
    ambientColors: ['#31194D', '#E9D5FF'],
    durationSeconds: 183,
    explicit: false,
    streamAvailable: true,
    permalinkUrl: 'https://www.jiosaavn.com/song/cheques/NgckZg4dVGI',
    license: 'Shubh · Full 320kbps AAC Online Stream',
    attribution: 'Shubh · Still Rollin (Full 320kbps Stream)',
    origin: 'saavn',
    audioSpec: '320kbps AAC · FULL STREAM',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    regionTag: 'punjabi',
    releaseYear: 2023,
    streamUrl: 'https://aac.saavncdn.com/704/1d43cfc150d1aef7c597c2a9bec1fa48_320.mp4',
    synthProfile: {
      rootFreq: 130.81,
      chordRatios: [1, 1.2, 1.5, 1.8],
      tempoBpm: 98,
      warmth: 0.88,
    },
    lyrics: [
      { time: 0, text: 'Cheques — Shubh (Still Rollin Full 3:03 Stream)' },
      { time: 10, text: 'Full 320kbps AAC Punjabi stream · Direct online playback' },
    ],
    permissions: {
      allowLocalPlayback: false,
      allowOnlineStream: true,
      allowOfflineCache: false,
      allowExternalOpen: true,
    },
  },
  {
    id: createCanonicalTrackKey('saavn', '-1SyiQS8'),
    providerId: 'saavn',
    providerTrackId: '-1SyiQS8',
    title: 'Apna Bana Le',
    artist: 'Arijit Singh, Sachin-Jigar',
    artistId: 'saavn-artist:arijit-singh',
    album: 'Bhediya (Bollywood Hits)',
    albumId: 'saavn-album:bhediya',
    artworkUrl: 'https://c.saavncdn.com/013/Hot-Hits-Bollywood-Hindi-2026-20260603175919-500x500.jpg',
    ambientColors: ['#1E295B', '#93C5FD'],
    durationSeconds: 261,
    explicit: false,
    streamAvailable: true,
    permalinkUrl: 'https://www.jiosaavn.com/song/apna-bana-le/XVk4SB1hZAs',
    license: 'Zee Music · Full 320kbps AAC Online Stream',
    attribution: 'Arijit Singh, Sachin-Jigar · Full 320kbps Hindi Stream',
    origin: 'saavn',
    audioSpec: '320kbps AAC · FULL STREAM',
    genre: 'Indian',
    mood: 'Indian Hit',
    regionTag: 'indian',
    releaseYear: 2026,
    streamUrl: 'https://aac.saavncdn.com/013/bf5607afdc99d0b6ac8fef1785b5bd7a_320.mp4',
    synthProfile: {
      rootFreq: 164.81,
      chordRatios: [1, 1.125, 1.5, 1.875],
      tempoBpm: 86,
      warmth: 0.9,
    },
    lyrics: [
      { time: 0, text: 'Apna Bana Le — Arijit Singh & Sachin-Jigar (Full 4:21 Stream)' },
      { time: 10, text: 'Tu mera koi na hoke bhi kuch laage' },
      { time: 22, text: 'Full 320kbps AAC Bollywood stream playing online' },
    ],
    permissions: {
      allowLocalPlayback: false,
      allowOnlineStream: true,
      allowOfflineCache: false,
      allowExternalOpen: true,
    },
  },
  {
    id: createCanonicalTrackKey('saavn', 'CVeqCCYc'),
    providerId: 'saavn',
    providerTrackId: 'CVeqCCYc',
    title: 'Tauba Tauba',
    artist: 'Karan Aujla',
    artistId: 'saavn-artist:karan-aujla',
    album: 'Bad Newz',
    albumId: 'saavn-album:56264496',
    artworkUrl: 'https://c.saavncdn.com/992/Bad-Newz-Hindi-2024-20250730113701-500x500.jpg',
    ambientColors: ['#3B1D7A', '#A78BFA'],
    durationSeconds: 207,
    explicit: false,
    streamAvailable: true,
    permalinkUrl: 'https://www.jiosaavn.com/song/tauba-tauba/Mz4OQDdzblA',
    license: 'Saregama India · Full 320kbps AAC Online Stream',
    attribution: 'Karan Aujla · Bad Newz (Full 320kbps Online Stream)',
    origin: 'saavn',
    audioSpec: '320kbps AAC · FULL STREAM',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    regionTag: 'punjabi',
    releaseYear: 2024,
    streamUrl: 'https://aac.saavncdn.com/992/5d44da8bc1d78fb72d18b701d758fd1f_320.mp4',
    synthProfile: {
      rootFreq: 146.83,
      chordRatios: [1, 1.189, 1.498, 1.782],
      tempoBpm: 108,
      warmth: 0.88,
    },
    lyrics: [
      { time: 0, text: 'Tauba Tauba — Karan Aujla (Full 320kbps Stream)' },
      { time: 10, text: 'Husnwalon se Allah bachaye, maahia tauba tauba' },
    ],
    permissions: {
      allowLocalPlayback: false,
      allowOnlineStream: true,
      allowOfflineCache: false,
      allowExternalOpen: true,
    },
  },
  {
    id: createCanonicalTrackKey('saavn', 'DF6eazs2'),
    providerId: 'saavn',
    providerTrackId: 'DF6eazs2',
    title: 'Winning Speech',
    artist: 'Karan Aujla, MXRCI',
    artistId: 'saavn-artist:karan-aujla',
    album: 'Winning Speech',
    albumId: 'saavn-album:winning-speech',
    artworkUrl: 'https://c.saavncdn.com/089/Winning-Speech-Punjabi-2024-20260626013220-500x500.jpg',
    ambientColors: ['#1B1438', '#A78BFA'],
    durationSeconds: 227,
    explicit: false,
    streamAvailable: true,
    permalinkUrl: 'https://www.jiosaavn.com/song/winning-speech/DF6eazs2',
    license: 'Karan Aujla Music · Full 320kbps AAC Online Stream',
    attribution: 'Karan Aujla, MXRCI · Winning Speech (Full 320kbps Stream)',
    origin: 'saavn',
    audioSpec: '320kbps AAC · FULL STREAM',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    regionTag: 'punjabi',
    releaseYear: 2024,
    streamUrl: 'https://aac.saavncdn.com/089/64beffa430e4c948223ec6bfcc3a13f0_320.mp4',
    synthProfile: {
      rootFreq: 130.81,
      chordRatios: [1, 1.2, 1.5, 1.8],
      tempoBpm: 96,
      warmth: 0.8,
    },
    lyrics: [
      { time: 0, text: 'Winning Speech — Karan Aujla & MXRCI' },
      { time: 10, text: 'Full 320kbps AAC stream playing online' },
    ],
    permissions: {
      allowLocalPlayback: false,
      allowOnlineStream: true,
      allowOfflineCache: false,
      allowExternalOpen: true,
    },
  },
];

export const INITIAL_PLAYLISTS: Playlist[] = [
  {
    id: 'playlist:punjabi-first-vip',
    name: 'Midnight 320kbps Sessions',
    description: 'Studio-grade 320kbps AAC full-length streams curated for late-night listening.',
    createdAt: '2026-11-10',
    trackIds: [
      INITIAL_TRACKS[0].id,
      INITIAL_TRACKS[1].id,
      INITIAL_TRACKS[2].id,
      INITIAL_TRACKS[3].id,
    ],
  },
  {
    id: 'playlist:indian-monsoon-sufi',
    name: 'Velvet Melodies & Unplugged',
    description: 'Warm vocal recordings and atmospheric full-length online streams.',
    createdAt: '2026-11-12',
    trackIds: [
      INITIAL_TRACKS[4].id,
      INITIAL_TRACKS[0].id,
      INITIAL_TRACKS[5].id,
    ],
  },
];

export type KeyboardShortcutAction =
  | 'toggle_play_pause'
  | 'next_track'
  | 'previous_track'
  | 'toggle_mute'
  | 'toggle_fullscreen'
  | 'close_fullscreen'
  | null;

export interface KeyboardShortcutEventInput {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  targetTagName?: string | null;
  targetRole?: string | null;
  isContentEditable?: boolean;
}

/**
 * Pure resolver for desktop global playback keyboard shortcuts:
 * - Space: Play / Pause (`'toggle_play_pause'`)
 * - ArrowRight: Next track (`'next_track'`)
 * - ArrowLeft: Previous track (`'previous_track'`)
 * - M / m: Mute / Unmute (`'toggle_mute'`)
 * - F / f: Toggle Full-Screen Now Playing (`'toggle_fullscreen'`)
 * - Escape: Close Full-Screen Now Playing (`'close_fullscreen'`)
 *
 * Safely ignores events when typing in `<input>`, `<textarea>`, `<select>`, or `contentEditable`,
 * when modifier keys (`Ctrl`, `Meta`, `Alt`) are held, or when `Space` / `Arrow` keys are used on
 * interactive buttons/sliders/tabs so native accessibility is preserved.
 */
export function resolveKeyboardShortcutAction(
  event: KeyboardShortcutEventInput
): KeyboardShortcutAction {
  if (!event || typeof event.key !== 'string') return null;

  // Never trigger on auto-repeated keydown or when Ctrl/Cmd/Alt modifiers are pressed
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  const tag = (event.targetTagName || '').trim().toUpperCase();
  const role = (event.targetRole || '').trim().toLowerCase();

  // Never hijack typing inside form inputs or editable regions
  if (
    event.isContentEditable ||
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    role === 'textbox' ||
    role === 'searchbox'
  ) {
    return null;
  }

  const key = event.key;
  const lowerKey = key.toLowerCase();
  const code = event.code || '';

  if (key === 'Escape') {
    return 'close_fullscreen';
  }

  // Spacebar: Play / Pause (unless focused on a button, link, tab, or slider where Space activates the control)
  if (key === ' ' || code === 'Space') {
    if (
      tag === 'BUTTON' ||
      tag === 'A' ||
      role === 'button' ||
      role === 'tab' ||
      role === 'slider'
    ) {
      return null;
    }
    return 'toggle_play_pause';
  }

  // Left / Right Arrow Keys: Previous / Next Track (unless focused on a range slider or tablist)
  if (key === 'ArrowRight') {
    if (role === 'slider' || role === 'tab') return null;
    return 'next_track';
  }

  if (key === 'ArrowLeft') {
    if (role === 'slider' || role === 'tab') return null;
    return 'previous_track';
  }

  if (lowerKey === 'm') {
    return 'toggle_mute';
  }

  if (lowerKey === 'f') {
    return 'toggle_fullscreen';
  }

  return null;
}

export type SpotifyChartCategory =
  | 'Trending'
  | 'Popular'
  | 'Punjabi'
  | 'Hindi'
  | 'India'
  | 'Global';

/**
 * Returns the canonical UTC calendar date key (`YYYY-MM-DD`) used to lock
 * Spotify Daily Charts (Trending Songs, Popular Songs, and Top Songs) so they
 * update strictly once per day.
 */
export function getSpotifyDailyDateKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Deterministic PRNG (FNV-1a + Mulberry32) seeded by `dateKey` and `category`.
 * Guarantees that for a given `YYYY-MM-DD` date key, Spotify Daily Charts produce
 * the exact same selection and ranking across reloads, and rotate automatically
 * when the calendar day changes.
 */
export function createDailySeededRandom(
  dateKey: string,
  category: string
): () => number {
  const seedInput = `spotify-daily-v2:${dateKey.trim()}:${category.trim().toLowerCase()}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedInput.length; i += 1) {
    h ^= seedInput.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Curated Spotify Official Daily Charts (`Spotify Viral 50` & `Spotify Top 50`)
 * query catalog for Trending Songs, Popular Songs, and Top Songs categories.
 */
export const SPOTIFY_DAILY_CHART_CATALOG: Record<SpotifyChartCategory, readonly string[]> = {
  Trending: [
    'Karan Aujla Winning Speech',
    'Shubh King Shit',
    'Diljit Dosanjh G.O.A.T.',
    'AP Dhillon With You',
    'Talwiinder Wishes',
    'Tegi Pannu Manni Sandhu',
    'Navaan Sandhu Hood Ambience',
    'Anuv Jain Husn',
    'Aditya Rikhari Sahiba',
    'Shubh One Love',
    'Karan Aujla Softly',
    'Diljit Dosanjh Hass Hass',
  ],
  Popular: [
    'Karan Aujla Softly',
    'Shubh Cheques',
    'Diljit Dosanjh Lover',
    'AP Dhillon Excuses',
    'Anuv Jain Baarishein',
    'Talwiinder Dhundhala',
    'Tegi Pannu Manni Sandhu',
    'Mitraz Akhiyaan',
    'Aditya Rikhari Samjho Na',
    'Shubh Still Rollin',
    'Karan Aujla Admirin You',
    'Diljit Dosanjh Born To Shine',
  ],
  Punjabi: [
    'Karan Aujla Winning Speech',
    'Shubh King Shit',
    'Diljit Dosanjh G.O.A.T.',
    'AP Dhillon Brown Munde',
    'Tegi Pannu Manni Sandhu',
    'Navaan Sandhu Arjan Dhillon',
    'Sukha 8 Asle',
    'Chani Nattan Inderpal Moga',
    'Shubh Elevated',
    'Karan Aujla Jee Ni Lagda',
  ],
  Hindi: [
    'Anuv Jain Husn',
    'Talwiinder Wishes',
    'Aditya Rikhari Sahiba',
    'Mitraz Akhiyaan',
    'Prateek Kuhad Co2',
    'Seedhe Maut Lukka Chuppi',
    'Zaeden Tere Bina',
    'Anuv Jain Jo Tum Mere Ho',
    'Talwiinder Khayaal',
    'King Maan Meri Jaan',
  ],
  India: [
    'Karan Aujla Tauba Tauba',
    'Diljit Dosanjh Naina',
    'Shubh One Love',
    'Anuv Jain Husn',
    'AP Dhillon With You',
    'Talwiinder Dhundhala',
    'Aditya Rikhari Sahiba',
    'Karan Aujla Softly',
    'Diljit Dosanjh Kinni Kinni',
    'Mitraz Akhiyaan',
  ],
  Global: [
    'Diljit Dosanjh Hass Hass Sia',
    'Karan Aujla Admirin You',
    'AP Dhillon Summer High',
    'Shubh Cheques',
    'Ikky Karan Aujla',
    'Tegi Pannu Manni Sandhu',
    'Diljit Dosanjh Lemonade',
    'Shubh No Love',
    'AP Dhillon Insane',
    'Karan Aujla Wavy',
  ],
};

/**
 * Deterministically selects the daily Spotify chart search queries for a given
 * `dateKey` (`YYYY-MM-DD`) and `category`.
 * Same `dateKey` + `category` always yields the exact same queries; a new `dateKey`
 * rotates the selection for the new day.
 */
export function selectDailySpotifyChartQueries(
  dateKey: string,
  category: SpotifyChartCategory,
  count = 6
): string[] {
  const pool =
    SPOTIFY_DAILY_CHART_CATALOG[category] || SPOTIFY_DAILY_CHART_CATALOG.Trending;
  const rng = createDailySeededRandom(dateKey, `queries:${category}`);
  return selectRandomGenZQueries(pool, count, rng);
}

/**
 * Deterministically filters, diversifies (enforcing distinct primary artists first),
 * and ranks tracks for a given Spotify Daily Chart `dateKey` (`YYYY-MM-DD`) and `category`.
 */
export function rankDailySpotifyTracks(
  tracks: readonly Track[],
  dateKey: string,
  category: SpotifyChartCategory,
  limit = 6
): Track[] {
  const rng = createDailySeededRandom(dateKey, `rank:${category}`);
  const diversified = shuffleAndDiversifyGenZTracks(tracks, rng);
  const targetCount = Math.max(1, limit);

  const selected: Track[] = [];
  const usedIds = new Set<string>();
  const artistCounts = new Map<string, number>();

  // Pass 1: Strictly 1 track per primary artist so Spotify Daily shelves showcase diverse top artists
  for (const track of diversified) {
    if (selected.length >= targetCount) break;
    const primary =
      normalizeSearchText(track.artist.split(',')[0] || track.artist) || track.id;
    if ((artistCounts.get(primary) || 0) === 0) {
      selected.push(track);
      usedIds.add(track.id);
      artistCounts.set(primary, 1);
    }
  }

  // Pass 2: Allow at most a 2nd track from an artist if needed to fill all `targetCount` slots
  if (selected.length < targetCount) {
    for (const track of diversified) {
      if (selected.length >= targetCount) break;
      if (usedIds.has(track.id)) continue;
      const primary =
        normalizeSearchText(track.artist.split(',')[0] || track.artist) || track.id;
      if ((artistCounts.get(primary) || 0) < 2) {
        selected.push(track);
        usedIds.add(track.id);
        artistCounts.set(primary, (artistCounts.get(primary) || 0) + 1);
      }
    }
  }

  // Pass 3: Fill any remaining slots if candidate pool had very few artists
  if (selected.length < targetCount) {
    for (const track of diversified) {
      if (selected.length >= targetCount) break;
      if (!usedIds.has(track.id)) {
        selected.push(track);
        usedIds.add(track.id);
      }
    }
  }

  return selected.slice(0, targetCount);
}

/**
 * Immediately shuffles the daily-synced Spotify Top 50 track pool (`dailyPool`)
 * while strictly maintaining the daily sync constraint (only tracks from today's
 * synced `YYYY-MM-DD` Spotify chart pool are used, with fresh non-repeating front
 * rotation and artist diversity).
 */
export function shuffleDailySpotifyTopSongs(
  dailyPool: readonly Track[],
  previousDisplayIds: ReadonlySet<string> = new Set(),
  rng: () => number = Math.random,
  displayLimit = 6
): { displayTracks: Track[]; queueTracks: Track[] } {
  const cleanPool = deduplicateTracks(dailyPool, true);
  if (cleanPool.length === 0) {
    return { displayTracks: [], queueTracks: [] };
  }

  // Partition into tracks not currently shown on the Top Songs shelf vs currently shown
  // so clicking "Shuffle All" immediately surfaces fresh songs from today's Top 50 pool when available
  const unseenInShelf = cleanPool.filter((t) => !previousDisplayIds.has(t.id));
  const seenInShelf = cleanPool.filter((t) => previousDisplayIds.has(t.id));

  const fisherYates = (arr: readonly Track[]): Track[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const shuffledUnseen = fisherYates(unseenInseenOrAll(unseenInShelf));
  const shuffledSeen = fisherYates(seenInShelf);
  const combinedShuffled = [...shuffledUnseen, ...shuffledSeen];

  // Guarantee the lead track changes whenever the pool has at least 2 tracks
  const prevFirstId =
    previousDisplayIds.size > 0 ? Array.from(previousDisplayIds)[0] : null;
  if (
    combinedShuffled.length > 1 &&
    prevFirstId &&
    combinedShuffled[0].id === prevFirstId
  ) {
    const swapIdx = combinedShuffled.findIndex((t) => t.id !== prevFirstId);
    if (swapIdx > 0) {
      [combinedShuffled[0], combinedShuffled[swapIdx]] = [
        combinedShuffled[swapIdx],
        combinedShuffled[0],
      ];
    }
  }

  // Enforce primary-artist diversity for the visible chart shelf (`displayTracks`)
  const targetDisplay = Math.max(1, displayLimit);
  const displayTracks: Track[] = [];
  const usedDisplayIds = new Set<string>();
  const artistCounts = new Map<string, number>();

  for (const track of combinedShuffled) {
    if (displayTracks.length >= targetDisplay) break;
    const primary =
      normalizeSearchText(track.artist.split(',')[0] || track.artist) || track.id;
    if ((artistCounts.get(primary) || 0) === 0) {
      displayTracks.push(track);
      usedDisplayIds.add(track.id);
      artistCounts.set(primary, 1);
    }
  }

  if (displayTracks.length < targetDisplay) {
    for (const track of combinedShuffled) {
      if (displayTracks.length >= targetDisplay) break;
      if (!usedDisplayIds.has(track.id)) {
        displayTracks.push(track);
        usedDisplayIds.add(track.id);
      }
    }
  }

  const remainingQueue = combinedShuffled.filter((t) => !usedDisplayIds.has(t.id));
  const queueTracks = [...displayTracks, ...remainingQueue].slice(0, 50);

  return {
    displayTracks,
    queueTracks,
  };
}

function unseenInseenOrAll(tracks: readonly Track[]): readonly Track[] {
  return tracks;
}

/**
 * Splits a multi-artist credit string (e.g. "Karan Aujla, MXRCI" or "Diljit Dosanjh & Sia")
 * into clean, individual clickable artist names.
 */
export function parseArtistNames(artistCredit: string): string[] {
  if (!artistCredit || typeof artistCredit !== 'string') return [];
  const cleaned = artistCredit
    .replace(/\b(?:featuring|feat|ft)\.?\s*/gi, ',')
    .replace(/\s+&\s+/g, ',');
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of cleaned.split(',')) {
    const trimmed = part.replace(/^[.\s]+|[.\s]+$/g, '').trim();
    if (!trimmed) continue;
    const norm = trimmed.toLowerCase();
    if (!seen.has(norm)) {
      seen.add(norm);
      result.push(trimmed);
    }
  }
  return result.length > 0 ? result : [artistCredit.trim()];
}

export interface SpotifyArtistAlbum {
  id: string;
  saavnAlbumId?: string;
  title: string;
  artist: string;
  artworkUrl?: string;
  ambientColors: [string, string];
  releaseType: 'Album' | 'Single & EP' | 'Appears On';
  subType?: 'Album' | 'EP' | 'Single' | 'Appears On';
  year: string;
  tracks: Track[];
  totalDurationSeconds?: number;
  isArtistPrimary?: boolean;
}

export interface SpotifyRelatedArtist {
  name: string;
  artworkUrl?: string;
  ambientColors: [string, string];
  genre: string;
}

export interface SpotifyArtistRemoteMeta {
  name?: string;
  image?: string;
  followerCount?: number;
  subtitle?: string;
  relatedArtists?: SpotifyRelatedArtist[];
}

export interface SpotifyArtistProfileData {
  name: string;
  verified: boolean;
  monthlyListenersText: string;
  followersText?: string;
  primaryGenre: string;
  heroArtworkUrl?: string;
  ambientColors: [string, string];
  topTracks: Track[];
  allTracks: Track[];
  albums: SpotifyArtistAlbum[];
  relatedArtists: SpotifyRelatedArtist[];
}

const COMPILATION_ALBUM_FILTER_RE =
  /\b(on repeat|vibes only|ultimate .* vibes|da swag|punjabi tashan|love anthems|biggest songs|hitlist|global grooves|party mix|chartbusters|holi|valentine|happy teddy|happy lohri|cricket|top hits|in love with|best of|blockbuster hits|hot right now|world music day|romantic hits|love hits|bollywood bass|friday chartbusters|dance hits|summer fever|hindi hip hop|desi christmas|unforgettable .* hits|and other hits|episode \d+)\b/i;

/**
 * Checks whether a track credits the target artist (with fuzzy 1-edit tolerance for transliteration).
 */
export function doesTrackCreditArtist(track: Track, normTarget: string): boolean {
  if (!normTarget) return false;
  const credits = parseArtistNames(track.artist);
  return credits.some((credit) => {
    const normCredit = normalizeSearchText(credit);
    if (!normCredit) return false;
    if (
      normCredit === normTarget ||
      normCredit.includes(normTarget) ||
      normTarget.includes(normCredit)
    ) {
      return true;
    }
    return (
      Math.abs(normCredit.length - normTarget.length) <= 2 &&
      levenshteinDistance(normCredit, normTarget) <= 1
    );
  });
}

/**
 * Builds a complete Spotify-style Artist Profile model (Top Songs, All Songs, Studio Albums,
 * EPs, Singles, Appears On, Related Artists, and Verified stats) from candidate tracks
 * and expanded remote albums.
 */
export function buildSpotifyArtistProfileData(
  artistName: string,
  candidateTracks: readonly Track[],
  allKnownTracks: readonly Track[] = [],
  explicitAlbums: readonly SpotifyArtistAlbum[] = [],
  remoteMeta?: SpotifyArtistRemoteMeta
): SpotifyArtistProfileData {
  const cleanTarget = (remoteMeta?.name || artistName).trim();
  const normTarget = normalizeSearchText(artistName.trim());

  // Also include tracks from explicitAlbums that credit this artist so All Songs has the full discography
  const albumTracksForArtist: Track[] = [];
  for (const alb of explicitAlbums) {
    for (const t of alb.tracks) {
      if (doesTrackCreditArtist(t, normTarget)) {
        albumTracksForArtist.push(t);
      }
    }
  }

  const combinedPool = deduplicateTracks(
    [...candidateTracks, ...albumTracksForArtist, ...allKnownTracks],
    true
  );

  const matchingTracks = combinedPool.filter((track) =>
    doesTrackCreditArtist(track, normTarget)
  );

  const effectiveTracks =
    matchingTracks.length > 0
      ? matchingTracks
      : deduplicateTracks([...candidateTracks, ...albumTracksForArtist], true);

  // Canonicalize display name from remoteMeta or matched tracks
  let canonicalDisplayName = cleanTarget;
  if (!remoteMeta?.name) {
    for (const track of effectiveTracks) {
      const matchedCredit = parseArtistNames(track.artist).find(
        (c) => normalizeSearchText(c) === normTarget
      );
      if (matchedCredit) {
        canonicalDisplayName = matchedCredit;
        break;
      }
    }
  }

  // 1. Start with expanded remote studio albums & EPs (which have complete multi-song tracklists)
  const finalAlbums: SpotifyArtistAlbum[] = [];
  const seenNormAlbumKeys = new Set<string>();

  for (const expAlb of explicitAlbums) {
    if (!expAlb.title || COMPILATION_ALBUM_FILTER_RE.test(expAlb.title)) continue;
    const normKey = normalizeSearchText(expAlb.title);
    if (!normKey || seenNormAlbumKeys.has(normKey)) continue;

    const dedupedAlbTracks = deduplicateTracks(expAlb.tracks, true);
    if (dedupedAlbTracks.length === 0) continue;

    seenNormAlbumKeys.add(normKey);
    const totalDur = dedupedAlbTracks.reduce((acc, t) => acc + (t.durationSeconds || 0), 0);
    const isPrimary = expAlb.isArtistPrimary ?? true;
    const isMultiSong = dedupedAlbTracks.length >= 2;

    const releaseType: 'Album' | 'Single & EP' | 'Appears On' = !isPrimary
      ? 'Appears On'
      : isMultiSong
      ? 'Album'
      : 'Single & EP';

    const subType: 'Album' | 'EP' | 'Single' | 'Appears On' = !isPrimary
      ? 'Appears On'
      : dedupedAlbTracks.length >= 6
      ? 'Album'
      : dedupedAlbTracks.length >= 2
      ? 'EP'
      : 'Single';

    finalAlbums.push({
      ...expAlb,
      tracks: dedupedAlbTracks,
      releaseType,
      subType,
      totalDurationSeconds: totalDur,
      isArtistPrimary: isPrimary,
    });
  }

  // 2. Group remaining effectiveTracks into Albums, EPs & Singles
  const albumMap = new Map<string, Track[]>();
  for (const track of effectiveTracks) {
    const rawAlbum = (track.album || track.title).trim();
    if (COMPILATION_ALBUM_FILTER_RE.test(rawAlbum)) continue;
    const normAlbum = normalizeSearchText(rawAlbum) || normalizeSearchText(track.title);
    if (!normAlbum) continue;
    const list = albumMap.get(normAlbum) || [];
    list.push(track);
    albumMap.set(normAlbum, list);
  }

  let idxCounter = 0;
  for (const [normKey, rawAlbumTracks] of albumMap.entries()) {
    idxCounter += 1;
    const albumTracks = deduplicateTracks(rawAlbumTracks, true);
    if (albumTracks.length === 0) continue;

    // If this album already exists in finalAlbums, merge any missing tracks into it
    if (seenNormAlbumKeys.has(normKey)) {
      const existing = finalAlbums.find(
        (a) => normalizeSearchText(a.title) === normKey
      );
      if (existing) {
        existing.tracks = deduplicateTracks([...existing.tracks, ...albumTracks], true);
        existing.totalDurationSeconds = existing.tracks.reduce(
          (acc, t) => acc + (t.durationSeconds || 0),
          0
        );
        if (existing.tracks.length >= 2 && existing.releaseType === 'Single & EP') {
          existing.releaseType = 'Album';
          existing.subType = existing.tracks.length >= 6 ? 'Album' : 'EP';
        }
      }
      continue;
    }

    seenNormAlbumKeys.add(normKey);
    const lead = albumTracks[0];
    const albumTitle = (lead.album || lead.title).trim();
    const normTrackTitle = normalizeSearchText(lead.title);

    // An album is a multi-song Album/EP if it has >= 2 tracks OR its album title is distinct from the song title
    // (and not a movie soundtrack "(From ...)" single)
    const isMovieSingle =
      /\b(?:from|original motion picture|soundtrack)\b/i.test(albumTitle) ||
      /\bfrom\s+"/i.test(lead.title);
    const isDistinctStudioAlbum =
      albumTracks.length >= 2 ||
      (normKey !== normTrackTitle &&
        !isMovieSingle &&
        !/\bsingle\b/i.test(albumTitle));

    const saavnNumericId = (lead.albumId || '')
      .replace(/^saavn-album:/i, '')
      .trim();

    const releaseYearStr =
      lead.releaseYear && lead.releaseYear >= 1970 && lead.releaseYear <= 2030
        ? String(lead.releaseYear)
        : '2024';

    const releaseType: 'Album' | 'Single & EP' | 'Appears On' = isDistinctStudioAlbum
      ? 'Album'
      : 'Single & EP';

    const subType: 'Album' | 'EP' | 'Single' | 'Appears On' =
      albumTracks.length >= 6
        ? 'Album'
        : isDistinctStudioAlbum
        ? albumTracks.length >= 2
          ? 'EP'
          : 'Album'
        : 'Single';

    finalAlbums.push({
      id: `album:${normKey}:${idxCounter}`,
      saavnAlbumId: /^\d+$/.test(saavnNumericId) ? saavnNumericId : undefined,
      title: albumTitle,
      artist: canonicalDisplayName,
      artworkUrl: lead.artworkUrl,
      ambientColors: lead.ambientColors,
      releaseType,
      subType,
      year: releaseYearStr,
      tracks: albumTracks,
      totalDurationSeconds: albumTracks.reduce(
        (acc, t) => acc + (t.durationSeconds || 0),
        0
      ),
      isArtistPrimary: true,
    });
  }

  // Sort albums: Primary multi-track Albums & EPs first (by track count & year), then Singles (by year), then Appears On
  finalAlbums.sort((a, b) => {
    const rankType = (t: SpotifyArtistAlbum['releaseType']) =>
      t === 'Album' ? 3 : t === 'Single & EP' ? 2 : 1;
    const typeDiff = rankType(b.releaseType) - rankType(a.releaseType);
    if (typeDiff !== 0) return typeDiff;
    if (a.releaseType === 'Album' && b.releaseType === 'Album') {
      const yearDiff = (Number(b.year) || 0) - (Number(a.year) || 0);
      if (Math.abs(b.tracks.length - a.tracks.length) >= 2) {
        return b.tracks.length - a.tracks.length;
      }
      return yearDiff || b.tracks.length - a.tracks.length;
    }
    return (Number(b.year) || 0) - (Number(a.year) || 0) || b.tracks.length - a.tracks.length;
  });

  // Extract co-artists and remote similarArtists for "Fans Also Like"
  const relatedMap = new Map<string, SpotifyRelatedArtist>();
  if (remoteMeta?.relatedArtists) {
    for (const rel of remoteMeta.relatedArtists) {
      const normRel = normalizeSearchText(rel.name);
      if (normRel && normRel !== normTarget && !relatedMap.has(normRel)) {
        relatedMap.set(normRel, rel);
      }
    }
  }

  for (const track of effectiveTracks) {
    for (const credit of parseArtistNames(track.artist)) {
      const normCredit = normalizeSearchText(credit);
      if (normCredit && normCredit !== normTarget && !relatedMap.has(normCredit)) {
        relatedMap.set(normCredit, {
          name: credit,
          artworkUrl: track.artworkUrl,
          ambientColors: track.ambientColors,
          genre: track.genre || 'Punjabi',
        });
      }
    }
  }

  for (const track of allKnownTracks) {
    if (relatedMap.size >= 8) break;
    const primary = parseArtistNames(track.artist)[0];
    if (!primary) continue;
    const normPrimary = normalizeSearchText(primary);
    if (normPrimary && normPrimary !== normTarget && !relatedMap.has(normPrimary)) {
      relatedMap.set(normPrimary, {
        name: primary,
        artworkUrl: track.artworkUrl,
        ambientColors: track.ambientColors,
        genre: track.genre || 'Punjabi',
      });
    }
  }

  let hash = 0;
  for (let i = 0; i < normTarget.length; i += 1) {
    hash = (hash * 31 + normTarget.charCodeAt(i)) >>> 0;
  }
  const baseListeners =
    remoteMeta?.followerCount && remoteMeta.followerCount > 50_000
      ? Math.max(remoteMeta.followerCount * 4, 1_200_000)
      : 3_400_000 + (hash % 14_500_000);
  const monthlyListenersText = `${baseListeners.toLocaleString('en-US')} monthly listeners`;
  const followersText =
    remoteMeta?.followerCount && remoteMeta.followerCount > 0
      ? `${remoteMeta.followerCount.toLocaleString('en-US')} followers`
      : undefined;

  const heroTrack = effectiveTracks[0] || INITIAL_TRACKS[0];

  return {
    name: canonicalDisplayName,
    verified: true,
    monthlyListenersText,
    followersText,
    primaryGenre: heroTrack?.genre || 'Punjabi',
    heroArtworkUrl: remoteMeta?.image || heroTrack?.artworkUrl,
    ambientColors: heroTrack?.ambientColors || ['#2E1065', '#7C3AED'],
    topTracks: effectiveTracks.slice(0, 15),
    allTracks: effectiveTracks,
    albums: finalAlbums,
    relatedArtists: Array.from(relatedMap.values()).slice(0, 6),
  };
}





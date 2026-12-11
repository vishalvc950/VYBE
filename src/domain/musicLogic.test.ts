import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GENZ_RECOMMENDATION_SEEDS,
  INITIAL_TRACKS,
  Track,
  appendInfiniteRecommendationsToQueue,
  appendToQueue,
  areSameSongTitle,
  buildDiversifiedInfiniteQueue,
  buildFallbackSearchQueries,
  buildToneMatchedRadioQueries,
  calculateExponentialBackoff,
  classifyTrackToneProfile,
  createCanonicalTrackKey,
  createShuffledOrder,
  decryptSaavnMediaUrl,
  deduplicateTracks,
  detectTrackRegionPriority,
  filterAndSortTracks,
  formatDuration,
  getActiveLyricIndex,
  getCanonicalSongTitleKey,
  getSpotifyDailyDateKey,
  insertPlayNext,
  levenshteinDistance,
  mapAudiusTrackToDomain,
  mapSaavnTrackToDomain,
  normalizeApiSearchQuery,
  normalizeSearchText,
  normalizedLevenshteinSimilarity,
  parseLrcLyrics,
  rankDailySpotifyTracks,
  rankTracksPunjabiAndIndianFirst,
  removeQueueIndex,
  reorderQueue,
  resolveFuzzyMusicQuery,
  resolveKeyboardShortcutAction,
  resolveNextTrackIndex,
  scoreTrackSearchRelevance,
  scoreTrackToneCompatibility,
  selectDailySpotifyChartQueries,
  selectRandomGenZQueries,
  shuffleAndDiversifyGenZTracks,
  shuffleDailySpotifyTopSongs,
  shuffleTracksWithToneWeight,
  validateLyricsCandidate,
  parseArtistNames,
  buildSpotifyArtistProfileData,
} from './musicLogic';

const MOCK_CATALOG: Track[] = [
  ...INITIAL_TRACKS,
  {
    ...INITIAL_TRACKS[0],
    id: 'saavn:tum-hi-ho-01',
    providerTrackId: 'tum-hi-ho-01',
    title: 'Tum Hi Ho',
    artist: 'Arijit Singh',
    album: 'Aashiqui 2',
    genre: 'Hindi',
    regionTag: 'indian',
    durationSeconds: 262,
  },
  {
    ...INITIAL_TRACKS[0],
    id: 'saavn:tum-hi-ho-remix',
    providerTrackId: 'tum-hi-ho-remix',
    title: 'Tum Hi Ho (DJ Lofi Remix)',
    artist: 'Arijit Singh',
    album: 'Aashiqui 2 Remix',
    genre: 'Hindi',
    regionTag: 'indian',
    durationSeconds: 210,
  },
  {
    ...INITIAL_TRACKS[0],
    id: 'saavn:kesari-01',
    providerTrackId: 'kesari-01',
    title: 'Teri Mitti (From "Kesari")',
    artist: 'B Praak',
    album: 'Kesari',
    genre: 'Hindi',
    regionTag: 'indian',
    durationSeconds: 314,
  },
  {
    ...INITIAL_TRACKS[0],
    id: 'saavn:believer-01',
    providerTrackId: 'believer-01',
    title: 'Believer',
    artist: 'Imagine Dragons',
    album: 'Evolve',
    genre: 'Pop',
    regionTag: 'global',
    durationSeconds: 204,
  },
  {
    ...INITIAL_TRACKS[0],
    id: 'saavn:night-changes-01',
    providerTrackId: 'night-changes-01',
    title: 'Night Changes',
    artist: 'One Direction',
    album: 'Four',
    genre: 'Pop',
    regionTag: 'global',
    durationSeconds: 226,
  },
  {
    ...INITIAL_TRACKS[0],
    id: 'saavn:shape-of-you-01',
    providerTrackId: 'shape-of-you-01',
    title: 'Shape of You',
    artist: 'Ed Sheeran',
    album: 'Divide',
    genre: 'Pop',
    regionTag: 'global',
    durationSeconds: 233,
  },
];

test('Stage A & Fuzzy Spell Correction: handles pre-API normalization, Levenshtein distance, and N-gram typos', () => {
  // Pre-API query normalization strips accents, underscores, dashes, and noisy video/audio tags
  assert.equal(
    normalizeApiSearchQuery('  Túm_Hî_Hò (Official Video) [320kbps] - Arijit Singh!! '),
    'tum hi ho arijit singh'
  );
  assert.equal(
    normalizeApiSearchQuery('Karan-Aujla | Tauba..Tauba ft. Bad Newz'),
    'karan aujla tauba tauba bad newz'
  );

  // Levenshtein distance and normalized similarity
  assert.equal(levenshteinDistance('beliver', 'believer'), 1);
  assert.equal(levenshteinDistance('arjit', 'arijit'), 1);
  assert.ok(normalizedLevenshteinSimilarity('beliver', 'believer') >= 0.85);

  // Whole-query & N-gram Levenshtein typo resolution
  assert.equal(resolveFuzzyMusicQuery('kesri').correctedQuery, 'Kesari');
  assert.equal(resolveFuzzyMusicQuery('arjit singh').correctedQuery, 'Arijit Singh');
  assert.equal(resolveFuzzyMusicQuery('beliver').correctedQuery, 'Believer');
  assert.equal(resolveFuzzyMusicQuery('night change').correctedQuery, 'Night Changes');
  assert.equal(resolveFuzzyMusicQuery('shape of youu').correctedQuery, 'Shape of You');
  assert.equal(
    resolveFuzzyMusicQuery('tum hi ho arjit').correctedQuery.toLowerCase(),
    'tum hi ho arijit singh'
  );
  assert.equal(
    resolveFuzzyMusicQuery('karan aujlla softli').correctedQuery.toLowerCase(),
    'karan aujla softly'
  );
  assert.equal(
    resolveFuzzyMusicQuery('beliverr imagine drgons').correctedQuery.toLowerCase(),
    'believer imagine dragons'
  );
  assert.equal(resolveFuzzyMusicQuery('krn ojla').correctedQuery, 'Karan Aujla');
});

test('Stage C Tolerant Search & Relevance Ranking: matches imperfect queries and ranks original studio tracks above remixes', () => {
  // 1. "kesri" -> matches Kesari
  const kesriResults = filterAndSortTracks(MOCK_CATALOG, 'kesri', 'all');
  assert.ok(kesriResults.length > 0);
  assert.equal(kesriResults[0].id, 'saavn:kesari-01');

  // 2. "arjit singh" -> matches Arijit Singh songs
  const arjitResults = filterAndSortTracks(MOCK_CATALOG, 'arjit singh', 'all');
  assert.ok(arjitResults.some((t) => t.artist.includes('Arijit Singh')));

  // 3. "tum hi ho arjit" -> ranks original "Tum Hi Ho" by Arijit Singh #1 above the Lofi Remix
  const tumHiHoResults = filterAndSortTracks(MOCK_CATALOG, 'tum hi ho arjit', 'all');
  assert.ok(tumHiHoResults.length >= 2);
  assert.equal(tumHiHoResults[0].id, 'saavn:tum-hi-ho-01');

  // 4. "beliver" -> matches "Believer" by Imagine Dragons
  const believerResults = filterAndSortTracks(MOCK_CATALOG, 'beliver', 'all');
  assert.ok(believerResults.length > 0);
  assert.equal(believerResults[0].id, 'saavn:believer-01');

  // 5. "night change" -> matches "Night Changes" by One Direction
  const nightResults = filterAndSortTracks(MOCK_CATALOG, 'night change', 'all');
  assert.ok(nightResults.length > 0);
  assert.equal(nightResults[0].id, 'saavn:night-changes-01');

  // 6. "shape of youu" -> matches "Shape of You" by Ed Sheeran
  const shapeResults = filterAndSortTracks(MOCK_CATALOG, 'shape of youu', 'all');
  assert.ok(shapeResults.length > 0);
  assert.equal(shapeResults[0].id, 'saavn:shape-of-you-01');

  // 7. Extra spaces, capitalization, and punctuation differences ("  g o a t  ")
  const goatResults = filterAndSortTracks(MOCK_CATALOG, '  G O A T!! ', 'all');
  assert.ok(goatResults.length > 0);
  assert.equal(goatResults[0].title, 'G.O.A.T.');
});

test('Stage D Fallback Search & Scope Filtering: generates bounded fallbacks and filters by scope', () => {
  const fallbacks = buildFallbackSearchQueries('tum hi ho arjit');
  assert.ok(fallbacks.length > 0 && fallbacks.length <= 3);

  const artistOnly = filterAndSortTracks(
    MOCK_CATALOG,
    'Imagine Dragons',
    'all',
    'punjabi-first',
    'artists'
  );
  assert.equal(artistOnly.length, 1);
  assert.equal(artistOnly[0].artist, 'Imagine Dragons');

  const albumOnly = filterAndSortTracks(
    MOCK_CATALOG,
    'Moosetape',
    'all',
    'punjabi-first',
    'albums'
  );
  assert.equal(albumOnly.length, 1);
  assert.equal(albumOnly[0].album, 'Moosetape');
});

test('Deduplication & Multi-Uploader Protection: deduplicateTracks collapses same-name songs from different uploaders (rohit, depaak, thskut, Shizuka, dortmund) and builds infinite queues', () => {
  const dupById = [INITIAL_TRACKS[0], INITIAL_TRACKS[0], INITIAL_TRACKS[1]];
  assert.equal(deduplicateTracks(dupById, false).length, 2);

  const dupBySig: Track[] = [
    INITIAL_TRACKS[0],
    {
      ...INITIAL_TRACKS[0],
      id: 'audius:ashke-duplicate',
      title: 'Ashke (Official Audio)',
      artist: 'Karan Aujla',
    },
  ];
  assert.equal(deduplicateTracks(dupBySig, true).length, 1);

  // Exact scenario reported by user: "Munda - Arjan Dhillon" uploaded by rohit, depaak, thskut, Shizuka, dortmund
  const uploaderClones: Track[] = [
    { ...INITIAL_TRACKS[0], id: 'audius:oPRkg', origin: 'audius', title: 'Munda - Arjan Dhillon', artist: 'dortmund' },
    { ...INITIAL_TRACKS[0], id: 'audius:dWpj5', origin: 'audius', title: 'Munda - Arjan Dhillon', artist: 'depaak' },
    { ...INITIAL_TRACKS[0], id: 'audius:EvGg8', origin: 'audius', title: 'Munda - Arjan Dhillon', artist: 'thskut' },
    { ...INITIAL_TRACKS[0], id: 'audius:M0gjZ', origin: 'audius', title: 'Munda - Arjan Dhillon', artist: 'Shizuka' },
    { ...INITIAL_TRACKS[0], id: 'audius:AV9BK', origin: 'audius', title: 'Munda - Arjan Dhillon', artist: 'rohit' },
    { ...INITIAL_TRACKS[0], id: 'saavn:munda-official', origin: 'saavn', title: 'Munda', artist: 'Arjan Dhillon' },
  ];

  assert.equal(getCanonicalSongTitleKey(uploaderClones[0]), 'munda');
  assert.equal(areSameSongTitle(uploaderClones[0], uploaderClones[4]), true);
  assert.equal(areSameSongTitle(uploaderClones[0], uploaderClones[5]), true);

  // Even with dedupeByContentSignature=false, identical full titles from multiple uploaders are collapsed to 1
  const dedupedFalse = deduplicateTracks(uploaderClones.slice(0, 5), false);
  assert.equal(dedupedFalse.length, 1);

  // With dedupeByContentSignature=true, all 6 collapse to the 1 official Saavn studio release
  const dedupedTrue = deduplicateTracks(uploaderClones, true);
  assert.equal(dedupedTrue.length, 1);
  assert.equal(dedupedTrue[0].id, 'saavn:munda-official');

  // Infinite diversified queue from Search never queues multiple copies of the searched song
  const { queue: searchQueue, startIndex } = buildDiversifiedInfiniteQueue(
    uploaderClones[0],
    uploaderClones,
    INITIAL_TRACKS,
    true,
    7
  );
  assert.equal(startIndex, 0);
  assert.ok(searchQueue.length >= 7);
  const mundaCount = searchQueue.filter(
    (t) => getCanonicalSongTitleKey(t) === 'munda'
  ).length;
  assert.equal(mundaCount, 1);

  // appendInfiniteRecommendationsToQueue grows queue without adding duplicate titles
  const extended = appendInfiniteRecommendationsToQueue(searchQueue, MOCK_CATALOG, 4);
  assert.ok(extended.length > searchQueue.length);
});

test('Shuffle & Repeat Engine: createShuffledOrder preserves current song at index 0 and resolveNextTrackIndex stops on Repeat Off', () => {
  const order = createShuffledOrder(5, 2, () => 0.42);
  assert.equal(order.length, 5);
  assert.equal(order[0], 2); // Current song never restarts or jumps on shuffle toggle
  assert.deepEqual([...order].sort(), [0, 1, 2, 3, 4]);

  // Single-track queue with Repeat Off stops (-1) at end of track
  assert.equal(resolveNextTrackIndex(1, 0, 'off', false, false), -1);

  // Repeat One repeats current track on natural end, advances on manual skip
  assert.equal(resolveNextTrackIndex(4, 2, 'one', false, false), 2);
  assert.equal(resolveNextTrackIndex(4, 2, 'one', false, true), 3);

  // Repeat All loops back to start
  assert.equal(resolveNextTrackIndex(3, 2, 'all', false, false), 0);

  // Shuffled queue walks through shuffledOrder deterministically and stops at end when Repeat Off
  const customShuffle = [2, 0, 3, 1];
  assert.equal(resolveNextTrackIndex(4, 2, 'off', true, false, 0.5, customShuffle), 0);
  assert.equal(resolveNextTrackIndex(4, 0, 'off', true, false, 0.5, customShuffle), 3);
  assert.equal(resolveNextTrackIndex(4, 1, 'off', true, false, 0.5, customShuffle), -1);
});

test('LRCLIB Synchronized Lyrics: parseLrcLyrics and validateLyricsCandidate parse LRC timestamps and reject wrong tracks', () => {
  const sampleLrc = `
[00:12.40] Tere bina guzara aey dil hai mushkil
[00:18.85] Tu mera koi na hoke bhi kuch laage
[00:25.10] Apna bana le piya
`;
  const parsed = parseLrcLyrics(sampleLrc);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].time, 12.4);
  assert.equal(parsed[1].text, 'Tu mera koi na hoke bhi kuch laage');
  assert.equal(getActiveLyricIndex(parsed, 19.0), 1);
  assert.equal(getActiveLyricIndex(parsed, 26.0), 2);

  // Plain text without LRC timestamps returns [] (never fabricates timestamps)
  assert.equal(parseLrcLyrics('Just plain unsynchronized lyrics\nLine two').length, 0);

  const targetTrack = {
    title: 'Apna Bana Le',
    artist: 'Arijit Singh, Sachin-Jigar',
    album: 'Bhediya',
    durationSeconds: 261,
  };

  const validCand = validateLyricsCandidate(targetTrack, {
    trackName: 'Apna Bana Le',
    artistName: 'Arijit Singh',
    duration: 261,
    syncedLyrics: sampleLrc,
  });
  assert.equal(validCand.isValid, true);

  const wrongCand = validateLyricsCandidate(targetTrack, {
    trackName: 'Completely Different Song',
    artistName: 'Random Artist',
    duration: 140,
  });
  assert.equal(wrongCand.isValid, false);
});

test('Provider Decryption & Queue Operations: Saavn 320kbps decryption and queue mutations preserve consistency', () => {
  const encrypted =
    'ID2ieOjCrwfgWvL5sXl4B1ImC5QfbsDyZsNvKbB4jIpmjX3CaMZxpni5YZKmUqfrQdcnrq5f3zqEoQ+hbesOxBw7tS9a8Gtq';
  assert.equal(
    decryptSaavnMediaUrl(encrypted),
    'https://aac.saavncdn.com/918/6af80919d2f23c8195e85668e2c4e4c4_320.mp4'
  );

  const [t0, t1, t2, t3] = INITIAL_TRACKS;
  const baseQueue = [t0, t1, t2];
  const playNextRes = insertPlayNext(baseQueue, 0, t3);
  assert.deepEqual(
    playNextRes.queue.map((t) => t.id),
    [t0.id, t3.id, t1.id, t2.id]
  );

  const removedBefore = removeQueueIndex(baseQueue, 2, 0);
  assert.equal(removedBefore.currentIndex, 1);
  assert.equal(removedBefore.queue[removedBefore.currentIndex].id, t2.id);
  assert.equal(calculateExponentialBackoff(5, 500, 5000, 0), null);
});

test('Tone-Matched Radio & Weighted Random Queue: classifies song tone and prioritizes random songs with matching vibe', () => {
  const romanticHindi = MOCK_CATALOG.find((t) => t.id === 'saavn:tum-hi-ho-01')!;
  const hypePunjabi = INITIAL_TRACKS[0]; // Ashke - Karan Aujla
  const globalAnthem = MOCK_CATALOG.find((t) => t.id === 'saavn:believer-01')!;

  const romanticProfile = classifyTrackToneProfile(romanticHindi);
  assert.equal(romanticProfile.region, 'indian');
  assert.equal(romanticProfile.vibe, 'romantic-melodic');

  const hypeProfile = classifyTrackToneProfile(hypePunjabi);
  assert.equal(hypeProfile.region, 'punjabi');
  assert.equal(hypeProfile.vibe, 'energetic-hype');

  const globalProfile = classifyTrackToneProfile(globalAnthem);
  assert.equal(globalProfile.region, 'global');
  assert.equal(globalProfile.vibe, 'global-anthemic');

  // Generates non-empty tone-matched queries tailored to the seed song
  const romanticQueries = buildToneMatchedRadioQueries(romanticHindi, () => 0.3);
  assert.ok(romanticQueries.length >= 2);
  assert.ok(romanticQueries.some((q) => q.toLowerCase().includes('arijit singh')));

  // Scores tone-compatible tracks significantly higher than mismatched tracks
  const otherHindiMelodic: Track = {
    ...romanticHindi,
    id: 'saavn:kesariya-test',
    title: 'Kesariya',
    artist: 'Arijit Singh, Pritam',
    album: 'Brahmastra',
  };
  const sameToneScore = scoreTrackToneCompatibility(romanticHindi, otherHindiMelodic);
  const diffToneScore = scoreTrackToneCompatibility(romanticHindi, globalAnthem);
  assert.ok(sameToneScore > diffToneScore + 80);

  // Shuffles candidates with tone weighting so tone-matched songs lead the random mix
  const shuffledForRomantic = shuffleTracksWithToneWeight(
    romanticHindi,
    [globalAnthem, otherHindiMelodic, hypePunjabi],
    () => 0.5
  );
  assert.equal(shuffledForRomantic[0].id, 'saavn:kesariya-test');
});

test('Gen-Z Front Page & Launch Refresh: selectRandomGenZQueries and shuffleAndDiversifyGenZTracks produce fresh Gen-Z mixes per launch', () => {
  const launchA = selectRandomGenZQueries(GENZ_RECOMMENDATION_SEEDS, 3, () => 0.15);
  const launchB = selectRandomGenZQueries(GENZ_RECOMMENDATION_SEEDS, 3, () => 0.85);
  assert.equal(launchA.length, 3);
  assert.equal(new Set(launchA).size, 3);
  assert.notDeepEqual(launchA, launchB);

  const nonGenZTrack: Track = {
    ...INITIAL_TRACKS[0],
    id: 'saavn:bhajan-01',
    title: 'Morning Bhajan Aarti',
    artist: 'Devotional Artist',
  };

  let seqA = 0.1;
  const mixLaunch1 = shuffleAndDiversifyGenZTracks(
    [...INITIAL_TRACKS, nonGenZTrack],
    () => {
      seqA = (seqA + 0.37) % 1;
      return seqA;
    }
  );

  let seqB = 0.9;
  const mixLaunch2 = shuffleAndDiversifyGenZTracks(
    [...INITIAL_TRACKS, nonGenZTrack],
    () => {
      seqB = (seqB + 0.61) % 1;
      return seqB;
    }
  );

  // Filters out devotional/non-Gen-Z tracks
  assert.equal(
    mixLaunch1.some((t) => t.id === 'saavn:bhajan-01'),
    false
  );
  // Different launches produce different track orderings
  assert.notDeepEqual(
    mixLaunch1.map((t) => t.id),
    mixLaunch2.map((t) => t.id)
  );
});

test('Indefinite Dynamic Queue Replenishment: buildToneMatchedRadioQueries rotates unused queries and appendInfiniteRecommendationsToQueue blocks cached/repeated tracks', () => {
  const seed = MOCK_CATALOG.find((t) => t.id === 'saavn:tum-hi-ho-01')!;
  const usedQueries = new Set<string>();

  // Wave 1 radio queries
  const wave1 = buildToneMatchedRadioQueries(seed, () => 0.25, usedQueries);
  assert.equal(wave1.length, 6);
  for (const q of wave1) {
    usedQueries.add(normalizeSearchText(q));
  }

  // Wave 2 radio queries must prioritize queries not in usedQueries
  const wave2 = buildToneMatchedRadioQueries(seed, () => 0.25, usedQueries);
  assert.equal(wave2.length, 6);
  const overlap = wave2.filter((q) => usedQueries.has(normalizeSearchText(q)));
  assert.equal(overlap.length, 0);

  // Session exclusion set blocks both already-seen IDs and canonical song title keys
  const sessionExcluded = new Set<string>([
    seed.id,
    getCanonicalSongTitleKey(seed),
    'saavn:believer-01',
    getCanonicalSongTitleKey(MOCK_CATALOG.find((t) => t.id === 'saavn:night-changes-01')!),
  ]);

  const nightChangesCloneFromOtherUploader: Track = {
    ...INITIAL_TRACKS[0],
    id: 'audius:night-changes-reupload',
    title: 'Night Changes - One Direction (Slowed)',
    artist: 'random_uploader',
  };

  const freshToneCandidate: Track = {
    ...seed,
    id: 'saavn:channa-mereya-fresh',
    title: 'Channa Mereya',
    artist: 'Arijit Singh',
  };

  const replenished = appendInfiniteRecommendationsToQueue(
    [seed],
    [
      MOCK_CATALOG.find((t) => t.id === 'saavn:tum-hi-ho-remix')!, // blocked: same canonical title as seed
      MOCK_CATALOG.find((t) => t.id === 'saavn:believer-01')!, // blocked: ID in sessionExcluded
      nightChangesCloneFromOtherUploader, // blocked: canonical title in sessionExcluded
      freshToneCandidate, // allowed: genuinely new track
    ],
    10,
    sessionExcluded
  );

  assert.equal(replenished.length, 2);
  assert.equal(replenished[0].id, seed.id);
  assert.equal(replenished[1].id, 'saavn:channa-mereya-fresh');
});

test('Global Keyboard Shortcuts: resolveKeyboardShortcutAction maps Space, ArrowRight, ArrowLeft, M, F, Escape and ignores inputs/modifiers', () => {
  assert.equal(
    resolveKeyboardShortcutAction({ key: ' ', code: 'Space', targetTagName: 'BODY' }),
    'toggle_play_pause'
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'ArrowRight', targetTagName: 'DIV' }),
    'next_track'
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'ArrowLeft', targetTagName: 'DIV' }),
    'previous_track'
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'm', targetTagName: 'BODY' }),
    'toggle_mute'
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'M', targetTagName: 'BODY' }),
    'toggle_mute'
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'f', targetTagName: 'BODY' }),
    'toggle_fullscreen'
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'F', targetTagName: 'BODY' }),
    'toggle_fullscreen'
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'Escape', targetTagName: 'BODY' }),
    'close_fullscreen'
  );

  // Must ignore when typing in an input or textarea
  assert.equal(
    resolveKeyboardShortcutAction({ key: ' ', code: 'Space', targetTagName: 'INPUT' }),
    null
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'f', targetTagName: 'TEXTAREA' }),
    null
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'm', isContentEditable: true }),
    null
  );

  // Must ignore when Ctrl / Meta / Alt modifier keys are held
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'f', ctrlKey: true, targetTagName: 'BODY' }),
    null
  );
  assert.equal(
    resolveKeyboardShortcutAction({ key: 'ArrowRight', altKey: true, targetTagName: 'BODY' }),
    null
  );

  // Space on a focused button should not hijack native button activation
  assert.equal(
    resolveKeyboardShortcutAction({ key: ' ', code: 'Space', targetTagName: 'BUTTON' }),
    null
  );
});

test('Spotify Daily Charts: getSpotifyDailyDateKey, selectDailySpotifyChartQueries, and rankDailySpotifyTracks lock within YYYY-MM-DD and rotate daily', () => {
  const day1 = getSpotifyDailyDateKey(new Date('2026-11-16T08:15:00Z'));
  const day1Later = getSpotifyDailyDateKey(new Date('2026-11-16T22:45:00Z'));
  const day2 = getSpotifyDailyDateKey(new Date('2026-11-17T01:05:00Z'));

  assert.equal(day1, '2026-11-16');
  assert.equal(day1Later, '2026-11-16');
  assert.equal(day2, '2026-11-17');

  // Within the same calendar day, Trending, Popular, and Top Songs queries must be identical
  const trendingA = selectDailySpotifyChartQueries(day1, 'Trending', 3);
  const trendingB = selectDailySpotifyChartQueries(day1Later, 'Trending', 3);
  assert.deepEqual(trendingA, trendingB);

  const popularA = selectDailySpotifyChartQueries(day1, 'Popular', 3);
  const popularB = selectDailySpotifyChartQueries(day1Later, 'Popular', 3);
  assert.deepEqual(popularA, popularB);

  // Trending vs Popular categories on the same day must have distinct query selections
  assert.notDeepEqual(trendingA, popularA);

  // Ranking tracks for the same dateKey and category must be 100% deterministic
  const ranked1 = rankDailySpotifyTracks(INITIAL_TRACKS, day1, 'Trending', 5);
  const ranked2 = rankDailySpotifyTracks(day1Later ? INITIAL_TRACKS : [], day1Later, 'Trending', 5);
  assert.deepEqual(
    ranked1.map((t) => t.id),
    ranked2.map((t) => t.id)
  );
});

test('Top Songs Shuffle All: shuffleDailySpotifyTopSongs randomizes within the daily Top 50 pool and rotates lead tracks while maintaining daily sync constraint', () => {
  const dailyPoolIds = new Set(INITIAL_TRACKS.map((t) => t.id));
  const previousDisplay = new Set([INITIAL_TRACKS[0].id, INITIAL_TRACKS[1].id]);

  const result = shuffleDailySpotifyTopSongs(
    INITIAL_TRACKS,
    previousDisplay,
    () => 0.42,
    4
  );

  assert.equal(result.displayTracks.length, 4);
  assert.equal(result.queueTracks.length, INITIAL_TRACKS.length);

  // Every track in displayTracks and queueTracks must belong strictly to the daily synced pool
  for (const track of result.queueTracks) {
    assert.equal(dailyPoolIds.has(track.id), true);
  }

  // The lead track must not repeat the previous lead track when other tracks exist in the daily pool
  assert.notEqual(result.displayTracks[0].id, INITIAL_TRACKS[0].id);
});

test('Clickable Artist Profile Engine: parseArtistNames and buildSpotifyArtistProfileData construct Spotify-style top songs, allSongs, studio albums, and related artists', () => {
  const parsed = parseArtistNames('Karan Aujla, Ikky feat. Badshah & Diljit Dosanjh');
  assert.deepEqual(parsed, ['Karan Aujla', 'Ikky', 'Badshah', 'Diljit Dosanjh']);

  const profile = buildSpotifyArtistProfileData('Karan Aujla', INITIAL_TRACKS, MOCK_CATALOG);
  assert.equal(profile.name, 'Karan Aujla');
  assert.equal(profile.verified, true);
  assert.ok(profile.monthlyListenersText.includes('monthly listeners'));
  assert.ok(profile.topTracks.length > 0);
  assert.ok(profile.allTracks.length >= profile.topTracks.length);
  assert.ok(
    profile.topTracks.every((t) =>
      parseArtistNames(t.artist).some((a) => a.toLowerCase() === 'karan aujla')
    )
  );
  assert.ok(profile.albums.length > 0);
  assert.ok(profile.relatedArtists.length > 0);

  // Verify explicit multi-track album expansion (e.g. AP Dhillon's HIDDEN GEMS 6-track release)
  const hiddenGemsTracks: Track[] = [
    'Against All Odds',
    'Majhail',
    'Tere Te',
    'Desires',
    'Spaceship',
    'Faraar',
  ].map((title, idx) => ({
    ...INITIAL_TRACKS[0],
    id: `saavn:hg-${idx + 1}`,
    title,
    artist: 'AP Dhillon, Gurinder Gill',
    album: 'HIDDEN GEMS',
    albumId: '31288164',
    releaseYear: 2021,
  }));

  const apProfile = buildSpotifyArtistProfileData(
    'AP Dhillon',
    [hiddenGemsTracks[3]], // Even if only 1 track was in top search results
    INITIAL_TRACKS,
    [
      {
        id: 'saavn-album:31288164',
        saavnAlbumId: '31288164',
        title: 'HIDDEN GEMS',
        artist: 'AP Dhillon',
        year: '2021',
        artworkUrl: INITIAL_TRACKS[0].artworkUrl,
        ambientColors: INITIAL_TRACKS[0].ambientColors,
        tracks: hiddenGemsTracks,
        releaseType: 'Album',
        subType: 'EP',
        totalDurationSeconds: 1080,
        isArtistPrimary: true,
      },
    ],
    {
      name: 'AP Dhillon',
      followerCount: 3420000,
    }
  );

  const hiddenGemsAlbum = apProfile.albums.find((a) => a.title === 'HIDDEN GEMS');
  assert.ok(hiddenGemsAlbum, 'HIDDEN GEMS album should be present in discography');
  assert.equal(hiddenGemsAlbum!.releaseType, 'Album');
  assert.equal(hiddenGemsAlbum!.year, '2021');
  assert.equal(hiddenGemsAlbum!.tracks.length, 6);
  assert.equal(apProfile.allTracks.length, 6);
});

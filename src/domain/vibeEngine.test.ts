import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_TRACKS, Track } from './musicLogic';
import { generateRadio } from './radioEngine';
import { createDynamicUserTasteProfile } from './recommendationEngine';
import {
  addTrackToManualQueue,
  createTwoTierQueueState,
  enforceArtistCooldownOrder,
  pruneAndRerankAutoplayForVibe,
} from './twoTierQueue';
import {
  buildVibeMatchedFallbackQueries,
  computeEraProximityScore,
  createSessionVibeFeedback,
  extractTrackVibeProfile,
  hasVibeBucketChanged,
  recordEarlySkipVibeSignal,
  recordPositiveSessionTrack,
  scoreVibeSimilarity,
} from './vibeEngine';
import {
  computeCrossfadeWindow,
  getNextUpcomingTrack,
} from './playbackTransition';

function makeTrack(
  overrides: Partial<Track> & { id: string; title: string; artist: string }
): Track {
  return {
    ...INITIAL_TRACKS[0],
    providerId: 'saavn',
    providerTrackId: overrides.id.replace(/^saavn:/, ''),
    origin: 'saavn',
    album: overrides.album ?? `${overrides.title} - Single`,
    genre: overrides.genre ?? 'Hindi',
    mood: overrides.mood ?? 'Indian Hit',
    regionTag: overrides.regionTag ?? 'indian',
    language: overrides.language !== undefined ? overrides.language : 'hindi',
    durationSeconds: overrides.durationSeconds ?? 215,
    streamAvailable: true,
    streamUrl: `https://aac.saavncdn.com/test/${overrides.id.replace(/[^a-z0-9]/gi, '_')}_320.mp4`,
    bpm: overrides.bpm !== undefined ? overrides.bpm : null,
    energy: overrides.energy !== undefined ? overrides.energy : null,
    ...overrides,
  };
}

test('Vibe Continuity: Slow romantic seed strictly blocks loud rap/EDM/party tracks and queues romantic/acoustic tracks', () => {
  const romanticSeed = makeTrack({
    id: 'saavn:tum-hi-ho',
    title: 'Tum Hi Ho',
    artist: 'Arijit Singh',
    album: 'Aashiqui 2',
    genre: 'Hindi Romantic',
    mood: 'Romantic',
    language: 'hindi',
  });

  const romanticMatch = makeTrack({
    id: 'saavn:apna-bana-le',
    title: 'Apna Bana Le',
    artist: 'Arijit Singh, Sachin-Jigar',
    album: 'Bhediya',
    genre: 'Hindi Romantic',
    mood: 'Romantic',
    language: 'hindi',
  });

  const acousticMatch = makeTrack({
    id: 'saavn:husn',
    title: 'Husn',
    artist: 'Anuv Jain',
    album: 'Husn',
    genre: 'Hindi Indie',
    mood: 'Acoustic',
    language: 'hindi',
  });

  const loudHindiRap = makeTrack({
    id: 'saavn:nanchaku',
    title: 'Nanchaku (Hip Hop Rap)',
    artist: 'Seedhe Maut, MC Stan',
    album: 'Nayaab',
    genre: 'Hindi Hip-Hop',
    mood: 'Aggressive',
    language: 'hindi',
  });

  const loudPunjabiRap = makeTrack({
    id: 'saavn:295',
    title: '295',
    artist: 'Sidhu Moose Wala',
    album: 'Moosetape',
    genre: 'Punjabi Hip-Hop',
    mood: 'Aggressive',
    language: 'punjabi',
    regionTag: 'punjabi',
  });

  const loudPartyDance = makeTrack({
    id: 'saavn:kala-chashma',
    title: 'Kala Chashma Party Club Remix',
    artist: 'Badshah, Neha Kakkar',
    album: 'Party Hits',
    genre: 'Hindi Dance',
    mood: 'Party',
    language: 'hindi',
  });

  const romScore = scoreVibeSimilarity(romanticSeed, romanticMatch);
  const acScore = scoreVibeSimilarity(romanticSeed, acousticMatch);
  const rapScore = scoreVibeSimilarity(romanticSeed, loudHindiRap);
  const punjabiRapScore = scoreVibeSimilarity(romanticSeed, loudPunjabiRap);
  const partyScore = scoreVibeSimilarity(romanticSeed, loudPartyDance);

  assert.equal(romScore.isVibeCompatible, true);
  assert.equal(acScore.isVibeCompatible, true);
  assert.ok(romScore.score >= 85, `Expected romantic match >= 85, got ${romScore.score}`);
  assert.ok(acScore.score >= 70, `Expected acoustic match >= 70, got ${acScore.score}`);

  assert.equal(rapScore.hardBlocked, true);
  assert.equal(rapScore.isVibeCompatible, false);
  assert.ok(rapScore.score <= 15);

  assert.equal(punjabiRapScore.hardBlocked, true);
  assert.equal(partyScore.hardBlocked, true);

  const romanticPeerMatch = makeTrack({
    id: 'saavn:pehli-nazar',
    title: 'Pehli Nazar Mein',
    artist: 'Atif Aslam, Pritam',
    album: 'Race',
    genre: 'Hindi Romantic',
    mood: 'Romantic',
    language: 'hindi',
  });

  // End-to-end through generateRadio: zero loud rap/party tracks survive, and romantic peer ranks #1
  const radioOut = generateRadio({
    seedTrack: romanticSeed,
    candidates: [
      { track: loudHindiRap, sourceType: 'saavn-reco' },
      { track: loudPunjabiRap, sourceType: 'saavn-reco' },
      { track: loudPartyDance, sourceType: 'style-mood-catalog' },
      { track: romanticPeerMatch, sourceType: 'saavn-reco' },
      { track: romanticMatch, sourceType: 'saavn-reco' },
      { track: acousticMatch, sourceType: 'related-artist' },
    ],
  });

  const returnedIds = radioOut.recommendations.map((t) => t.id);
  assert.equal(returnedIds.includes(loudHindiRap.id), false);
  assert.equal(returnedIds.includes(loudPunjabiRap.id), false);
  assert.equal(returnedIds.includes(loudPartyDance.id), false);
  assert.equal(returnedIds[0], romanticPeerMatch.id);
  assert.equal(returnedIds.length, 3);
});

test('Track-Level Cue Precedence: Soft romantic song by a hip-hop artist is classified as mellow_romantic, not aggressive_rap', () => {
  const softly = makeTrack({
    id: 'saavn:softly',
    title: 'Softly',
    artist: 'Karan Aujla, Ikky',
    album: 'Making Memories',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    language: 'punjabi',
    regionTag: 'punjabi',
  });
  const bars = makeTrack({
    id: 'saavn:52-bars',
    title: '52 Bars',
    artist: 'Karan Aujla, Ikky',
    album: 'Four You',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    language: 'punjabi',
    regionTag: 'punjabi',
  });

  const softlyProfile = extractTrackVibeProfile(softly);
  const barsProfile = extractTrackVibeProfile(bars);

  assert.equal(softlyProfile.cluster, 'mellow_romantic');
  assert.equal(softlyProfile.isCalmOrRomantic, true);
  assert.equal(barsProfile.cluster, 'aggressive_rap');
  assert.equal(barsProfile.isAggressiveOrLoud, true);

  // When playing Softly, 52 Bars (aggressive rap) is blocked!
  const sim = scoreVibeSimilarity(softly, bars);
  assert.equal(sim.hardBlocked, true);
  assert.equal(sim.blockReason, 'vibe_energy_clash');
});

test('Tempo (BPM) & Energy Continuity: Closer BPM/energy outranks jarring jumps and supports double-time BPM', () => {
  const seed = makeTrack({
    id: 'saavn:seed-ed',
    title: 'Perfect',
    artist: 'Ed Sheeran',
    genre: 'Pop',
    mood: 'Romantic',
    language: 'english',
    regionTag: 'global',
    bpm: 95,
    energy: 0.35,
  });

  const closeMatch = makeTrack({
    id: 'saavn:close-ed',
    title: 'Photograph',
    artist: 'Ed Sheeran',
    genre: 'Pop',
    mood: 'Romantic',
    language: 'english',
    regionTag: 'global',
    bpm: 100,
    energy: 0.38,
  });

  const doubleTimeMatch = makeTrack({
    id: 'saavn:double-ed',
    title: 'All Of Me Acoustic',
    artist: 'John Legend',
    genre: 'Pop',
    mood: 'Romantic',
    language: 'english',
    regionTag: 'global',
    bpm: 190,
    energy: 0.34,
  });

  const jarringJump = makeTrack({
    id: 'saavn:jump-edm',
    title: 'EDM Festival Club Drop',
    artist: 'Martin Garrix',
    genre: 'EDM',
    mood: 'Energetic',
    language: 'english',
    regionTag: 'global',
    bpm: 132,
    energy: 0.92,
  });

  const closeRes = scoreVibeSimilarity(seed, closeMatch);
  const doubleRes = scoreVibeSimilarity(seed, doubleTimeMatch);
  const jumpRes = scoreVibeSimilarity(seed, jarringJump);

  assert.ok(closeRes.breakdown.tempoEnergyScore >= 85);
  assert.ok(doubleRes.breakdown.tempoEnergyScore >= 85);
  assert.ok(closeRes.score > jumpRes.score + 60);
  assert.equal(jumpRes.hardBlocked, true);
});

test('Language & Sub-Genre Alignment: Blocks unrelated languages by default, allows when session explicitly mixes them', () => {
  const hindiRomantic = makeTrack({
    id: 'saavn:kesariya',
    title: 'Kesariya',
    artist: 'Arijit Singh',
    language: 'hindi',
  });
  const englishRomantic = makeTrack({
    id: 'saavn:perfect-en',
    title: 'Perfect',
    artist: 'Ed Sheeran',
    language: 'english',
    regionTag: 'global',
  });

  // Default Hindi-only session blocks English crossover
  const defaultRes = scoreVibeSimilarity(hindiRomantic, englishRomantic);
  assert.equal(defaultRes.hardBlocked, true);
  assert.equal(defaultRes.blockReason, 'language_mismatch');

  // Once user genuinely listens to an English track in the same session, mixed-language continuity is allowed
  const sessionFeedback = createSessionVibeFeedback();
  recordPositiveSessionTrack(sessionFeedback, hindiRomantic);
  recordPositiveSessionTrack(sessionFeedback, englishRomantic);

  const mixedRes = scoreVibeSimilarity(hindiRomantic, englishRomantic, sessionFeedback);
  assert.equal(mixedRes.hardBlocked, false);
  assert.equal(mixedRes.isVibeCompatible, true);
  assert.ok(mixedRes.score >= 75);
});

test('Early Skip (<= 20s) Feedback: Treats skipped track vibe/genre as negative signal, prunes Autoplay without touching Manual Queue, and flags replenishment', () => {
  const seed = makeTrack({
    id: 'saavn:seed-rom',
    title: 'Tum Hi Ho',
    artist: 'Arijit Singh',
    language: 'hindi',
  });
  const skippedSufi = makeTrack({
    id: 'saavn:skip-sufi',
    title: 'Kun Faya Kun',
    artist: 'A.R. Rahman, Mohit Chauhan',
    genre: 'Hindi Sufi',
    mood: 'Sufi',
    language: 'hindi',
  });
  const anotherSufi = makeTrack({
    id: 'saavn:another-sufi',
    title: 'Afreen Afreen Sufi',
    artist: 'Rahat Fateh Ali Khan',
    genre: 'Hindi Sufi',
    mood: 'Sufi',
    language: 'hindi',
  });
  const goodRomantic = makeTrack({
    id: 'saavn:good-rom',
    title: 'Shayad',
    artist: 'Arijit Singh, Pritam',
    genre: 'Hindi Romantic',
    mood: 'Romantic',
    language: 'hindi',
  });
  const manualTrack = makeTrack({
    id: 'saavn:manual-1',
    title: 'User Chosen Track',
    artist: 'Badshah',
    language: 'hindi',
  });

  const feedback = createSessionVibeFeedback();

  // Skipping after 45s should NOT trigger early-skip negative signal
  const lateSkip = recordEarlySkipVibeSignal(feedback, skippedSufi, 45, seed);
  assert.equal(lateSkip.triggered, false);

  // Skipping within 14s MUST trigger negative signal for melancholic_sufi cluster
  const earlySkip = recordEarlySkipVibeSignal(feedback, skippedSufi, 14, seed);
  assert.equal(earlySkip.triggered, true);
  assert.equal(earlySkip.penalizedCluster, 'melancholic_sufi');

  let state = createTwoTierQueueState([seed, anotherSufi, goodRomantic], 'Autoplay', true);
  state = addTrackToManualQueue(state, manualTrack).state;

  const profile = createDynamicUserTasteProfile('vibe-test-user');
  const pruned = pruneAndRerankAutoplayForVibe(state, seed, profile, feedback);

  // Sufi track was purged from autoplayQueue, romantic track survived, manualQueue is untouched!
  assert.equal(pruned.removedCount, 1);
  assert.deepEqual(
    pruned.state.autoplayQueue.map((t) => t.id),
    [goodRomantic.id]
  );
  assert.deepEqual(
    pruned.state.manualQueue.map((t) => t.id),
    [manualTrack.id]
  );
  assert.equal(pruned.needsReplenishment, true);

  // Fallback queries for romantic seed never mention rap/hip-hop
  const fallbackQueries = buildVibeMatchedFallbackQueries(seed);
  assert.ok(fallbackQueries.length >= 3);
  assert.equal(
    fallbackQueries.some((q) => /\b(rap|hip hop|trap|badshah|sidhu)\b/i.test(q)),
    false
  );
});

test('Smooth Transitions: Equal-power crossfade curve, short-track clamping, Repeat One guard, and Two-Tier preload target', () => {
  // Midpoint of 4s crossfade on a 200s track (at 198s => 2s remaining => progress 0.5)
  const mid = computeCrossfadeWindow(198, 200, 4, 'off', true);
  assert.equal(mid.shouldTriggerCrossfade, true);
  assert.equal(mid.progress, 0.5);
  // Equal-power property: outgoingGain^2 + incomingGain^2 ≈ 1.0
  const energySum = mid.outgoingGain * mid.outgoingGain + mid.incomingGain * mid.incomingGain;
  assert.ok(Math.abs(energySum - 1.0) < 0.01, `Expected equal-power sum ~1.0, got ${energySum}`);

  // Before crossfade window (at 180s => 20s remaining)
  const early = computeCrossfadeWindow(180, 200, 4, 'off', true);
  assert.equal(early.shouldTriggerCrossfade, false);
  assert.equal(early.outgoingGain, 1);
  assert.equal(early.incomingGain, 0);

  // Disabled when Repeat One is active or crossfadeSeconds === 0
  const repeatOne = computeCrossfadeWindow(199, 200, 6, 'one', true);
  assert.equal(repeatOne.shouldTriggerCrossfade, false);
  const zeroCf = computeCrossfadeWindow(199, 200, 0, 'off', true);
  assert.equal(zeroCf.shouldTriggerCrossfade, false);

  // Two-Tier preload priority: manualQueue -> contextQueue -> autoplayQueue
  const cur = makeTrack({ id: 't-cur', title: 'Now', artist: 'Arijit Singh' });
  const man = makeTrack({ id: 't-man', title: 'Manual Next', artist: 'Atif Aslam' });
  const auto = makeTrack({ id: 't-auto', title: 'Auto Next', artist: 'Vishal Mishra' });

  let queueState = createTwoTierQueueState([cur, auto], 'Autoplay', true);
  assert.equal(
    getNextUpcomingTrack(queueState, {
      repeatMode: 'off',
      shuffle: false,
      autoplayEnabled: true,
    })?.id,
    auto.id
  );
  // Autoplay disabled => no preload target
  assert.equal(
    getNextUpcomingTrack(queueState, {
      repeatMode: 'off',
      shuffle: false,
      autoplayEnabled: false,
    }),
    null
  );
  // Adding a manual track immediately becomes the gapless/crossfade preload target
  queueState = addTrackToManualQueue(queueState, man).state;
  assert.equal(
    getNextUpcomingTrack(queueState, {
      repeatMode: 'off',
      shuffle: false,
      autoplayEnabled: false,
    })?.id,
    man.id
  );
});

test('Hard Vibe Lock (Titliaan Regression): Slow romantic/sad seed strictly excludes Cheema Y hip-hop (Luxury) and Gippy Grewal dance/aggressive tracks (Car Nachdi, Flower, Huthiyar)', () => {
  const titliaan = makeTrack({
    id: 'saavn:titliaan',
    title: 'Titliaan',
    artist: 'Afsana Khan, Harrdy Sandhu',
    primaryArtist: 'Afsana Khan',
    featuredArtists: ['Harrdy Sandhu'],
    musicDirectors: ['Avvy Sra'],
    album: 'Titliaan',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2020,
  });

  const luxuryCheema = makeTrack({
    id: 'saavn:luxury',
    title: 'Luxury',
    artist: 'Cheema Y, Gur Sidhu',
    primaryArtist: 'Cheema Y',
    musicDirectors: ['Gur Sidhu'],
    album: 'Area 51',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2026,
  });

  const carNachdi = makeTrack({
    id: 'saavn:car-nachdi',
    title: 'Car Nachdi',
    artist: 'Gippy Grewal, Bohemia',
    primaryArtist: 'Gippy Grewal',
    album: 'Car Nachdi',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2017,
  });

  const flowerGippy = makeTrack({
    id: 'saavn:flower',
    title: 'Flower',
    artist: 'Gippy Grewal',
    primaryArtist: 'Gippy Grewal',
    album: 'Flower',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2019,
  });

  const huthiyarGippy = makeTrack({
    id: 'saavn:huthiyar',
    title: 'Huthiyar',
    artist: 'Gippy Grewal',
    primaryArtist: 'Gippy Grewal',
    album: 'Huthiyar',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2019,
  });

  const qismat = makeTrack({
    id: 'saavn:qismat',
    title: 'Qismat',
    artist: 'Ammy Virk, B Praak',
    primaryArtist: 'Ammy Virk',
    musicDirectors: ['B Praak'],
    album: 'Qismat',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2018,
  });

  const mannBharrya = makeTrack({
    id: 'saavn:mann-bharrya',
    title: 'Mann Bharrya',
    artist: 'B Praak, Jaani',
    primaryArtist: 'B Praak',
    album: 'Mann Bharrya',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2019,
  });

  const waalian = makeTrack({
    id: 'saavn:waalian',
    title: 'Waalian',
    artist: 'Harnoor',
    primaryArtist: 'Harnoor',
    album: 'Waalian',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2020,
  });

  assert.equal(extractTrackVibeProfile(titliaan).vibeBucket, 'ROMANTIC_SAD');
  assert.equal(extractTrackVibeProfile(luxuryCheema).vibeBucket, 'HIP_HOP_AGGRESSIVE');
  assert.equal(extractTrackVibeProfile(carNachdi).vibeBucket, 'DANCE_PARTY');
  assert.equal(extractTrackVibeProfile(huthiyarGippy).vibeBucket, 'HIP_HOP_AGGRESSIVE');

  assert.equal(scoreVibeSimilarity(titliaan, luxuryCheema).hardBlocked, true);
  assert.equal(scoreVibeSimilarity(titliaan, carNachdi).hardBlocked, true);
  assert.equal(scoreVibeSimilarity(titliaan, flowerGippy).hardBlocked, true);
  assert.equal(scoreVibeSimilarity(titliaan, huthiyarGippy).hardBlocked, true);

  const radio = generateRadio({
    seedTrack: titliaan,
    candidates: [
      { track: luxuryCheema, sourceType: 'saavn-reco' },
      { track: carNachdi, sourceType: 'style-mood-catalog' },
      { track: flowerGippy, sourceType: 'style-mood-catalog' },
      { track: huthiyarGippy, sourceType: 'style-mood-catalog' },
      { track: qismat, sourceType: 'related-artist' },
      { track: mannBharrya, sourceType: 'related-artist' },
      { track: waalian, sourceType: 'related-artist' },
    ],
  });

  const ids = radio.recommendations.map((t) => t.id);
  assert.equal(ids.includes(luxuryCheema.id), false);
  assert.equal(ids.includes(carNachdi.id), false);
  assert.equal(ids.includes(flowerGippy.id), false);
  assert.equal(ids.includes(huthiyarGippy.id), false);
  assert.equal(ids.length, 3);
});

test('Modern Punjabi Hip-Hop (CEO by Cheema Y & Gur Sidhu, 2026): Excludes outdated pop/sad hits (Yaarr Ni Milyaa 2017, Bijlee Bijlee 2021), boosts ±2yr producer/scene peers, and enforces 2–3 song artist cooldown', () => {
  const ceo = makeTrack({
    id: 'saavn:WgONNEDE',
    title: 'CEO',
    artist: 'Cheema Y, Gur Sidhu',
    primaryArtist: 'Cheema Y',
    featuredArtists: ['Gur Sidhu'],
    musicDirectors: ['Gur Sidhu'],
    album: 'Bermuda Triangle',
    genre: 'Punjabi',
    mood: 'Punjabi Hit',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2026,
  });

  const yaarrNiMilyaa2017 = makeTrack({
    id: 'saavn:yaarr-ni-milyaa',
    title: 'Yaarr Ni Milyaa',
    artist: 'Harrdy Sandhu, B Praak',
    primaryArtist: 'Harrdy Sandhu',
    musicDirectors: ['B Praak'],
    album: 'Yaarr Ni Milyaa',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2017,
  });

  const bijlee2021 = makeTrack({
    id: 'saavn:bijlee-bijlee',
    title: 'Bijlee Bijlee',
    artist: 'Harrdy Sandhu, B Praak',
    primaryArtist: 'Harrdy Sandhu',
    musicDirectors: ['B Praak'],
    album: 'Bijlee Bijlee',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2021,
  });

  const gurSidhu2025 = makeTrack({
    id: 'saavn:jassa-gs-2025',
    title: 'Talja',
    artist: 'Jassa Dhillon, Gur Sidhu',
    primaryArtist: 'Jassa Dhillon',
    musicDirectors: ['Gur Sidhu'],
    album: 'Above All',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2025,
  });

  const navaan2025 = makeTrack({
    id: 'saavn:navaan-2025',
    title: 'Hood Ambience',
    artist: 'Navaan Sandhu, Wazir Patar',
    primaryArtist: 'Navaan Sandhu',
    musicDirectors: ['Wazir Patar'],
    album: 'House Navior',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2025,
  });

  const prem2025 = makeTrack({
    id: 'saavn:prem-2025',
    title: 'Old Skool',
    artist: 'Prem Dhillon',
    primaryArtist: 'Prem Dhillon',
    album: 'Old Skool',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2025,
  });

  const shubh2025 = makeTrack({
    id: 'saavn:shubh-2025',
    title: 'King Shit',
    artist: 'Shubh',
    primaryArtist: 'Shubh',
    album: 'Leo',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2025,
  });

  const karan2025 = makeTrack({
    id: 'saavn:karan-2025',
    title: 'Winning Speech',
    artist: 'Karan Aujla, MXRCI',
    primaryArtist: 'Karan Aujla',
    musicDirectors: ['MXRCI'],
    album: 'Winning Speech',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2025,
  });

  const cheema2 = makeTrack({
    id: 'saavn:cheema-luxury',
    title: 'Luxury',
    artist: 'Cheema Y, Gur Sidhu',
    primaryArtist: 'Cheema Y',
    musicDirectors: ['Gur Sidhu'],
    album: 'Area 51',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2026,
  });

  const cheema3 = makeTrack({
    id: 'saavn:cheema-jackpot',
    title: 'Jackpot',
    artist: 'Cheema Y, Gur Sidhu',
    primaryArtist: 'Cheema Y',
    musicDirectors: ['Gur Sidhu'],
    album: 'Bermuda Triangle',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2026,
  });

  const arjan2025 = makeTrack({
    id: 'saavn:arjan-2025',
    title: 'Chobbar',
    artist: 'Arjan Dhillon, MXRCI',
    primaryArtist: 'Arjan Dhillon',
    musicDirectors: ['MXRCI'],
    album: 'Chobbar',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2025,
  });

  const sukha2025 = makeTrack({
    id: 'saavn:sukha-2025',
    title: '8 Asle',
    artist: 'Sukha, Gurlez Akhtar',
    primaryArtist: 'Sukha',
    album: 'Undisputed',
    genre: 'Punjabi',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2025,
  });

  assert.equal(extractTrackVibeProfile(ceo).vibeBucket, 'HIP_HOP_AGGRESSIVE');
  assert.equal(scoreVibeSimilarity(ceo, yaarrNiMilyaa2017).hardBlocked, true);
  assert.equal(scoreVibeSimilarity(ceo, bijlee2021).hardBlocked, true);

  const radio = generateRadio({
    seedTrack: ceo,
    candidates: [
      { track: yaarrNiMilyaa2017, sourceType: 'style-mood-catalog' },
      { track: bijlee2021, sourceType: 'style-mood-catalog' },
      { track: cheema2, sourceType: 'saavn-reco' },
      { track: cheema3, sourceType: 'saavn-reco' },
      { track: gurSidhu2025, sourceType: 'collaborator-artist' },
      { track: navaan2025, sourceType: 'related-artist' },
      { track: prem2025, sourceType: 'related-artist' },
      { track: shubh2025, sourceType: 'related-artist' },
      { track: karan2025, sourceType: 'related-artist' },
      { track: arjan2025, sourceType: 'related-artist' },
      { track: sukha2025, sourceType: 'related-artist' },
    ],
    queueSize: 9,
  });

  const ids = radio.recommendations.map((t) => t.id);
  assert.equal(ids.includes(yaarrNiMilyaa2017.id), false);
  assert.equal(ids.includes(bijlee2021.id), false);
  assert.ok(ids.length >= 8);

  // Strict artist cooldown: no two consecutive tracks share the same primary artist,
  // and repeated Cheema Y tracks have at least a 2-song gap!
  const primaries = radio.recommendations.map((t) => t.primaryArtist || t.artist);
  assert.notEqual(primaries[0], 'Cheema Y', 'First autoplay song should not repeat seed primary artist when peers exist');
  for (let i = 1; i < primaries.length; i++) {
    assert.notEqual(primaries[i], primaries[i - 1], `Consecutive artist ${primaries[i]} found at ${i - 1}, ${i}`);
  }
  const cheemaIndices = primaries
    .map((p, idx) => (p === 'Cheema Y' ? idx : -1))
    .filter((idx) => idx >= 0);
  if (cheemaIndices.length >= 2) {
    assert.ok(
      cheemaIndices[1] - cheemaIndices[0] >= 3,
      `Expected >= 2 songs between Cheema Y appearances, got indices ${cheemaIndices.join(', ')}`
    );
  }
});

test('Strict Artist Cooldown, Era Proximity & Vibe-Change Detection: Spaces clustered artists by 2–3 songs, detects bucket shifts, and boosts ±2yr tracks', () => {
  const clustered = [
    makeTrack({ id: 'saavn:g1', title: 'Car Nachdi', artist: 'Gippy Grewal', primaryArtist: 'Gippy Grewal', language: 'punjabi', regionTag: 'punjabi' }),
    makeTrack({ id: 'saavn:g2', title: 'Flower', artist: 'Gippy Grewal', primaryArtist: 'Gippy Grewal', language: 'punjabi', regionTag: 'punjabi' }),
    makeTrack({ id: 'saavn:g3', title: 'Huthiyar', artist: 'Gippy Grewal', primaryArtist: 'Gippy Grewal', language: 'punjabi', regionTag: 'punjabi' }),
    makeTrack({ id: 'saavn:d1', title: 'Lover', artist: 'Diljit Dosanjh', primaryArtist: 'Diljit Dosanjh', language: 'punjabi', regionTag: 'punjabi' }),
    makeTrack({ id: 'saavn:a1', title: 'Excuses', artist: 'AP Dhillon', primaryArtist: 'AP Dhillon', language: 'punjabi', regionTag: 'punjabi' }),
    makeTrack({ id: 'saavn:h1', title: 'Bijlee Bijlee', artist: 'Harrdy Sandhu', primaryArtist: 'Harrdy Sandhu', language: 'punjabi', regionTag: 'punjabi' }),
    makeTrack({ id: 'saavn:r1', title: 'Lahore', artist: 'Guru Randhawa', primaryArtist: 'Guru Randhawa', language: 'punjabi', regionTag: 'punjabi' }),
  ];

  const spaced = enforceArtistCooldownOrder(clustered, [], 3);
  const gippyPositions = spaced
    .map((t, idx) => (t.primaryArtist === 'Gippy Grewal' ? idx : -1))
    .filter((idx) => idx >= 0);

  assert.equal(spaced.length, clustered.length);
  for (let i = 1; i < spaced.length; i++) {
    assert.notEqual(spaced[i].primaryArtist, spaced[i - 1].primaryArtist);
  }
  assert.ok(
    gippyPositions[1] - gippyPositions[0] >= 3,
    `Expected >= 2 songs between repeated Gippy Grewal tracks, got positions ${gippyPositions.join(', ')}`
  );

  // Vibe bucket shift detection
  const hipHopSeed = makeTrack({
    id: 'saavn:ceo-shift',
    title: 'CEO',
    artist: 'Cheema Y, Gur Sidhu',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2026,
  });
  const romanticSeed = makeTrack({
    id: 'saavn:titliaan-shift',
    title: 'Titliaan',
    artist: 'Afsana Khan, Harrdy Sandhu',
    language: 'punjabi',
    regionTag: 'punjabi',
    releaseYear: 2020,
  });
  assert.equal(hasVibeBucketChanged(hipHopSeed, romanticSeed), true);

  // Era proximity scoring (±2yr boost vs 5+yr unrelated penalty, with exact-producer exemption)
  const freshPeer = makeTrack({ id: 'saavn:ep-2025', title: 'King Shit', artist: 'Shubh', releaseYear: 2025, language: 'punjabi' });
  const staleUnrelated = makeTrack({ id: 'saavn:ep-2017', title: 'Old Track', artist: 'Other Singer', releaseYear: 2017, language: 'punjabi' });
  const olderSameProducer = makeTrack({ id: 'saavn:ep-2020-gs', title: '8 Parche', artist: 'Baani Sandhu, Gur Sidhu', musicDirectors: ['Gur Sidhu'], releaseYear: 2020, language: 'punjabi' });

  const freshEra = computeEraProximityScore(hipHopSeed, freshPeer);
  const staleEra = computeEraProximityScore(hipHopSeed, staleUnrelated);
  const sameProdEra = computeEraProximityScore(hipHopSeed, olderSameProducer);

  assert.ok(freshEra.score >= 94);
  assert.ok(staleEra.score <= 20);
  assert.equal(staleEra.isStaleLegacyMismatch, true);
  assert.ok(sameProdEra.score >= 70);
  assert.equal(sameProdEra.isStaleLegacyMismatch, false);
});

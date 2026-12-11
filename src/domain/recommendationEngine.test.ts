import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_TRACKS, Track } from './musicLogic';
import { generateRadio } from './radioEngine';
import {
  CollaborativeCoOccurrenceStore,
  RecommendationEvaluationTracker,
  createDynamicUserTasteProfile,
  createNormalizedTrackFingerprint,
  deserializeDynamicTasteProfile,
  evaluateListeningEngagement,
  generatePersonalizedHomeSections,
  getUserProfileConfidence,
  rankAndDiversifyCandidates,
  recordListeningBehaviorEvent,
  scoreCandidateTrackHybrid,
  serializeDynamicTasteProfile,
  toRadioUserTasteProfile,
} from './recommendationEngine';

function makeTrack(overrides: Partial<Track> & { id: string; title: string; artist: string }): Track {
  const base = INITIAL_TRACKS[0];
  return {
    ...base,
    ...overrides,
    providerId: overrides.origin || 'saavn',
    providerTrackId: overrides.id,
    origin: overrides.origin || 'saavn',
    streamAvailable: overrides.streamAvailable ?? true,
    streamUrl: overrides.streamUrl ?? `https://aac.saavncdn.com/test/${overrides.id}.mp4`,
  };
}

const TEST_CATALOG: Track[] = [
  // Punjabi Romantic & Melodic
  makeTrack({
    id: 'saavn:softly-01',
    title: 'Softly',
    artist: 'Karan Aujla, Ikky',
    album: 'Making Memories',
    genre: 'Punjabi Pop',
    language: 'punjabi',
    durationSeconds: 155,
    playCount: 45_000_000,
    releaseYear: 2023,
  }),
  makeTrack({
    id: 'saavn:with-you-01',
    title: 'With You',
    artist: 'AP Dhillon',
    album: 'With You',
    genre: 'Punjabi Pop',
    language: 'punjabi',
    durationSeconds: 154,
    playCount: 38_000_000,
    releaseYear: 2023,
  }),
  makeTrack({
    id: 'saavn:lover-01',
    title: 'Lover',
    artist: 'Diljit Dosanjh',
    album: 'MoonChild Era',
    genre: 'Punjabi Pop',
    language: 'punjabi',
    durationSeconds: 190,
    playCount: 52_000_000,
    releaseYear: 2021,
  }),
  makeTrack({
    id: 'saavn:kinoo-01',
    title: 'Kina Chir',
    artist: 'PropheC',
    album: 'Future',
    genre: 'Punjabi Romantic',
    language: 'punjabi',
    durationSeconds: 205,
    playCount: 25_000_000,
    releaseYear: 2020,
  }),
  makeTrack({
    id: 'saavn:dildarian-01',
    title: 'Dildarian',
    artist: 'Amrinder Gill',
    album: 'Judaa',
    genre: 'Punjabi Romantic',
    language: 'punjabi',
    durationSeconds: 220,
    playCount: 19_000_000,
    releaseYear: 2021,
  }),
  makeTrack({
    id: 'saavn:wishes-01',
    title: 'Wishes',
    artist: 'Talwiinder, Hasan Raheem',
    album: 'Wishes',
    genre: 'Punjabi Chill',
    language: 'punjabi',
    durationSeconds: 210,
    playCount: 28_000_000,
    releaseYear: 2024,
  }),
  // Hindi Romantic / Indie
  makeTrack({
    id: 'saavn:kesariya-01',
    title: 'Kesariya',
    artist: 'Arijit Singh, Pritam',
    album: 'Brahmastra',
    genre: 'Bollywood Romantic',
    language: 'hindi',
    durationSeconds: 268,
    playCount: 80_000_000,
    releaseYear: 2022,
  }),
  makeTrack({
    id: 'saavn:apna-bana-le-01',
    title: 'Apna Bana Le',
    artist: 'Arijit Singh, Sachin-Jigar',
    album: 'Bhediya',
    genre: 'Bollywood Romantic',
    language: 'hindi',
    durationSeconds: 261,
    playCount: 65_000_000,
    releaseYear: 2022,
  }),
  makeTrack({
    id: 'saavn:husn-01',
    title: 'Husn',
    artist: 'Anuv Jain',
    album: 'Husn',
    genre: 'Hindi Indie Acoustic',
    language: 'hindi',
    durationSeconds: 218,
    playCount: 40_000_000,
    releaseYear: 2023,
  }),
  // Global Rock Anthemic
  makeTrack({
    id: 'saavn:believer-01',
    title: 'Believer',
    artist: 'Imagine Dragons',
    album: 'Evolve',
    genre: 'Rock',
    language: 'english',
    durationSeconds: 204,
    playCount: 95_000_000,
    releaseYear: 2017,
  }),
  makeTrack({
    id: 'saavn:numb-01',
    title: 'Numb',
    artist: 'Linkin Park',
    album: 'Meteora',
    genre: 'Rock',
    language: 'english',
    durationSeconds: 187,
    playCount: 90_000_000,
    releaseYear: 2003,
  }),
  makeTrack({
    id: 'saavn:yellow-01',
    title: 'Yellow',
    artist: 'Coldplay',
    album: 'Parachutes',
    genre: 'Rock',
    language: 'english',
    durationSeconds: 266,
    playCount: 75_000_000,
    releaseYear: 2000,
  }),
  makeTrack({
    id: 'saavn:counting-stars-01',
    title: 'Counting Stars',
    artist: 'OneRepublic',
    album: 'Native',
    genre: 'Rock Pop',
    language: 'english',
    durationSeconds: 257,
    playCount: 82_000_000,
    releaseYear: 2013,
  }),
  // Unrelated South Indian film song
  makeTrack({
    id: 'saavn:daavudi-01',
    title: 'Daavudi (From "Devara")',
    artist: 'Nakash Aziz, Anirudh Ravichander',
    album: 'Devara',
    genre: 'Telugu Film',
    language: 'telugu',
    durationSeconds: 210,
    playCount: 30_000_000,
    releaseYear: 2024,
  }),
];

test('Scenario 1: Punjabi Music Listener — ranks Punjabi romantic/pop songs and related artists high while excluding unrelated genres', () => {
  const profile = createDynamicUserTasteProfile('user-punjabi-1');
  const now = Date.now();

  // User repeatedly completes and favorites Punjabi romantic songs
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-1',
    eventType: 'song_completed',
    track: TEST_CATALOG[0], // Softly - Karan Aujla
    playbackDurationSec: 150,
    totalDurationSec: 155,
    source: 'recommendation',
    timestampMs: now - 300_000,
  });
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-1',
    eventType: 'favorite_added',
    track: TEST_CATALOG[0],
    timestampMs: now - 290_000,
  });
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-1',
    eventType: 'song_completed',
    track: TEST_CATALOG[3], // Kina Chir - PropheC
    playbackDurationSec: 195,
    totalDurationSec: 205,
    source: 'recommendation',
    timestampMs: now - 120_000,
  });

  const ranked = rankAndDiversifyCandidates(TEST_CATALOG, {
    mode: 'personalized_home',
    profile,
    limit: 6,
    nowMs: now,
  });

  assert.ok(ranked.length >= 4);
  // Top recommendations must be Punjabi romantic/melodic/pop tracks and related artists (AP Dhillon, Diljit Dosanjh, Amrinder Gill, Talwiinder)
  const top3Languages = ranked.slice(0, 3).map((r) => r.identity.language);
  assert.ok(top3Languages.every((l) => l === 'punjabi'));
  // Unrelated Telugu film song ("Daavudi") must be completely filtered out
  assert.equal(
    ranked.some((r) => r.track.id === 'saavn:daavudi-01'),
    false
  );
  // Explanations must be backed by real listening evidence
  assert.ok(
    ranked.some(
      (r) =>
        r.explanation.reasonType === 'favorite_artist' ||
        r.explanation.reasonType === 'related_artist' ||
        r.explanation.reasonType === 'similar_to_recent'
    )
  );
});

test('Scenario 2: Genre Exploration — Bollywood listener searches and plays Rock; session adapts to Rock while long-term Bollywood preference is preserved', () => {
  const profile = createDynamicUserTasteProfile('user-bollywood-explorer');
  const now = Date.now();

  // Long-term history: strong Bollywood romantic listener
  for (let i = 0; i < 4; i++) {
    recordListeningBehaviorEvent(profile, {
      sessionId: 'sess-hist',
      eventType: 'song_completed',
      track: TEST_CATALOG[6], // Kesariya - Arijit Singh
      playbackDurationSec: 255,
      totalDurationSec: 268,
      source: 'playlist',
      timestampMs: now - (i + 2) * 3_600_000,
    });
    recordListeningBehaviorEvent(profile, {
      sessionId: 'sess-hist',
      eventType: 'song_completed',
      track: TEST_CATALOG[7], // Apna Bana Le - Arijit Singh
      playbackDurationSec: 250,
      totalDurationSec: 261,
      source: 'playlist',
      timestampMs: now - (i + 2) * 3_500_000,
    });
  }

  // Now the user searches for and plays an English Rock song ("Believer" by Imagine Dragons)
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-current',
    eventType: 'played_from_search',
    track: TEST_CATALOG[9], // Believer - Imagine Dragons
    playbackDurationSec: 195,
    totalDurationSec: 204,
    source: 'search',
    timestampMs: now - 10_000,
  });

  // 1. In search_intent / autoplay mode anchored to the searched Rock song, related Rock songs ("Numb", "Yellow", "Counting Stars") rank at the top
  const sessionRecs = rankAndDiversifyCandidates(TEST_CATALOG, {
    mode: 'search_intent',
    profile,
    seedTrack: TEST_CATALOG[9],
    limit: 4,
    nowMs: now,
  });

  assert.equal(sessionRecs[0].identity.subgenre, 'global-rock-anthemic');
  assert.ok(
    ['Linkin Park', 'Coldplay', 'OneRepublic'].includes(sessionRecs[0].identity.primaryArtist)
  );

  // 2. Meanwhile, the user's long-term Hindi romantic affinity is NOT erased by a single search
  const hindiBalladAffinity = profile.genreAffinities.get('hindi-romantic-ballad');
  const rockAffinity = profile.genreAffinities.get('global-rock-anthemic');
  assert.ok(hindiBalladAffinity && hindiBalladAffinity.affinityScore > (rockAffinity?.affinityScore || 0));
});

test('Scenario 3: Repeated Skipping — 1 skip applies a mild penalty, repeated skips lower ranking significantly, and explicit favorites are protected', () => {
  const profile = createDynamicUserTasteProfile('user-skipper');
  const now = Date.now();
  const targetTrack = TEST_CATALOG[9]; // Believer - Imagine Dragons

  const baseScore = scoreCandidateTrackHybrid(targetTrack, {
    mode: 'personalized_home',
    profile,
    nowMs: now,
  }).score0to100;

  // 1 fast skip (< 15s) -> mild penalty, does NOT permanently suppress artist
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-skip',
    eventType: 'song_skipped',
    track: targetTrack,
    playbackDurationSec: 6,
    totalDurationSec: 204,
    isManualSkip: true,
    timestampMs: now - 30_000,
  });

  const afterOneSkip = scoreCandidateTrackHybrid(targetTrack, {
    mode: 'personalized_home',
    profile,
    nowMs: now + 1000,
  }).score0to100;

  assert.ok(afterOneSkip < baseScore, '1 skip should reduce score');
  assert.ok(afterOneSkip >= baseScore - 22, '1 skip should not annihilate score');

  // 2 more fast skips on the same artist -> stronger negative penalty
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-skip',
    eventType: 'song_skipped',
    track: targetTrack,
    playbackDurationSec: 5,
    totalDurationSec: 204,
    isManualSkip: true,
    timestampMs: now - 15_000,
  });
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-skip',
    eventType: 'song_skipped',
    track: targetTrack,
    playbackDurationSec: 4,
    totalDurationSec: 204,
    isManualSkip: true,
    timestampMs: now - 5_000,
  });

  const afterThreeSkips = scoreCandidateTrackHybrid(targetTrack, {
    mode: 'personalized_home',
    profile,
    nowMs: now + 2000,
  }).score0to100;

  assert.ok(afterThreeSkips < afterOneSkip - 25, 'Repeated skips must significantly lower ranking');

  // Explicit favorite overrides skip penalty
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-skip',
    eventType: 'favorite_added',
    track: targetTrack,
    timestampMs: now + 3000,
  });
  const afterFavorite = scoreCandidateTrackHybrid(targetTrack, {
    mode: 'personalized_home',
    profile,
    nowMs: now + 4000,
  }).score0to100;
  assert.ok(afterFavorite > afterThreeSkips + 30, 'Explicit favorite should restore positive ranking');
});

test('Scenario 4: Strong Favorite — repeated listening + favorite boosts similar tracks and related artists while preventing endless autoplay repetition of the same song', () => {
  const profile = createDynamicUserTasteProfile('user-fav');
  const now = Date.now();
  const favTrack = TEST_CATALOG[0]; // Softly - Karan Aujla

  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-fav',
    eventType: 'song_completed',
    track: favTrack,
    playbackDurationSec: 155,
    totalDurationSec: 155,
    timestampMs: now - 60_000,
  });
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-fav',
    eventType: 'song_replayed',
    track: favTrack,
    playbackDurationSec: 155,
    totalDurationSec: 155,
    isReplay: true,
    timestampMs: now - 30_000,
  });
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-fav',
    eventType: 'favorite_added',
    track: favTrack,
    timestampMs: now - 10_000,
  });

  // In autoplay_next with favTrack as the current song, favTrack itself is excluded and related artists (AP Dhillon, Diljit Dosanjh, Talwiinder) are promoted
  const autoplayRecs = rankAndDiversifyCandidates(TEST_CATALOG, {
    mode: 'autoplay_next',
    profile,
    seedTrack: favTrack,
    currentQueue: [favTrack],
    limit: 5,
    nowMs: now,
  });

  assert.equal(
    autoplayRecs.some((r) => r.track.id === favTrack.id),
    false,
    'Autoplay must not endlessly repeat the currently playing favorite song'
  );
  assert.ok(autoplayRecs[0].identity.language === 'punjabi');
});

test('Scenario 5: Song Radio — stays strongly anchored to the seed song while using user taste as a tie-breaker without genre drift', () => {
  const profile = createDynamicUserTasteProfile('user-diverse');
  const now = Date.now();

  // User also listens to English Rock at other times
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-rock',
    eventType: 'song_completed',
    track: TEST_CATALOG[9], // Believer
    playbackDurationSec: 200,
    totalDurationSec: 204,
    timestampMs: now - 3600_000,
  });

  // User starts Song Radio from a Punjabi romantic song ("Softly" by Karan Aujla)
  const radioOutput = generateRadio({
    seedTrack: TEST_CATALOG[0],
    candidates: TEST_CATALOG.map((t) => ({ track: t, sourceType: 'saavn-reco' })),
    userTasteProfile: toRadioUserTasteProfile(profile),
    queueSize: 5,
  });

  assert.ok(radioOutput.recommendations.length >= 3);
  // Every track in the Punjabi Song Radio must be Punjabi/compatible style — English Rock ("Believer", "Numb") must NOT drift in
  for (const rec of radioOutput.recommendations) {
    assert.notEqual(rec.id, 'saavn:believer-01');
    assert.notEqual(rec.id, 'saavn:numb-01');
    assert.notEqual(rec.id, 'saavn:daavudi-01');
  }
});

test('Scenario 6: Queue Repetition — avoids upcoming duplicates, penalizes recently played tracks, and enforces artist diversity', () => {
  const profile = createDynamicUserTasteProfile('user-long-session');
  const now = Date.now();

  // Recently played Softly and With You
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-q',
    eventType: 'song_started',
    track: TEST_CATALOG[0],
    timestampMs: now - 20_000,
  });
  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-q',
    eventType: 'song_started',
    track: TEST_CATALOG[1],
    timestampMs: now - 10_000,
  });

  // Include duplicate clones in candidate pool
  const cloneOfLover = makeTrack({
    id: 'saavn:lover-clone-99',
    title: 'Lover (Official Audio)',
    artist: 'Diljit Dosanjh',
    album: 'MoonChild Era',
    language: 'punjabi',
    durationSeconds: 190,
  });

  const recs = rankAndDiversifyCandidates([...TEST_CATALOG, cloneOfLover], {
    mode: 'autoplay_next',
    profile,
    currentQueue: [TEST_CATALOG[0]],
    excludeTrackIds: new Set([TEST_CATALOG[0].id]),
    limit: 6,
    maxPerArtist: 1,
    nowMs: now,
  });

  // 1. Currently playing track is excluded
  assert.equal(
    recs.some((r) => r.track.id === TEST_CATALOG[0].id),
    false
  );
  // 2. Duplicate recording of "Lover" appears at most once
  const loverMatches = recs.filter((r) => r.track.title.toLowerCase().includes('lover'));
  assert.ok(loverMatches.length <= 1);
  // 3. Recently played "With You" receives a repetition penalty compared to unplayed Punjabi peers
  const withYouEntry = recs.find((r) => r.track.id === 'saavn:with-you-01');
  if (withYouEntry) {
    assert.ok(withYouEntry.breakdown.repetitionPenalty > 0);
  }
});

test('Scenario 7: New User Cold Start — works with empty history, never fabricates personal listening explanations, and scales confidence progressively', () => {
  const coldProfile = createDynamicUserTasteProfile('new-user-0');
  assert.equal(getUserProfileConfidence(coldProfile), 0);

  const { primaryRecommended, shelves } = generatePersonalizedHomeSections(
    TEST_CATALOG,
    coldProfile
  );

  assert.ok(primaryRecommended.length >= 5, 'Cold-start Home screen must return playable recommendations');
  assert.equal(shelves.length, 0, 'Cold-start user must not see fabricated "Because You Listen To" shelves');
  for (const item of primaryRecommended) {
    assert.equal(
      item.explanation.label.toLowerCase().includes('because you listen'),
      false,
      'Must never claim "Because you listen to" for a new user with no history'
    );
  }
});

test('Scenario 8: Multiple Users Isolation — two users with different listening histories get distinct recommendations and isolated profiles', () => {
  const userA = createDynamicUserTasteProfile('user-A-punjabi');
  const userB = createDynamicUserTasteProfile('user-B-rock');
  const now = Date.now();

  // User A listens to Punjabi music
  recordListeningBehaviorEvent(userA, {
    sessionId: 's-a',
    eventType: 'song_completed',
    track: TEST_CATALOG[0], // Softly - Karan Aujla
    playbackDurationSec: 155,
    totalDurationSec: 155,
    timestampMs: now - 50_000,
  });
  recordListeningBehaviorEvent(userA, {
    sessionId: 's-a',
    eventType: 'favorite_added',
    track: TEST_CATALOG[1], // With You - AP Dhillon
    timestampMs: now - 40_000,
  });

  // User B listens to English Rock
  recordListeningBehaviorEvent(userB, {
    sessionId: 's-b',
    eventType: 'song_completed',
    track: TEST_CATALOG[9], // Believer - Imagine Dragons
    playbackDurationSec: 204,
    totalDurationSec: 204,
    timestampMs: now - 50_000,
  });
  recordListeningBehaviorEvent(userB, {
    sessionId: 's-b',
    eventType: 'favorite_added',
    track: TEST_CATALOG[10], // Numb - Linkin Park
    timestampMs: now - 40_000,
  });

  const recsA = rankAndDiversifyCandidates(TEST_CATALOG, {
    mode: 'personalized_home',
    profile: userA,
    limit: 3,
    nowMs: now,
  });
  const recsB = rankAndDiversifyCandidates(TEST_CATALOG, {
    mode: 'personalized_home',
    profile: userB,
    limit: 3,
    nowMs: now,
  });

  assert.notEqual(recsA[0].track.id, recsB[0].track.id);
  assert.equal(recsA[0].identity.language, 'punjabi');
  assert.equal(recsB[0].identity.language, 'english');

  // Verify serialization isolation: User B cannot deserialize User A's data
  const serializedA = serializeDynamicTasteProfile(userA);
  const hydratedIntoB = deserializeDynamicTasteProfile(serializedA, 'user-B-rock');
  assert.equal(hydratedIntoB.totalMeaningfulEvents, 0);
  assert.equal(hydratedIntoB.likedTrackIds.size, 0);
});

test('Scenario 9: Missing Metadata — a song with only title and artist participates cleanly without NaN or crashes', () => {
  const sparseTrack = makeTrack({
    id: 'saavn:sparse-01',
    title: 'Mystery Melody',
    artist: 'Independent Artist',
    album: '',
    genre: '',
    mood: '',
    language: undefined,
    bpm: undefined,
    energy: undefined,
    durationSeconds: 180,
  });

  const scored = scoreCandidateTrackHybrid(sparseTrack, {
    mode: 'personalized_home',
    profile: createDynamicUserTasteProfile('user-sparse'),
  });

  assert.ok(Number.isFinite(scored.score0to100));
  assert.ok(scored.score0to100 >= 0 && scored.score0to100 <= 100);
  assert.ok(scored.score0to1 >= 0 && scored.score0to1 <= 1);
  assert.ok(createNormalizedTrackFingerprint(sparseTrack).startsWith('fp:'));
});

test('Scenario 10: Provider Failure, Unplayable Candidates & Interrupted Streams — filters unplayable tracks and never penalizes network interruptions as skips', () => {
  const profile = createDynamicUserTasteProfile('user-net');
  const unplayableTrack = makeTrack({
    id: 'saavn:broken-01',
    title: 'Broken Stream',
    artist: 'Karan Aujla',
    streamAvailable: false,
    streamUrl: '',
  });

  // Network interruption at 8 seconds must be classified as 'interrupted_ignored' with 0 penalty
  const evalInterrupted = evaluateListeningEngagement({
    sessionId: 'sess-err',
    eventType: 'song_skipped',
    track: TEST_CATALOG[0],
    playbackDurationSec: 8,
    totalDurationSec: 155,
    isNetworkOrCrashInterruption: true,
  });
  assert.equal(evalInterrupted.classification, 'interrupted_ignored');
  assert.equal(evalInterrupted.engagementWeight, 0);

  recordListeningBehaviorEvent(profile, {
    sessionId: 'sess-err',
    eventType: 'song_skipped',
    track: TEST_CATALOG[0],
    playbackDurationSec: 8,
    totalDurationSec: 155,
    isNetworkOrCrashInterruption: true,
  });
  assert.equal(profile.fastSkipCounts.get(TEST_CATALOG[0].id) || 0, 0);

  // Unplayable candidate must never be recommended
  const ranked = rankAndDiversifyCandidates([unplayableTrack, ...TEST_CATALOG], {
    mode: 'personalized_home',
    profile,
    limit: 5,
  });
  assert.equal(
    ranked.some((r) => r.track.id === 'saavn:broken-01'),
    false
  );
});

test('Collaborative Filtering & Evaluation Metrics Tracker — computes CTR, completion rate, diversity, and duplicate rate accurately', () => {
  const collab = new CollaborativeCoOccurrenceStore();
  collab.recordPositiveSessionCoOccurrence([TEST_CATALOG[0], TEST_CATALOG[1], TEST_CATALOG[3]]);
  collab.recordPositiveSessionCoOccurrence([TEST_CATALOG[0], TEST_CATALOG[1], TEST_CATALOG[4]]);
  assert.equal(collab.hasSufficientCollaborativeEvidence(), true);

  const evaluator = new RecommendationEvaluationTracker();
  evaluator.recordImpressions(TEST_CATALOG.slice(0, 5), TEST_CATALOG[0]);

  const profile = createDynamicUserTasteProfile('eval-user');
  const evt = recordListeningBehaviorEvent(profile, {
    sessionId: 'eval-s',
    eventType: 'song_completed',
    track: TEST_CATALOG[1],
    playbackDurationSec: 150,
    totalDurationSec: 154,
    source: 'recommendation',
  });
  if (evt) evaluator.recordEvent(evt);

  const metrics = evaluator.computeMetrics(TEST_CATALOG.length);
  assert.equal(metrics.impressionsCount, 5);
  assert.equal(metrics.recommendedPlaysCount, 1);
  assert.equal(metrics.clickThroughRate, 0.2);
  assert.equal(metrics.completionRate, 1);
  assert.equal(metrics.duplicateRate, 0);
  assert.equal(metrics.playableRate, 1);
});

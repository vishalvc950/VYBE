import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_TRACKS, Track } from './musicLogic';
import {
  AUTOPLAY_BATCH_SIZE,
  AUTOPLAY_REPLENISH_THRESHOLD,
  addTrackToManualQueue,
  advanceTwoTierQueue,
  appendAutoplayRecommendations,
  clearManualQueueOnly,
  createTwoTierQueueState,
  getRemainingUnplayedCount,
  moveTrackInTwoTierQueue,
  playNextInManualQueue,
  removeTrackFromTier,
  rerankAutoplayQueueWithSessionSignals,
  selectTrackFromTier,
  shouldReplenishAutoplay,
  stepBackTwoTierQueue,
} from './twoTierQueue';
import {
  createDynamicUserTasteProfile,
  recordListeningBehaviorEvent,
} from './recommendationEngine';

function makeTrack(
  id: string,
  title: string,
  artist: string,
  genre = 'Punjabi',
  mood = 'Upbeat'
): Track {
  return {
    ...INITIAL_TRACKS[0],
    id,
    providerTrackId: id,
    title,
    artist,
    artistId: `artist:${artist.toLowerCase()}`,
    album: `${title} - Single`,
    genre,
    mood,
  };
}

test('Two-Tier Priority: Add to Queue and Play Next play before Autoplay without wiping Autoplay list', () => {
  const nowPlaying = makeTrack('t-now', 'Tauba Tauba', 'Karan Aujla');
  const auto1 = makeTrack('t-a1', 'Cheques', 'Shubh');
  const auto2 = makeTrack('t-a2', 'Excuses', 'AP Dhillon');
  const manualFirst = makeTrack('t-m1', 'Wishes', 'Talwiinder');
  const manualSecond = makeTrack('t-m2', 'Softly', 'Karan Aujla');
  const playNextTrack = makeTrack('t-pn', '295', 'Sidhu Moose Wala');

  let state = createTwoTierQueueState([nowPlaying, auto1, auto2], 'Radio', true);
  assert.equal(state.autoplayQueue.length, 2);
  assert.equal(state.manualQueue.length, 0);

  // Add two tracks to manual queue
  state = addTrackToManualQueue(state, manualFirst).state;
  state = addTrackToManualQueue(state, manualSecond).state;
  assert.deepEqual(
    state.manualQueue.map((t) => t.id),
    ['t-m1', 't-m2']
  );
  // Autoplay queue remains completely intact!
  assert.deepEqual(
    state.autoplayQueue.map((t) => t.id),
    ['t-a1', 't-a2']
  );

  // Play Next inserts at index 0 of manualQueue without wiping manualQueue or autoplayQueue
  state = playNextInManualQueue(state, playNextTrack);
  assert.deepEqual(
    state.manualQueue.map((t) => t.id),
    ['t-pn', 't-m1', 't-m2']
  );
  assert.deepEqual(
    state.autoplayQueue.map((t) => t.id),
    ['t-a1', 't-a2']
  );

  // Advancing consumes Play Next -> Add to Queue 1 -> Add to Queue 2 -> Autoplay 1 -> Autoplay 2
  const expectedOrder = ['t-pn', 't-m1', 't-m2', 't-a1', 't-a2'];
  for (const expectedId of expectedOrder) {
    const res = advanceTwoTierQueue(state, {
      manualAdvance: false,
      repeatMode: 'off',
      shuffle: true, // Even with shuffle ON, manual queue preserves exact priority order!
      autoplayEnabled: true,
    });
    assert.equal(res.advanced, true);
    assert.equal(res.state.currentTrack?.id, expectedId);
    state = res.state;
  }
});

test('Autoplay Replenishment: Triggers when single track plays or remaining unplayed < 3 and appends 10–15 unique tracks', () => {
  const single = makeTrack('t-single', 'Winning Speech', 'Karan Aujla');
  let state = createTwoTierQueueState([single], 'Search', true);

  assert.equal(getRemainingUnplayedCount(state), 0);
  assert.equal(shouldReplenishAutoplay(state, true), true);
  assert.equal(shouldReplenishAutoplay(state, false), false);

  // Build 15 candidate tracks including 1 duplicate of currentTrack and 1 already played in session
  const playedKeys = new Set<string>(['t-played-already']);
  const candidates: Track[] = [
    single, // duplicate of currentTrack
    makeTrack('t-played-already', 'Old Song', 'Old Artist'),
    ...Array.from({ length: 15 }, (_, i) =>
      makeTrack(`t-rec-${i}`, `Recommended ${i}`, `Artist ${i}`)
    ),
  ];

  const { state: replenished, addedTracks } = appendAutoplayRecommendations(
    state,
    candidates,
    playedKeys,
    AUTOPLAY_BATCH_SIZE
  );
  assert.equal(addedTracks.length, AUTOPLAY_BATCH_SIZE);
  assert.ok(addedTracks.length >= 10 && addedTracks.length <= 15);
  assert.equal(replenished.autoplayQueue.some((t) => t.id === 't-played-already'), false);
  assert.equal(replenished.autoplayQueue.some((t) => t.id === single.id), false);
  assert.equal(shouldReplenishAutoplay(replenished, true, AUTOPLAY_REPLENISH_THRESHOLD), false);

  // When autoplay is disabled, reaching the end stops cleanly without consuming autoplayQueue
  const manualOnly = createTwoTierQueueState([single], 'Search', true);
  const withAuto = appendAutoplayRecommendations(manualOnly, candidates, playedKeys, 12).state;
  const blocked = advanceTwoTierQueue(withAuto, {
    manualAdvance: false,
    repeatMode: 'off',
    shuffle: false,
    autoplayEnabled: false,
    isRadioMode: false,
  });
  assert.equal(blocked.advanced, false);
});

test('Drag-to-reorder, swipe-to-remove, cross-tier move, clear manual queue, and step-back preserve invariants', () => {
  const cur = makeTrack('t-0', 'Current', 'Karan Aujla');
  const m1 = makeTrack('t-m1', 'Manual 1', 'Shubh');
  const m2 = makeTrack('t-m2', 'Manual 2', 'AP Dhillon');
  const a1 = makeTrack('t-a1', 'Auto 1', 'Diljit Dosanjh');
  const a2 = makeTrack('t-a2', 'Auto 2', 'Talwiinder');

  let state = createTwoTierQueueState([cur, a1, a2], 'Autoplay', true);
  state = addTrackToManualQueue(state, m1).state;
  state = addTrackToManualQueue(state, m2).state;

  // Reorder within manualQueue
  state = moveTrackInTwoTierQueue(state, 'manual', 0, 'manual', 1);
  assert.deepEqual(state.manualQueue.map((t) => t.id), ['t-m2', 't-m1']);

  // Promote an autoplay track into manual queue via cross-tier drag
  state = moveTrackInTwoTierQueue(state, 'autoplay', 1, 'manual', 0);
  assert.deepEqual(state.manualQueue.map((t) => t.id), ['t-a2', 't-m2', 't-m1']);
  assert.deepEqual(state.autoplayQueue.map((t) => t.id), ['t-a1']);

  // Swipe-to-remove an item from manualQueue
  state = removeTrackFromTier(state, 'manual', 1);
  assert.deepEqual(state.manualQueue.map((t) => t.id), ['t-a2', 't-m1']);

  // Jump to autoplay item keeps manualQueue intact
  const jumped = selectTrackFromTier(state, 'autoplay', 0);
  assert.equal(jumped.currentTrack?.id, 't-a1');
  assert.deepEqual(jumped.manualQueue.map((t) => t.id), ['t-a2', 't-m1']);

  // Step back returns to previous track
  const backed = stepBackTwoTierQueue(jumped);
  assert.equal(backed.steppedBack, true);
  assert.equal(backed.state.currentTrack?.id, 't-0');

  // Clear manual queue only preserves autoplay queue
  const clearedManual = clearManualQueueOnly(state);
  assert.equal(clearedManual.manualQueue.length, 0);
  assert.deepEqual(clearedManual.autoplayQueue.map((t) => t.id), ['t-a1']);
});

test('Session Signals: Early skips (15–30s) deprioritize artist in Autoplay while completions/replays boost similar tracks', () => {
  const seed = makeTrack('t-seed', 'Softly', 'Karan Aujla', 'Punjabi', 'Romantic');
  const skippedArtistTrack1 = makeTrack('t-sk1', 'Skip Track 1', 'SkipArtist', 'Punjabi', 'Upbeat');
  const skippedArtistTrack2 = makeTrack('t-sk2', 'Skip Track 2', 'SkipArtist', 'Punjabi', 'Upbeat');
  const skippedArtistUpcoming = makeTrack('t-sk3', 'Skip Upcoming', 'SkipArtist', 'Punjabi', 'Upbeat');
  const boostedArtistTrack = makeTrack('t-bo1', 'Loved Track', 'AP Dhillon', 'Punjabi', 'Romantic');
  const boostedArtistUpcoming = makeTrack('t-bo2', 'With You', 'AP Dhillon', 'Punjabi', 'Romantic');

  const profile = createDynamicUserTasteProfile('user-session-test');
  const now = Date.now();

  // User skips SkipArtist twice within 18 seconds
  recordListeningBehaviorEvent(profile, {
    sessionId: 's1',
    eventType: 'song_skipped',
    track: skippedArtistTrack1,
    playbackDurationSec: 18,
    totalDurationSec: 200,
    isManualSkip: true,
    timestampMs: now - 30000,
  });
  recordListeningBehaviorEvent(profile, {
    sessionId: 's1',
    eventType: 'song_skipped',
    track: skippedArtistTrack2,
    playbackDurationSec: 12,
    totalDurationSec: 200,
    isManualSkip: true,
    timestampMs: now - 20000,
  });

  // User completes & replays AP Dhillon
  recordListeningBehaviorEvent(profile, {
    sessionId: 's1',
    eventType: 'song_completed',
    track: boostedArtistTrack,
    playbackDurationSec: 195,
    totalDurationSec: 200,
    timestampMs: now - 10000,
  });
  recordListeningBehaviorEvent(profile, {
    sessionId: 's1',
    eventType: 'song_replayed',
    track: boostedArtistTrack,
    playbackDurationSec: 200,
    totalDurationSec: 200,
    isReplay: true,
    timestampMs: now - 5000,
  });

  const state = createTwoTierQueueState(
    [seed, skippedArtistUpcoming, boostedArtistUpcoming],
    'Autoplay',
    true
  );

  const reranked = rerankAutoplayQueueWithSessionSignals(state, seed, profile, now);
  assert.equal(reranked.autoplayQueue[0].id, boostedArtistUpcoming.id);
  assert.equal(reranked.autoplayQueue[1].id, skippedArtistUpcoming.id);
});

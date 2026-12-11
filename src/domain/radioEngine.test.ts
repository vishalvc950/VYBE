import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GENZ_RECOMMENDATION_SEEDS,
  INITIAL_TRACKS,
  Track,
  areSameSongTitle,
  deduplicateTracks,
  mapSaavnTrackToDomain,
  shuffleAndDiversifyGenZTracks,
} from './musicLogic';
import {
  UserTasteProfile,
  buildFocusedRadioQueries,
  computeMoodSimilarity,
  computeMusicalSimilarity,
  computeTempoAndEnergySimilarity,
   computeUserPreferenceScore,
  createEmptyTasteProfile,
  evaluateRadioBenchmarkMetrics,
  extractNormalizedTrackIdentity,
  filterRadioCandidate,
  generateRadio,
  getLatestRadioDiagnostics,
  getRecordingVariantType,
  isSameRecording,
} from './radioEngine';

function makeTrack(overrides: Partial<Track> & { id: string; title: string; artist: string }): Track {
  return {
    ...INITIAL_TRACKS[0],
    providerId: 'saavn',
    providerTrackId: overrides.id.replace(/^saavn:/, ''),
    origin: 'saavn',
    album: overrides.album ?? `${overrides.artist} Singles`,
    genre: overrides.genre ?? 'Punjabi',
    mood: overrides.mood ?? 'Punjabi Hit',
    regionTag: overrides.regionTag ?? 'punjabi',
    language: overrides.language !== undefined ? overrides.language : 'punjabi',
    durationSeconds: overrides.durationSeconds ?? 205,
    streamAvailable: overrides.streamAvailable ?? true,
    streamUrl:
      overrides.streamUrl !== undefined
        ? overrides.streamUrl
        : `https://aac.saavncdn.com/test/${overrides.id.replace(/[^a-z0-9]/gi, '_')}_320.mp4`,
    ...overrides,
  };
}

const SEED_HEADLINER: Track = makeTrack({
  id: 'saavn:uW4lde40',
  providerTrackId: 'uW4lde40',
  title: 'Headliner',
  artist: 'Navaan Sandhu, Haakam',
  primaryArtist: 'Navaan Sandhu',
  featuredArtists: ['Haakam'],
  album: 'Headliner',
  genre: 'Punjabi',
  language: 'punjabi',
  regionTag: 'punjabi',
  durationSeconds: 205,
});

// Test 1 — Seed-Track Exclusion
test('Test 1 — Seed-Track Exclusion: Song Radio never includes the exact seed recording in generated recommendations', () => {
  const exactCloneDiffId = makeTrack({
    id: 'audius:headliner-reupload',
    origin: 'audius',
    title: 'Headliner - Navaan Sandhu',
    artist: 'random_uploader',
    language: 'punjabi',
  });
  const peerTrack = makeTrack({
    id: 'saavn:hood-ambience',
    title: 'Hood Ambience',
    artist: 'Navaan Sandhu, Wazir Patar',
    language: 'punjabi',
  });

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    candidates: [
      { track: SEED_HEADLINER, sourceType: 'saavn-reco' },
      { track: exactCloneDiffId, sourceType: 'catalog-fallback' },
      { track: peerTrack, sourceType: 'saavn-reco' },
    ],
  });

  assert.equal(
    output.recommendations.some((t) => t.id === SEED_HEADLINER.id),
    false
  );
  assert.equal(
    output.recommendations.some((t) => t.id === exactCloneDiffId.id),
    false
  );
  assert.equal(output.recommendations.length, 1);
  assert.equal(output.recommendations[0].id, 'saavn:hood-ambience');
});

// Test 2 — Same Title, Different Artist
test('Test 2 — Same Title, Different Artist: two songs with the same title by different primary artists are NOT treated as identical', () => {
  const punjabiLover = makeTrack({
    id: 'saavn:lover-diljit',
    title: 'Lover',
    artist: 'Diljit Dosanjh',
    album: 'MoonChild Era',
    language: 'punjabi',
    regionTag: 'punjabi',
  });
  const globalLover = makeTrack({
    id: 'saavn:lover-taylor',
    title: 'Lover',
    artist: 'Taylor Swift',
    album: 'Lover',
    language: 'english',
    regionTag: 'global',
  });

  assert.equal(isSameRecording(punjabiLover, globalLover), false);
  assert.equal(areSameSongTitle(punjabiLover, globalLover), false);

  const deduped = deduplicateTracks([punjabiLover, globalLover], true);
  assert.equal(deduped.length, 2);
});

// Test 3 — Alternate Versions
test('Test 3 — Alternate Versions: live, remix, cover, and original studio recordings are distinguished and seed remixes are filtered', () => {
  const studioOriginal = makeTrack({
    id: 'saavn:tum-hi-ho-orig',
    title: 'Tum Hi Ho',
    artist: 'Arijit Singh',
    album: 'Aashiqui 2',
    language: 'hindi',
    regionTag: 'indian',
  });
  const liveVersion = makeTrack({
    id: 'saavn:tum-hi-ho-live',
    title: 'Tum Hi Ho (Live in Concert)',
    artist: 'Arijit Singh',
    album: 'Arijit Live',
    language: 'hindi',
    regionTag: 'indian',
  });
  const remixVersion = makeTrack({
    id: 'saavn:tum-hi-ho-remix',
    title: 'Tum Hi Ho (DJ Remix)',
    artist: 'Arijit Singh',
    album: 'Aashiqui Remix',
    language: 'hindi',
    regionTag: 'indian',
  });
  const coverVersion = makeTrack({
    id: 'saavn:tum-hi-ho-cover',
    title: 'Tum Hi Ho (Acoustic Cover)',
    artist: 'Indie Singer',
    album: 'Covers Vol 1',
    language: 'hindi',
    regionTag: 'indian',
  });

  assert.equal(getRecordingVariantType(studioOriginal.title, studioOriginal.album), 'original');
  assert.equal(getRecordingVariantType(liveVersion.title, liveVersion.album), 'live');
  assert.equal(getRecordingVariantType(remixVersion.title, remixVersion.album), 'remix');
  assert.equal(getRecordingVariantType(coverVersion.title, coverVersion.album), 'cover');

  assert.equal(isSameRecording(studioOriginal, liveVersion), false);
  assert.equal(isSameRecording(studioOriginal, remixVersion), false);

  const seedId = extractNormalizedTrackIdentity(studioOriginal);
  const filterRes = filterRadioCandidate(remixVersion, {
    seedTrack: studioOriginal,
    seedIdentity: seedId,
    currentQueue: [studioOriginal],
    sessionPlayedIds: new Set(),
    acceptedInBatch: [],
  });
  assert.equal(filterRes.passed, false);
  assert.equal(filterRes.reason, 'alternate_version_spam');
});

// Test 4 — Genre and Style Relevance (including user screenshot regression: Vera Level - U & Odiyamma)
test('Test 4 — Genre and Style Relevance: ranks Punjabi hip-hop peers high and rejects Tamil/Telugu movie songs ("Vera Level - U", "Odiyamma")', () => {
  const punjabiPeer1 = makeTrack({
    id: 'saavn:in-demand',
    title: 'In Demand',
    artist: 'Manni Sandhu, Navaan Sandhu',
    language: 'punjabi',
  });
  const punjabiPeer2 = makeTrack({
    id: 'saavn:52-bars',
    title: '52 Bars',
    artist: 'Karan Aujla, Ikky',
    language: 'punjabi',
  });
  const punjabiPeer3 = makeTrack({
    id: 'saavn:king-shit',
    title: 'King Shit',
    artist: 'Shubh',
    language: 'punjabi',
  });
  // Exact irrelevant tracks from the user's screenshot:
  const tamilTrack = makeTrack({
    id: 'saavn:vera-level-u',
    title: 'Vera Level - U (From "Ayogya")',
    artist: 'Deepak, Pooja Vaidyanath, S.S. Thaman, Rokesh',
    album: 'Ayogya',
    language: 'tamil',
    regionTag: 'indian',
  });
  const teluguTrack = makeTrack({
    id: 'saavn:odiyamma',
    title: 'Odiyamma (From "Hi Nanna")',
    artist: 'Dhruv Vikram, Shruti Haasan, Chinmayi Sripaada',
    album: 'Hi Nanna',
    language: 'telugu',
    regionTag: 'indian',
  });

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    candidates: [
      { track: tamilTrack, sourceType: 'catalog-fallback' },
      { track: teluguTrack, sourceType: 'catalog-fallback' },
      { track: punjabiPeer1, sourceType: 'saavn-reco' },
      { track: punjabiPeer2, sourceType: 'related-artist' },
      { track: punjabiPeer3, sourceType: 'related-artist' },
    ],
  });

  assert.equal(
    output.recommendations.some((t) => t.id === tamilTrack.id || t.id === teluguTrack.id),
    false,
    'Tamil and Telugu movie songs must be rejected from Punjabi Song Radio'
  );
  assert.equal(output.recommendations.length, 3);
  const tamilDiag = output.diagnostics.candidates.find((c) => c.candidateId === tamilTrack.id);
  assert.equal(tamilDiag?.decision, 'rejected');
  assert.equal(tamilDiag?.rejectionReason, 'incompatible_language_or_style');
});

// Test 5 — Mood Compatibility
test('Test 5 — Mood Compatibility: calm melancholic indie seed ranks compatible melancholic/peaceful tracks above aggressive party tracks', () => {
  const calmSeed = makeTrack({
    id: 'saavn:husn-anuv',
    title: 'Husn',
    artist: 'Anuv Jain',
    album: 'Husn',
    genre: 'Hindi Indie',
    language: 'hindi',
    regionTag: 'indian',
  });
  const compatibleCalm = makeTrack({
    id: 'saavn:baarishein-anuv',
    title: 'Baarishein',
    artist: 'Prateek Kuhad',
    album: 'In Tokens & Charms',
    genre: 'Hindi Indie',
    language: 'hindi',
    regionTag: 'indian',
  });
  const clashingParty = makeTrack({
    id: 'saavn:kala-chashma-party',
    title: 'Kala Chashma Party Dance',
    artist: 'Badshah, Neha Kakkar',
    album: 'Party Hits',
    genre: 'Hindi Dance',
    language: 'hindi',
    regionTag: 'indian',
  });

  const seedId = extractNormalizedTrackIdentity(calmSeed);
  const calmId = extractNormalizedTrackIdentity(compatibleCalm);
  const partyId = extractNormalizedTrackIdentity(clashingParty);

  const calmMoodSim = computeMoodSimilarity(seedId, calmId);
  const partyMoodSim = computeMoodSimilarity(seedId, partyId);
  assert.ok(calmMoodSim !== null && partyMoodSim !== null);
  assert.ok(calmMoodSim > partyMoodSim + 40);

  const output = generateRadio({
    seedTrack: calmSeed,
    candidates: [
      { track: clashingParty, sourceType: 'style-mood-catalog' },
      { track: compatibleCalm, sourceType: 'related-artist' },
    ],
  });

  assert.equal(output.recommendations[0].id, compatibleCalm.id);
  assert.equal(
    output.recommendations.some((t) => t.id === clashingParty.id),
    false,
    'Clashing aggressive party track should fall below relevance threshold for calm indie seed'
  );
});

// Test 6 — Tempo Compatibility
test('Test 6 — Tempo Compatibility: uses real BPM when present, handles half-time/double-time BPM, and returns null when BPM is missing', () => {
  const seedWithBpm = extractNormalizedTrackIdentity(
    makeTrack({
      id: 'saavn:bpm-seed',
      title: 'Softly',
      artist: 'Karan Aujla',
      bpm: 96,
      energy: 0.72,
    })
  );
  const closeBpmCand = extractNormalizedTrackIdentity(
    makeTrack({
      id: 'saavn:bpm-close',
      title: 'Winning Speech',
      artist: 'Karan Aujla',
      bpm: 98,
      energy: 0.75,
    })
  );
  const doubleTimeBpmCand = extractNormalizedTrackIdentity(
    makeTrack({
      id: 'saavn:bpm-double',
      title: 'Fast Flow',
      artist: 'Shubh',
      bpm: 192,
      energy: 0.74,
    })
  );
  const distantBpmCand = extractNormalizedTrackIdentity(
    makeTrack({
      id: 'saavn:bpm-far',
      title: 'Mismatch Tempo',
      artist: 'Shubh',
      bpm: 142,
      energy: 0.3,
    })
  );

  const closeSim = computeTempoAndEnergySimilarity(seedWithBpm, closeBpmCand)!;
  const doubleSim = computeTempoAndEnergySimilarity(seedWithBpm, doubleTimeBpmCand)!;
  const farSim = computeTempoAndEnergySimilarity(seedWithBpm, distantBpmCand)!;

  assert.ok(closeSim >= 90);
  assert.ok(doubleSim >= 85, 'Double-time BPM (192 vs 96) should be recognized as rhythmically compatible');
  assert.ok(closeSim > farSim + 35);
});

// Test 7 — Missing Audio Features
test('Test 7 — Missing Audio Features: never fabricates BPM/energy, sets unsupported fields to null, and scales metadataConfidence honestly', () => {
  const rawSaavnPayload = {
    id: 'uW4lde40',
    song: 'Headliner',
    primary_artists: 'Navaan Sandhu, Haakam',
    album: 'Headliner',
    duration: '205',
    language: 'punjabi',
    encrypted_media_url:
      'ID2ieOjCrwfgWvL5sXl4B1ImC5QfbsDyZsNvKbB4jIpmjX3CaMZxpni5YZKmUqfrQdcnrq5f3zqEoQ+hbesOxBw7tS9a8Gtq',
  };

  const mapped = mapSaavnTrackToDomain(rawSaavnPayload);
  assert.ok(mapped !== null);
  assert.equal(mapped.bpm, null);
  assert.equal(mapped.energy, null);
  assert.equal(mapped.valence, null);
  assert.equal(mapped.language, 'punjabi');

  const identity = extractNormalizedTrackIdentity(mapped);
  assert.equal(identity.bpm, null);
  assert.equal(identity.energy, null);
  assert.equal(computeTempoAndEnergySimilarity(identity, identity), null);

  // Sparse candidate with unknown artist and no language has lower metadataConfidence
  const sparseIdentity = extractNormalizedTrackIdentity(
    makeTrack({
      id: 'local:sparse-1',
      origin: 'local',
      title: 'Track 01',
      artist: 'Unknown',
      album: '',
      genre: 'Unknown',
      language: null,
      regionTag: undefined,
    })
  );
  assert.ok(identity.metadataConfidence > sparseIdentity.metadataConfidence + 0.3);
});

// Test 8 — Queue Deduplication
test('Test 8 — Queue Deduplication: tracks already in the current queue are excluded', () => {
  const inQueueTrack = makeTrack({
    id: 'saavn:already-queued',
    title: 'Sit Down Son',
    artist: 'Navaan Sandhu',
    language: 'punjabi',
  });
  const freshTrack = makeTrack({
    id: 'saavn:fresh-candidate',
    title: 'C Walk',
    artist: 'Navaan Sandhu',
    language: 'punjabi',
  });

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    currentQueue: [SEED_HEADLINER, inQueueTrack],
    candidates: [
      { track: inQueueTrack, sourceType: 'saavn-reco' },
      { track: freshTrack, sourceType: 'saavn-reco' },
    ],
  });

  assert.equal(output.recommendations.length, 1);
  assert.equal(output.recommendations[0].id, freshTrack.id);
});

// Test 9 — Session History Deduplication
test('Test 9 — Session History Deduplication: tracks already played in the session are excluded', () => {
  const playedTrack = makeTrack({
    id: 'saavn:played-earlier',
    title: 'Rukh',
    artist: 'Navaan Sandhu',
    language: 'punjabi',
  });
  const unplayedTrack = makeTrack({
    id: 'saavn:unplayed-now',
    title: 'Wavy',
    artist: 'Karan Aujla',
    language: 'punjabi',
  });

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    previouslyPlayedTracks: [playedTrack],
    candidates: [
      { track: playedTrack, sourceType: 'saavn-reco' },
      { track: unplayedTrack, sourceType: 'related-artist' },
    ],
  });

  assert.equal(output.recommendations.length, 1);
  assert.equal(output.recommendations[0].id, unplayedTrack.id);
});

// Test 10 — Artist Diversity
test('Test 10 — Artist Diversity: prevents consecutive tracks by the same primary artist when other relevant artists are available', () => {
  const candidates = [
    {
      track: makeTrack({ id: 'saavn:ns-1', title: 'Track A', artist: 'Navaan Sandhu' }),
      sourceType: 'seed-artist' as const,
    },
    {
      track: makeTrack({ id: 'saavn:ns-2', title: 'Track B', artist: 'Navaan Sandhu' }),
      sourceType: 'seed-artist' as const,
    },
    {
      track: makeTrack({ id: 'saavn:ns-3', title: 'Track C', artist: 'Navaan Sandhu' }),
      sourceType: 'seed-artist' as const,
    },
    {
      track: makeTrack({ id: 'saavn:ka-1', title: '52 Bars', artist: 'Karan Aujla' }),
      sourceType: 'saavn-reco' as const,
    },
    {
      track: makeTrack({ id: 'saavn:sh-1', title: 'Cheques', artist: 'Shubh' }),
      sourceType: 'saavn-reco' as const,
    },
    {
      track: makeTrack({ id: 'saavn:ad-1', title: 'Chobbar', artist: 'Arjan Dhillon' }),
      sourceType: 'related-artist' as const,
    },
    {
      track: makeTrack({ id: 'saavn:pd-1', title: 'Old Skool', artist: 'Prem Dhillon' }),
      sourceType: 'related-artist' as const,
    },
  ];

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    candidates,
    queueSize: 6,
  });

  assert.ok(output.recommendations.length >= 5);
  // First recommendation after Navaan Sandhu seed must not be Navaan Sandhu since peer artists exist
  assert.notEqual(output.recommendations[0].artist, 'Navaan Sandhu');

  // Verify no two consecutive tracks in the generated queue share the same primary artist
  for (let i = 1; i < output.recommendations.length; i++) {
    const prevArtist = output.recommendations[i - 1].artist;
    const currArtist = output.recommendations[i].artist;
    assert.notEqual(
      prevArtist,
      currArtist,
      `Expected no back-to-back tracks by ${currArtist} at positions ${i - 1} and ${i}`
    );
  }
});

// Test 11 — Same-Artist Balance
test('Test 11 — Same-Artist Balance: a stronger musical match from a related artist outranks a weak/mismatched track by the seed artist', () => {
  const relatedArtistStrongFit = makeTrack({
    id: 'saavn:related-strong',
    title: 'Winning Speech',
    artist: 'Karan Aujla, MXRCI',
    album: 'Street Dreams',
    language: 'punjabi',
  });
  const seedArtistWeakMismatch = makeTrack({
    id: 'saavn:seed-artist-sufi-mismatch',
    title: 'Classical Raga Sitar Instrumental',
    artist: 'Navaan Sandhu',
    album: 'Classical Raga',
    language: 'punjabi',
    isInstrumental: true,
  });

  const seedId = extractNormalizedTrackIdentity(SEED_HEADLINER);
  const strongId = extractNormalizedTrackIdentity(relatedArtistStrongFit);
  const weakId = extractNormalizedTrackIdentity(seedArtistWeakMismatch);

  const strongSim = computeMusicalSimilarity(seedId, strongId, 'related-artist');
  const weakSim = computeMusicalSimilarity(seedId, weakId, 'seed-artist');

  assert.ok(
    strongSim.confidenceAdjustedScore > weakSim.confidenceAdjustedScore + 25,
    `Related artist strong musical match (${strongSim.confidenceAdjustedScore}) must outrank weak same-artist instrumental (${weakSim.confidenceAdjustedScore})`
  );
});

// Test 12 — Language and Regional Compatibility
test('Test 12 — Language and Regional Compatibility: blocks unrelated regional languages by default but allows them when user taste profile prefers that language and style is compatible', () => {
  const tamilTrack = makeTrack({
    id: 'saavn:tamil-song',
    title: 'Vera Level - U (From "Ayogya")',
    artist: 'Deepak, S.S. Thaman',
    language: 'tamil',
  });

  const defaultFilter = filterRadioCandidate(tamilTrack, {
    seedTrack: SEED_HEADLINER,
    seedIdentity: extractNormalizedTrackIdentity(SEED_HEADLINER),
    currentQueue: [],
    sessionPlayedIds: new Set(),
    acceptedInBatch: [],
  });
  assert.equal(defaultFilter.passed, false);
  assert.equal(defaultFilter.reason, 'incompatible_language_or_style');

  // If user explicitly listens to Tamil tracks in their taste profile, the hard language block yields to similarity scoring
  const multilingualProfile: UserTasteProfile = createEmptyTasteProfile();
  multilingualProfile.preferredLanguages.add('tamil');
  const userAllowedFilter = filterRadioCandidate(tamilTrack, {
    seedTrack: SEED_HEADLINER,
    seedIdentity: extractNormalizedTrackIdentity(SEED_HEADLINER),
    currentQueue: [],
    sessionPlayedIds: new Set(),
    acceptedInBatch: [],
    tasteProfile: multilingualProfile,
  });
  assert.equal(userAllowedFilter.passed, true);
});

// Test 13 — Sparse Candidate Pool
test('Test 13 — Sparse Candidate Pool: returns a shorter high-confidence queue rather than padding with irrelevant low-score tracks', () => {
  const relevantTrack = makeTrack({
    id: 'saavn:relevant-1',
    title: 'Attach',
    artist: 'Navaan Sandhu, Shipra Goyal',
    language: 'punjabi',
  });
  const irrelevantTrack1 = makeTrack({
    id: 'saavn:irrelevant-1',
    title: 'Vera Level - U (From "Ayogya")',
    artist: 'S.S. Thaman',
    language: 'tamil',
  });
  const irrelevantTrack2 = makeTrack({
    id: 'saavn:irrelevant-2',
    title: 'Morning Hanuman Chalisa Bhajan',
    artist: 'Devotional Singer',
    language: 'hindi',
  });

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    candidates: [
      { track: relevantTrack, sourceType: 'saavn-reco' },
      { track: irrelevantTrack1, sourceType: 'catalog-fallback' },
      { track: irrelevantTrack2, sourceType: 'catalog-fallback' },
    ],
    queueSize: 10,
  });

  assert.equal(output.recommendations.length, 1);
  assert.equal(output.recommendations[0].id, relevantTrack.id);
});

// Test 14 — Queue Refill Stability
test('Test 14 — Queue Refill Stability: repeated refills anchored to the original seed track remain relevant without genre drift', () => {
  const wave1Pool = [
    {
      track: makeTrack({ id: 'saavn:w1-1', title: '52 Bars', artist: 'Karan Aujla' }),
      sourceType: 'saavn-reco' as const,
    },
    {
      track: makeTrack({ id: 'saavn:w1-2', title: 'Cheques', artist: 'Shubh' }),
      sourceType: 'related-artist' as const,
    },
  ];
  const wave1Out = generateRadio({
    seedTrack: SEED_HEADLINER,
    candidates: wave1Pool,
    queueSize: 5,
  });

  const wave2Pool = [
    ...wave1Pool,
    {
      track: makeTrack({ id: 'saavn:w2-1', title: 'Chobbar', artist: 'Arjan Dhillon' }),
      sourceType: 'related-artist' as const,
    },
    {
      track: makeTrack({ id: 'saavn:w2-2', title: '8 Asle', artist: 'Sukha, Channi Nattan' }),
      sourceType: 'related-artist' as const,
    },
    {
      track: makeTrack({
        id: 'saavn:w2-drift-tamil',
        title: 'Odiyamma',
        artist: 'Dhruv Vikram',
        language: 'telugu',
      }),
      sourceType: 'catalog-fallback' as const,
    },
  ];

  // Refill keeps SEED_HEADLINER as seedTrack and passes wave1Out.recommendations in previouslyPlayedTracks
  const wave2Out = generateRadio({
    seedTrack: SEED_HEADLINER,
    previouslyPlayedTracks: [SEED_HEADLINER, ...wave1Out.recommendations],
    candidates: wave2Pool,
    queueSize: 5,
  });

  assert.equal(wave2Out.stationTitle, 'Radio based on Headliner');
  assert.equal(wave2Out.recommendations.length, 2);
  assert.ok(
    wave2Out.recommendations.every(
      (t) => extractNormalizedTrackIdentity(t).genreFamily === 'punjabi'
    )
  );
});

// Test 15 — User Feedback Integration
test('Test 15 — User Feedback Integration: disliked or repeatedly fast-skipped tracks are excluded and liked tracks are boosted', () => {
  const dislikedTrack = makeTrack({
    id: 'saavn:disliked-1',
    title: 'Disliked Song',
    artist: 'Karan Aujla',
  });
  const fastSkippedTrack = makeTrack({
    id: 'saavn:skipped-3x',
    title: 'Skipped Three Times',
    artist: 'Shubh',
  });
  const neutralTrack = makeTrack({
    id: 'saavn:neutral-1',
    title: 'Neutral Track',
    artist: 'Arjan Dhillon',
  });
  const likedTrack = makeTrack({
    id: 'saavn:liked-1',
    title: 'Liked Track',
    artist: 'Prem Dhillon',
  });

  const profile = createEmptyTasteProfile();
  profile.dislikedTrackIds.add(dislikedTrack.id);
  profile.fastSkipCounts.set(fastSkippedTrack.id, 3);
  profile.likedTrackIds.add(likedTrack.id);
  profile.completedPlayCounts.set(likedTrack.id, 3);

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    userTasteProfile: profile,
    candidates: [
      { track: dislikedTrack, sourceType: 'related-artist' },
      { track: fastSkippedTrack, sourceType: 'related-artist' },
      { track: neutralTrack, sourceType: 'related-artist' },
      { track: likedTrack, sourceType: 'related-artist' },
    ],
  });

  assert.equal(
    output.recommendations.some(
      (t) => t.id === dislikedTrack.id || t.id === fastSkippedTrack.id
    ),
    false
  );
  assert.equal(output.recommendations[0].id, likedTrack.id);
});

// Test 16 — Cold-Start User
test('Test 16 — Cold-Start User: empty UserTasteProfile returns null preference score and produces clean seed-based recommendations', () => {
  const emptyProfile = createEmptyTasteProfile();
  const candIdentity = extractNormalizedTrackIdentity(SEED_HEADLINER);
  assert.equal(computeUserPreferenceScore(candIdentity, emptyProfile), null);

  const peer = makeTrack({
    id: 'saavn:cold-start-peer',
    title: 'Elevated',
    artist: 'Shubh',
    language: 'punjabi',
  });
  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    userTasteProfile: emptyProfile,
    candidates: [{ track: peer, sourceType: 'saavn-reco' }],
  });
  assert.equal(output.recommendations.length, 1);
  assert.equal(output.recommendations[0].id, peer.id);
});

// Test 17 — Malformed Candidate Data
test('Test 17 — Malformed Candidate Data: safely rejects null, missing title/artist, unplayable, and non-music uploads without crashing', () => {
  const unplayableTrack = makeTrack({
    id: 'saavn:unplayable',
    title: 'Unplayable Song',
    artist: 'Navaan Sandhu',
    streamAvailable: false,
    streamUrl: '',
  });
  const podcastInterview = makeTrack({
    id: 'saavn:interview-clip',
    title: 'Navaan Sandhu Exclusive Podcast Interview Behind The Scenes',
    artist: 'Navaan Sandhu',
    durationSeconds: 180,
  });
  const validTrack = makeTrack({
    id: 'saavn:valid-punjabi',
    title: 'C Walk',
    artist: 'Navaan Sandhu',
  });

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    candidates: [
      { track: null as unknown as Track },
      { track: { id: 'bad', title: '', artist: '' } as unknown as Track },
      { track: unplayableTrack },
      { track: podcastInterview },
      { track: validTrack, sourceType: 'saavn-reco' },
    ],
  });

  assert.equal(output.recommendations.length, 1);
  assert.equal(output.recommendations[0].id, validTrack.id);
});

// Test 18 — Deterministic Ranking
test('Test 18 — Deterministic Ranking: identical inputs and configuration produce identical ranked outputs and diagnostics', () => {
  const pool = [
    {
      track: makeTrack({ id: 'saavn:d-1', title: '52 Bars', artist: 'Karan Aujla' }),
      sourceType: 'saavn-reco' as const,
    },
    {
      track: makeTrack({ id: 'saavn:d-2', title: 'King Shit', artist: 'Shubh' }),
      sourceType: 'saavn-reco' as const,
    },
    {
      track: makeTrack({ id: 'saavn:d-3', title: 'Chobbar', artist: 'Arjan Dhillon' }),
      sourceType: 'related-artist' as const,
    },
    {
      track: makeTrack({ id: 'saavn:d-4', title: '8 Asle', artist: 'Sukha' }),
      sourceType: 'related-artist' as const,
    },
  ];

  const run1 = generateRadio({ seedTrack: SEED_HEADLINER, candidates: pool, queueSize: 4 });
  const run2 = generateRadio({ seedTrack: SEED_HEADLINER, candidates: pool, queueSize: 4 });

  assert.deepEqual(
    run1.recommendations.map((t) => t.id),
    run2.recommendations.map((t) => t.id)
  );
  assert.deepEqual(
    run1.diagnostics.candidates.map((c) => c.confidenceAdjustedScore),
    run2.diagnostics.candidates.map((c) => c.confidenceAdjustedScore)
  );
  assert.ok(getLatestRadioDiagnostics() !== null);
});

// Phase 14 — Representative Quality Benchmark across Diverse Seeds
test('Phase 14 — Representative Quality Benchmark: achieves Precision@5 = 1.0, NDCG@5 >= 0.90, Duplicate Rate = 0, Low-Confidence Rate = 0', () => {
  const benchmarkPool = [
    // Grade 2 (Highly relevant Punjabi hip-hop peers)
    {
      track: makeTrack({ id: 'saavn:b-1', title: 'Hood Ambience', artist: 'Wazir Patar, Navaan Sandhu' }),
      sourceType: 'saavn-reco' as const,
      grade: 2 as const,
    },
    {
      track: makeTrack({ id: 'saavn:b-2', title: '52 Bars', artist: 'Karan Aujla, Ikky' }),
      sourceType: 'saavn-reco' as const,
      grade: 2 as const,
    },
    {
      track: makeTrack({ id: 'saavn:b-3', title: 'King Shit', artist: 'Shubh' }),
      sourceType: 'saavn-reco' as const,
      grade: 2 as const,
    },
    {
      track: makeTrack({ id: 'saavn:b-4', title: 'Youth Flow', artist: 'Arjan Dhillon, MXRCI' }),
      sourceType: 'related-artist' as const,
      grade: 2 as const,
    },
    {
      track: makeTrack({ id: 'saavn:b-5', title: 'Old Skool', artist: 'Prem Dhillon' }),
      sourceType: 'related-artist' as const,
      grade: 2 as const,
    },
    // Grade 1 (Moderately relevant adjacent Punjabi pop)
    {
      track: makeTrack({ id: 'saavn:b-6', title: 'Lover', artist: 'Diljit Dosanjh' }),
      sourceType: 'style-mood-catalog' as const,
      grade: 1 as const,
    },
    // Grade 0 (Irrelevant Tamil/Telugu/Devotional/Duplicate noise)
    {
      track: makeTrack({
        id: 'saavn:b-bad-1',
        title: 'Vera Level - U (From "Ayogya")',
        artist: 'Deepak, S.S. Thaman',
        language: 'tamil',
      }),
      sourceType: 'catalog-fallback' as const,
      grade: 0 as const,
    },
    {
      track: makeTrack({
        id: 'saavn:b-bad-2',
        title: 'Odiyamma (From "Hi Nanna")',
        artist: 'Dhruv Vikram',
        language: 'telugu',
      }),
      sourceType: 'catalog-fallback' as const,
      grade: 0 as const,
    },
    {
      track: makeTrack({ id: 'saavn:b-dup-1', title: '52 Bars', artist: 'Karan Aujla, Ikky' }),
      sourceType: 'catalog-fallback' as const,
      grade: 0 as const,
    },
  ];

  const gradesMap = new Map<string, 0 | 1 | 2>(
    benchmarkPool.map((item) => [item.track.id, item.grade])
  );

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    candidates: benchmarkPool.map((item) => ({
      track: item.track,
      sourceType: item.sourceType,
    })),
    queueSize: 6,
  });

  const metrics = evaluateRadioBenchmarkMetrics(output, gradesMap, 5);
  assert.equal(metrics.precisionAtK, 1.0);
  assert.ok(metrics.ndcgAtK >= 0.95, `Expected NDCG@5 >= 0.95, got ${metrics.ndcgAtK}`);
  assert.equal(metrics.duplicateRate, 0);
  assert.equal(metrics.lowConfidenceRate, 0);
  assert.ok(metrics.maxArtistConcentration <= 0.34);

  // Also verify buildFocusedRadioQueries generates provenance-tagged peer queries
  const queryPlan = buildFocusedRadioQueries(SEED_HEADLINER, () => 0.42);
  assert.ok(queryPlan.length >= 5);
  assert.ok(queryPlan.some((q) => q.sourceType === 'related-artist'));
  // Ensure bare single-word collaborator "Haakam" is paired with primary artist "Navaan Sandhu Haakam"
  assert.equal(
    queryPlan.some((q) => q.query.trim().toLowerCase() === 'haakam'),
    false,
    'Bare single-word collaborator query "Haakam" must not be queried alone'
  );
  assert.equal(
    queryPlan.some((q) => q.query.toLowerCase() === 'navaan sandhu haakam'),
    true,
    'Collaborator "Haakam" should be paired with primary artist "Navaan Sandhu Haakam"'
  );
});

// Test 19 — Independent / Low-Playcount / Devotional Rejection (User Screenshot Regression)
test('Test 19 — Rejects Audius independent uploads, low-playcount amateur uploads ("Love like dad"), and devotional songs ("Jassu Da Janam")', () => {
  const audiusTrack = makeTrack({
    id: 'audius:indie-1',
    origin: 'audius',
    title: 'Random Indie Beat',
    artist: 'IndieBedroomProducer',
    language: 'punjabi',
  });
  const loveLikeDadAmateur = makeTrack({
    id: 'saavn:love-like-dad',
    title: 'Love like dad',
    artist: 'Jass Goraya',
    language: 'punjabi',
    playCount: 19,
  });
  const bramptonLowPlays = makeTrack({
    id: 'saavn:brampton-elly',
    title: 'Brampton',
    artist: 'Elly Mangat',
    language: 'punjabi',
    playCount: 37796,
  });
  const chittaLowPlays = makeTrack({
    id: 'saavn:chitta-jaggi',
    title: 'Chitta',
    artist: 'Jaggi Sidhu',
    language: 'punjabi',
    playCount: 86063,
  });
  const jassuDaJanamDevotional = makeTrack({
    id: 'saavn:jassu-da-janam',
    title: 'Jassu Da Janam',
    artist: 'Satnam Sagar, Sharanjeet',
    language: 'punjabi',
    playCount: 25059,
  });
  const officialHit = makeTrack({
    id: 'saavn:52-bars-official',
    title: '52 Bars',
    artist: 'Karan Aujla, Ikky',
    language: 'punjabi',
    playCount: 25400000,
  });

  const output = generateRadio({
    seedTrack: SEED_HEADLINER,
    candidates: [
      { track: audiusTrack, sourceType: 'related-artist' },
      { track: loveLikeDadAmateur, sourceType: 'related-artist' },
      { track: bramptonLowPlays, sourceType: 'style-mood-catalog' },
      { track: chittaLowPlays, sourceType: 'style-mood-catalog' },
      { track: jassuDaJanamDevotional, sourceType: 'style-mood-catalog' },
      { track: officialHit, sourceType: 'related-artist' },
    ],
  });

  assert.equal(output.recommendations.length, 1);
  assert.equal(output.recommendations[0].id, officialHit.id);
});

// Test 20 — Recommended List Vibe Coherence ("Daavudi" & "Jimikki Ponnu" Regression)
test('Test 20 — Rejects South Indian film songs ("Daavudi", "Jimikki Ponnu") from Recommended feed and disambiguates Tegi Pannu seed query', () => {
  assert.equal(
    GENZ_RECOMMENDATION_SEEDS.includes('Tegi Pannu'),
    false,
    'Bare "Tegi Pannu" must not be used in GENZ_RECOMMENDATION_SEEDS because "Pannu" matches Tamil compilations'
  );
  assert.equal(
    GENZ_RECOMMENDATION_SEEDS.includes('Tegi Pannu Manni Sandhu'),
    true
  );

  const youAndMe = makeTrack({
    id: 'saavn:you-and-me',
    title: 'You and Me',
    artist: 'Shubh',
    language: 'punjabi',
    playCount: 15000000,
  });
  const addicted = makeTrack({
    id: 'saavn:addicted',
    title: 'Addicted',
    artist: 'Tegi Pannu, Navaan Sandhu, Manni Sandhu',
    language: 'punjabi',
    playCount: 1094585,
  });
  const aura = makeTrack({
    id: 'saavn:aura',
    title: 'Aura',
    artist: 'Shubh',
    language: 'punjabi',
    playCount: 12000000,
  });
  const daavudiTelugu = makeTrack({
    id: 'saavn:daavudi',
    title: 'Daavudi (From "Devara Part 1")',
    artist: 'Nakash Aziz, Ramya Behara',
    album: 'Vaa Machi Dance Pannu - Tamil Peppy Dance Hits',
    language: 'telugu',
    playCount: 5400000,
  });
  const hoodAmbience = makeTrack({
    id: 'saavn:hood-ambience',
    title: 'Hood Ambience',
    artist: 'Navaan Sandhu, JayB Singh',
    language: 'punjabi',
    playCount: 1169676,
  });
  const jimikkiPonnuTamil = makeTrack({
    id: 'saavn:jimikki-ponnu',
    title: 'Jimikki Ponnu (From "Varisu")',
    artist: 'Anirudha, Jonita Gandhi, Thaman S',
    album: 'Vaa Machi Dance Pannu - Tamil Peppy Dance Hits',
    language: 'tamil',
    playCount: 14134159,
  });

  const recommended = shuffleAndDiversifyGenZTracks([
    youAndMe,
    addicted,
    aura,
    daavudiTelugu,
    hoodAmbience,
    jimikkiPonnuTamil,
  ]);

  assert.equal(
    recommended.some((t) => t.id === daavudiTelugu.id || t.id === jimikkiPonnuTamil.id),
    false,
    'Daavudi and Jimikki Ponnu must be rejected from the Recommended list'
  );
  assert.equal(recommended.length, 4);
});



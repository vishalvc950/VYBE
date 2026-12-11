import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APP_SETTINGS,
  applySettingsUpdate,
  getEffectiveQualityLabel,
  getProfileInitial,
  normalizeAppSettings,
} from './settingsLogic';

test('normalizeAppSettings fills Spotify defaults for legacy persisted settings', () => {
  const normalized = normalizeAppSettings({
    autoplayRecommendations: false,
    crossfadeSeconds: 4,
  });
  assert.equal(normalized.autoplayRecommendations, false);
  assert.equal(normalized.crossfadeSeconds, 4);
  assert.equal(normalized.gaplessPlayback, true);
  assert.equal(normalized.dataSaver, false);
  assert.equal(normalized.offlineMode, false);
  assert.equal(normalized.streamingQuality, 'Very high');
  assert.equal(normalized.profileName, 'Alex Mercer');
  assert.equal(normalized.profileEmail, 'alex.mercer@example.com');
});

test('enabling Data Saver sets streaming quality to Low and disables ambient canvases', () => {
  const updated = applySettingsUpdate(DEFAULT_APP_SETTINGS, { dataSaver: true });
  assert.equal(updated.dataSaver, true);
  assert.equal(updated.streamingQuality, 'Low');
  assert.equal(updated.artworkAmbientGlow, false);
  assert.equal(getEffectiveQualityLabel(updated), 'Low (Data Saver)');
});

test('raising streaming quality automatically turns off Data Saver', () => {
  const withSaver = applySettingsUpdate(DEFAULT_APP_SETTINGS, { dataSaver: true });
  const raised = applySettingsUpdate(withSaver, { streamingQuality: 'Very high' });
  assert.equal(raised.dataSaver, false);
  assert.equal(raised.streamingQuality, 'Very high');
  assert.equal(getEffectiveQualityLabel(raised), 'Very high');
});

test('getProfileInitial extracts uppercase first initial safely', () => {
  assert.equal(getProfileInitial('Alex Mercer'), 'A');
  assert.equal(getProfileInitial('  maya '), 'M');
  assert.equal(getProfileInitial(''), 'A');
});

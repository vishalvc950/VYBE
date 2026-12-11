import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Check,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  STREAMING_QUALITY_OPTIONS,
  StreamingQuality,
  getEffectiveQualityLabel,
  getProfileInitial,
} from '../domain/settingsLogic';

export type { AppSettings };

interface SettingsAndAndroidViewProps {
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onBack?: () => void;
  cachedTrackCount: number;
  likedCount: number;
  dislikedCount?: number;
  tasteEventCount?: number;
  playlistCount: number;
  historyCount: number;
  searchHistoryCount: number;
  offlineCount?: number;
  onClearCache: () => void;
  onClearPlaybackHistory: () => void;
  onClearSearchHistory: () => void;
  onResetTasteProfile?: () => void;
}

const SpotifyToggleSwitch: React.FC<{
  checked: boolean;
  label: string;
  onChange: () => void;
}> = ({ checked, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className={`w-11 h-6 rounded-full p-0.5 transition-colors flex-shrink-0 flex items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1ED760] ${
      checked ? 'bg-[#1ED760] justify-end' : 'bg-[#535353] justify-start'
    }`}
  >
    <span className="w-5 h-5 rounded-full bg-white shadow transition-transform" />
  </button>
);

export const SettingsAndAndroidView: React.FC<SettingsAndAndroidViewProps> = ({
  settings,
  onUpdateSettings,
  onBack,
  cachedTrackCount,
  likedCount,
  dislikedCount = 0,
  tasteEventCount = 0,
  playlistCount,
  historyCount,
  searchHistoryCount,
  offlineCount = 0,
  onClearCache,
  onClearPlaybackHistory,
  onClearSearchHistory,
  onResetTasteProfile,
}) => {
  const [showProfilePanel, setShowProfilePanel] = useState(false);
  const [showPlanPanel, setShowPlanPanel] = useState(false);
  const [showEmailEditor, setShowEmailEditor] = useState(false);
  const [showQualityPicker, setShowQualityPicker] = useState(false);
  const [showAdvancedStorage, setShowAdvancedStorage] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const [draftName, setDraftName] = useState(settings.profileName);
  const [draftEmail, setDraftEmail] = useState(settings.profileEmail);

  const [confirmAction, setConfirmAction] = useState<
    'cache' | 'history' | 'search' | 'taste' | null
  >(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const initial = getProfileInitial(settings.profileName);
  const effectiveQuality = getEffectiveQualityLabel(settings);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim();
    if (!cleaned) return;
    onUpdateSettings({ profileName: cleaned });
    setShowProfilePanel(false);
    showStatus('Profile updated.');
  };

  const handleSaveEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftEmail.trim();
    if (!cleaned || !cleaned.includes('@')) return;
    onUpdateSettings({ profileEmail: cleaned });
    setShowEmailEditor(false);
    showStatus('Email updated.');
  };

  return (
    <div className="bg-[#121212] text-white md:rounded-xl overflow-hidden md:border md:border-[#1F1F1F]">
      {/* Spotify Settings Header */}
      <header className="sticky top-0 w-full z-20 bg-[#181818] border-b border-[#1F1F1F]">
        <div className="h-14 px-4 flex items-center justify-between">
          <button
            type="button"
            aria-label="Back"
            onClick={() => {
              if (onBack) {
                onBack();
              } else {
                window.history.back();
              }
            }}
            className="w-10 h-10 -ml-1 flex items-center justify-center rounded-full text-white hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <h1 className="font-display text-base font-bold text-white">Settings</h1>
          <div className="w-10" aria-hidden="true" />
        </div>
      </header>

      <div className="w-full bg-[#121212] pb-10 px-4 sm:px-6 pt-4 flex flex-col gap-6">
        {statusMessage && (
          <div
            role="status"
            className="px-4 py-2.5 rounded-lg bg-[#1ED760]/15 border border-[#1ED760]/40 text-xs font-medium text-[#1ED760] flex items-center justify-between gap-2"
          >
            <span>{statusMessage}</span>
            <button
              type="button"
              aria-label="Dismiss status message"
              onClick={() => setStatusMessage(null)}
              className="text-[#1ED760] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Profile Row */}
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              setDraftName(settings.profileName);
              setShowProfilePanel((prev) => !prev);
            }}
            className="w-full flex items-center justify-between py-2 text-left group rounded-lg hover:bg-white/[0.04] px-2 -mx-2 transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-full bg-[#1ED760] text-black font-display font-bold text-xl flex items-center justify-center flex-shrink-0">
                {initial}
              </div>
              <div className="min-w-0">
                <p className="font-display text-lg font-bold text-white truncate">
                  {settings.profileName}
                </p>
                <p className="text-xs text-[#B3B3B3]">View Profile</p>
              </div>
            </div>
            <ChevronRight
              className={`w-5 h-5 text-[#B3B3B3] transition-transform ${
                showProfilePanel ? 'rotate-90 text-white' : 'group-hover:text-white'
              }`}
            />
          </button>

          {showProfilePanel && (
            <form
              onSubmit={handleSaveProfile}
              className="p-4 rounded-xl bg-[#181818] border border-[#282828] space-y-4"
            >
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-lg bg-[#282828]/70">
                  <p className="text-sm font-bold font-mono-tabular text-white">
                    {likedCount}
                  </p>
                  <p className="text-[11px] text-[#B3B3B3]">Liked Songs</p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#282828]/70">
                  <p className="text-sm font-bold font-mono-tabular text-white">
                    {playlistCount}
                  </p>
                  <p className="text-[11px] text-[#B3B3B3]">Playlists</p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#282828]/70">
                  <p className="text-sm font-bold font-mono-tabular text-white">
                    {offlineCount}
                  </p>
                  <p className="text-[11px] text-[#B3B3B3]">Downloads</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-display-name" className="block text-xs font-medium text-[#B3B3B3]">
                  Display name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="profile-display-name"
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="flex-1 h-10 px-3 rounded-lg bg-[#282828] border border-[#3E3E3E] text-sm text-white focus:outline-none focus:border-[#1ED760]"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-full bg-[#1ED760] hover:bg-[#1FDF64] text-black font-display text-xs font-bold whitespace-nowrap"
                  >
                    Save
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Account */}
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-sm font-bold text-white">Account</h2>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowPlanPanel((prev) => !prev)}
              className="w-full flex items-center justify-between py-2 px-2 -mx-2 rounded-lg hover:bg-white/[0.04] text-left transition-colors"
            >
              <div>
                <p className="text-sm font-medium text-white">Premium Plan</p>
                <p className="text-xs text-[#B3B3B3]">{settings.planName}</p>
              </div>
              <ChevronRight
                className={`w-5 h-5 text-[#B3B3B3] transition-transform ${
                  showPlanPanel ? 'rotate-90 text-white' : ''
                }`}
              />
            </button>

            {showPlanPanel && (
              <div className="p-3.5 rounded-xl bg-[#181818] border border-[#282828] space-y-2">
                <p className="text-xs font-semibold text-[#1ED760]">
                  Premium Individual
                </p>
                <p className="text-xs text-[#B3B3B3]">
                  Ad-free listening, offline downloads, and Very High audio quality are active on this device.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setDraftEmail(settings.profileEmail);
                setShowEmailEditor((prev) => !prev);
              }}
              className="w-full flex items-center justify-between py-2 px-2 -mx-2 rounded-lg hover:bg-white/[0.04] text-left transition-colors"
            >
              <div>
                <p className="text-sm font-medium text-white">Email</p>
                <p className="text-xs text-[#B3B3B3]">{settings.profileEmail}</p>
              </div>
              <ChevronRight
                className={`w-5 h-5 text-[#B3B3B3] transition-transform ${
                  showEmailEditor ? 'rotate-90 text-white' : ''
                }`}
              />
            </button>

            {showEmailEditor && (
              <form
                onSubmit={handleSaveEmail}
                className="p-3.5 rounded-xl bg-[#181818] border border-[#282828] flex items-center gap-2"
              >
                <input
                  type="email"
                  aria-label="Account email"
                  value={draftEmail}
                  onChange={(e) => setDraftEmail(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-lg bg-[#282828] border border-[#3E3E3E] text-xs text-white focus:outline-none focus:border-[#1ED760]"
                />
                <button
                  type="submit"
                  className="h-9 px-4 rounded-full bg-[#1ED760] hover:bg-[#1FDF64] text-black font-display text-xs font-bold whitespace-nowrap"
                >
                  Update
                </button>
              </form>
            )}
          </div>
        </section>

        {/* Data Saver */}
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-sm font-bold text-white">Data Saver</h2>
          <div className="flex items-center justify-between py-1 gap-4">
            <div className="pr-2">
              <p className="text-sm font-medium text-white">Audio Quality</p>
              <p className="text-xs text-[#B3B3B3]">
                Sets your audio quality to low and disables artist canvases.
              </p>
            </div>
            <SpotifyToggleSwitch
              checked={settings.dataSaver}
              label="Audio Quality Data Saver"
              onChange={() => onUpdateSettings({ dataSaver: !settings.dataSaver })}
            />
          </div>
        </section>

        {/* Playback */}
        <section className="flex flex-col gap-3.5">
          <h2 className="font-display text-sm font-bold text-white">Playback</h2>

          <div className="flex items-center justify-between py-1 gap-4">
            <div className="pr-2">
              <p className="text-sm font-medium text-white">Offline mode</p>
              <p className="text-xs text-[#B3B3B3]">
                When you go offline, you&apos;ll only be able to play downloaded music.
              </p>
            </div>
            <SpotifyToggleSwitch
              checked={settings.offlineMode}
              label="Offline mode"
              onChange={() => onUpdateSettings({ offlineMode: !settings.offlineMode })}
            />
          </div>

          <div className="flex items-center justify-between py-1 gap-4">
            <div className="pr-2">
              <p className="text-sm font-medium text-white">Gapless Playback</p>
              <p className="text-xs text-[#B3B3B3]">
                Allows gapless playback between tracks.
              </p>
            </div>
            <SpotifyToggleSwitch
              checked={settings.gaplessPlayback}
              label="Gapless Playback"
              onChange={() =>
                onUpdateSettings({ gaplessPlayback: !settings.gaplessPlayback })
              }
            />
          </div>

          <div className="flex items-center justify-between py-1 gap-4">
            <div className="pr-2">
              <p className="text-sm font-medium text-white">Autoplay</p>
              <p className="text-xs text-[#B3B3B3]">
                Keep on listening to similar tracks when your music ends.
              </p>
            </div>
            <SpotifyToggleSwitch
              checked={settings.autoplayRecommendations}
              label="Autoplay"
              onChange={() =>
                onUpdateSettings({
                  autoplayRecommendations: !settings.autoplayRecommendations,
                })
              }
            />
          </div>

          {/* Streaming quality */}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setShowQualityPicker((prev) => !prev)}
              aria-expanded={showQualityPicker}
              className="w-full flex items-center justify-between py-2 px-2 -mx-2 rounded-lg hover:bg-white/[0.04] text-left transition-colors"
            >
              <div>
                <p className="text-sm font-medium text-white">Streaming quality</p>
                <p className="text-xs text-[#B3B3B3]">{effectiveQuality}</p>
              </div>
              <ChevronRight
                className={`w-5 h-5 text-[#B3B3B3] transition-transform ${
                  showQualityPicker ? 'rotate-90 text-white' : ''
                }`}
              />
            </button>

            {showQualityPicker && (
              <div
                role="radiogroup"
                aria-label="Streaming quality options"
                className="rounded-xl bg-[#181818] border border-[#282828] divide-y divide-[#282828] overflow-hidden"
              >
                {STREAMING_QUALITY_OPTIONS.map((quality: StreamingQuality) => {
                  const selected = settings.streamingQuality === quality;
                  const bitrateLabel =
                    quality === 'Low'
                      ? 'Equivalent to ~24 kbit/s'
                      : quality === 'Normal'
                      ? 'Equivalent to ~96 kbit/s'
                      : quality === 'High'
                      ? 'Equivalent to ~160 kbit/s'
                      : 'Equivalent to ~320 kbit/s';
                  return (
                    <button
                      key={quality}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        onUpdateSettings({ streamingQuality: quality });
                        setShowQualityPicker(false);
                        showStatus(`Streaming quality set to ${quality}.`);
                      }}
                      className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-white/[0.04] transition-colors"
                    >
                      <div>
                        <p
                          className={`text-sm font-medium ${
                            selected ? 'text-[#1ED760]' : 'text-white'
                          }`}
                        >
                          {quality}
                        </p>
                        <p className="text-xs text-[#B3B3B3]">{bitrateLabel}</p>
                      </div>
                      {selected && <Check className="w-4 h-4 text-[#1ED760]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Storage, Audio & Privacy (Expandable secondary controls preserving full app features) */}
        <section className="flex flex-col gap-3 pt-2 border-t border-[#1F1F1F]">
          <button
            type="button"
            onClick={() => setShowAdvancedStorage((prev) => !prev)}
            aria-expanded={showAdvancedStorage}
            className="w-full flex items-center justify-between py-1 text-left"
          >
            <div>
              <h2 className="font-display text-sm font-bold text-white">
                Storage &amp; Audio Preferences
              </h2>
              <p className="text-xs text-[#B3B3B3]">
                {cachedTrackCount} cached · {historyCount} played · {searchHistoryCount} searches
              </p>
            </div>
            <ChevronDown
              className={`w-5 h-5 text-[#B3B3B3] transition-transform ${
                showAdvancedStorage ? 'rotate-180 text-white' : ''
              }`}
            />
          </button>

          {showAdvancedStorage && (
            <div className="p-4 rounded-xl bg-[#181818] border border-[#282828] space-y-4">
              {/* Volume Normalization */}
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">Normalize volume</p>
                  <p className="text-xs text-[#B3B3B3]">
                    Set the same volume level for all tracks
                  </p>
                </div>
                <SpotifyToggleSwitch
                  checked={settings.audioNormalization}
                  label="Normalize volume"
                  onChange={() =>
                    onUpdateSettings({ audioNormalization: !settings.audioNormalization })
                  }
                />
              </div>

              {/* Personalized Recommendations */}
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">
                    Personalized recommendations
                  </p>
                  <p className="text-xs text-[#B3B3B3]">
                    Adapt mixes and radio based on your listening taste
                  </p>
                </div>
                <SpotifyToggleSwitch
                  checked={settings.personalizationEnabled ?? true}
                  label="Personalized recommendations"
                  onChange={() =>
                    onUpdateSettings({
                      personalizationEnabled: !(settings.personalizationEnabled ?? true),
                    })
                  }
                />
              </div>

              {/* Crossfade */}
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">Crossfade</p>
                  <p className="text-xs text-[#B3B3B3]">Smooth overlap between tracks</p>
                </div>
                <div className="flex items-center gap-1 p-1 rounded-full bg-[#282828]">
                  {[0, 2, 4, 6].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateSettings({ crossfadeSeconds: sec })}
                      className={`px-2.5 py-1 rounded-full text-xs font-mono-tabular transition-colors ${
                        settings.crossfadeSeconds === sec
                          ? 'bg-[#1ED760] text-black font-bold'
                          : 'text-[#B3B3B3] hover:text-white'
                      }`}
                    >
                      {sec === 0 ? 'Off' : `${sec}s`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clear Data Controls */}
              <div className="pt-3 border-t border-[#282828] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#B3B3B3]">
                    Playback History ({historyCount})
                  </span>
                  {confirmAction === 'history' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClearPlaybackHistory();
                          setConfirmAction(null);
                          showStatus('Playback history cleared.');
                        }}
                        className="px-3 py-1 rounded-full text-xs font-bold bg-[#ED3B4C] text-white"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="px-2 py-1 text-xs text-[#B3B3B3] hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={historyCount === 0}
                      onClick={() => setConfirmAction('history')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-[#535353] text-white hover:border-white disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#B3B3B3]" />
                      <span>Clear History</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#B3B3B3]">
                    Search History ({searchHistoryCount})
                  </span>
                  {confirmAction === 'search' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClearSearchHistory();
                          setConfirmAction(null);
                          showStatus('Search history cleared.');
                        }}
                        className="px-3 py-1 rounded-full text-xs font-bold bg-[#ED3B4C] text-white"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="px-2 py-1 text-xs text-[#B3B3B3] hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={searchHistoryCount === 0}
                      onClick={() => setConfirmAction('search')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-[#535353] text-white hover:border-white disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#B3B3B3]" />
                      <span>Clear Searches</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#B3B3B3]">
                    Temporary Cache ({cachedTrackCount} tracks)
                  </span>
                  {confirmAction === 'cache' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClearCache();
                          setConfirmAction(null);
                          showStatus('Temporary cache cleared.');
                        }}
                        className="px-3 py-1 rounded-full text-xs font-bold bg-[#ED3B4C] text-white"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="px-2 py-1 text-xs text-[#B3B3B3] hover:text-white"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('cache')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-[#535353] text-white hover:border-white"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#B3B3B3]" />
                      <span>Clear Cache</span>
                    </button>
                  )}
                </div>

                {onResetTasteProfile && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#B3B3B3]">
                      Taste Profile ({tasteEventCount} signals · {dislikedCount} hidden)
                    </span>
                    {confirmAction === 'taste' ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onResetTasteProfile();
                            setConfirmAction(null);
                            showStatus('Taste profile reset.');
                          }}
                          className="px-3 py-1 rounded-full text-xs font-bold bg-[#ED3B4C] text-white"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction(null)}
                          className="px-2 py-1 text-xs text-[#B3B3B3] hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmAction('taste')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-[#535353] text-white hover:border-white"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[#B3B3B3]" />
                        <span>Reset Taste</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Log out */}
        <div className="pt-4 flex flex-col items-center gap-3">
          {showLogoutConfirm ? (
            <div className="w-full max-w-sm p-4 rounded-xl bg-[#181818] border border-[#282828] text-center space-y-3">
              <p className="font-display text-sm font-bold text-white">
                Log out of {settings.profileName}?
              </p>
              <p className="text-xs text-[#B3B3B3]">
                Your playback history and cached data will be cleared for this session.
              </p>
              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowLogoutConfirm(false)}
                  className="px-5 py-2 rounded-full border border-[#535353] text-xs font-bold text-white hover:border-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearPlaybackHistory();
                    onClearSearchHistory();
                    setShowLogoutConfirm(false);
                    showStatus('Session signed out and local session cleared.');
                  }}
                  className="px-5 py-2 rounded-full bg-white text-black font-display text-xs font-bold hover:scale-[1.02] active:scale-95 transition-transform"
                >
                  Log out
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
              className="px-8 py-2.5 rounded-full bg-white text-black font-display text-sm font-bold hover:scale-[1.02] active:scale-95 transition-transform cursor-pointer"
            >
              Log out
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

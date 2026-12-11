import React, { useState } from 'react';
import { createArtworkDataUri, parseArtistNames } from '../domain/musicLogic';

interface ArtworkImageProps {
  src: string;
  title: string;
  artist: string;
  ambientColors: [string, string];
  className?: string;
  sizeLabel?: string;
}

/**
 * Resilient album artwork component implementing the Zero-Broken-Image Policy.
 * Automatically falls back to a bespoke high-DPI SVG artwork canvas if a remote URL fails.
 */
export const ArtworkImage: React.FC<ArtworkImageProps> = ({
  src,
  title,
  artist,
  ambientColors,
  className = 'w-12 h-12 rounded',
}) => {
  const [hasError, setHasError] = useState(false);
  const fallbackUri = createArtworkDataUri(
    title,
    artist,
    ambientColors[0] || '#1DB954',
    ambientColors[1] || '#1ED760',
    title.length % 3
  );

  return (
    <div className={`relative overflow-hidden shrink-0 bg-[#282828] select-none ${className}`}>
      <img
        src={hasError || !src ? fallbackUri : src}
        alt={`${title} by ${artist}`}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="w-full h-full object-cover transition-transform duration-300"
      />
    </div>
  );
};

interface AmbientGlowProps {
  colors: [string, string];
  enabled?: boolean;
  intensity?: number;
}

/**
 * Subtle Spotify top-wash gradient tint sampled from current album artwork.
 */
export const AmbientGlow: React.FC<AmbientGlowProps> = ({
  colors,
  enabled = true,
}) => {
  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 h-[340px] z-0 transition-all duration-1000"
      style={{
        background: `linear-gradient(180deg, ${colors[0] || '#1F2937'}38 0%, rgba(18,18,18,0) 100%)`,
      }}
    />
  );
};

interface GlassSurfaceProps {
  children: React.ReactNode;
  className?: string;
  level?: 1 | 2 | 3;
  as?: 'div' | 'section' | 'aside' | 'header';
}

export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  children,
  className = '',
  level = 2,
  as: Component = 'div',
}) => {
  const tierClass =
    level === 1
      ? 'bg-[#181818] border border-[#1F1F1F]'
      : level === 3
      ? 'bg-[#282828] border border-[#333333]'
      : 'bg-[#181818] border border-[#282828]';

  return <Component className={`${tierClass} ${className}`}>{children}</Component>;
};

interface GlassIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const GlassIconButton: React.FC<GlassIconButtonProps> = ({
  label,
  active = false,
  size = 'md',
  className = '',
  children,
  ...rest
}) => {
  const sizeClass =
    size === 'sm'
      ? 'min-w-[36px] min-h-[36px] p-1.5'
      : size === 'lg'
      ? 'min-w-[48px] min-h-[48px] p-3'
      : 'min-w-[40px] min-h-[40px] p-2';

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1ED760] active:scale-95 ${sizeClass} ${
        active
          ? 'text-[#1ED760] hover:bg-white/[0.08]'
          : 'text-[#B3B3B3] hover:text-white hover:bg-white/[0.08]'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

/**
 * Animated 3-bar Spotify green equalizer glyph shown on the currently playing track row.
 */
export const EqualizerGlyph: React.FC<{ isPlaying: boolean; reduceMotion?: boolean }> = ({
  isPlaying,
  reduceMotion = false,
}) => {
  return (
    <span
      aria-label={isPlaying ? 'Currently playing' : 'Paused'}
      className="inline-flex items-end gap-[2.5px] h-3.5 w-3.5 shrink-0"
    >
      <span
        className={`w-[3px] rounded-full bg-[#1ED760] transition-all duration-300 ${
          isPlaying && !reduceMotion ? 'h-3.5 animate-pulse' : isPlaying ? 'h-3' : 'h-1.5 opacity-60'
        }`}
      />
      <span
        className={`w-[3px] rounded-full bg-[#1ED760] transition-all duration-200 ${
          isPlaying && !reduceMotion ? 'h-2.5 animate-bounce' : isPlaying ? 'h-3.5' : 'h-2 opacity-60'
        }`}
      />
      <span
        className={`w-[3px] rounded-full bg-[#1ED760] transition-all duration-300 ${
          isPlaying && !reduceMotion ? 'h-3 animate-pulse' : isPlaying ? 'h-2' : 'h-1 opacity-60'
        }`}
      />
    </span>
  );
};

interface GlassSliderProps {
  value: number;
  max: number;
  onChange: (newValue: number) => void;
  ariaLabel: string;
}

/**
 * Clean Spotify progress bar: white fill (turns green on hover), crisp circular thumb.
 */
export const GlassSlider: React.FC<GlassSliderProps> = ({
  value,
  max,
  onChange,
  ariaLabel,
}) => {
  const safeMax = max > 0 ? max : 100;
  const percent = Math.min(100, Math.max(0, (value / safeMax) * 100));

  return (
    <div className="relative flex items-center w-full h-5 group cursor-pointer">
      <div className="w-full h-1 bg-white/20 rounded-full overflow-hidden">
        <div
          className="h-full bg-white group-hover:bg-[#1ED760] rounded-full transition-colors duration-150"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div
        className="pointer-events-none absolute w-3 h-3 rounded-full bg-white shadow transition-transform duration-150 group-hover:scale-110"
        style={{ left: `calc(${percent}% - 6px)` }}
      />
      <input
        type="range"
        min={0}
        max={safeMax}
        step={1}
        value={Math.min(safeMax, Math.max(0, Math.floor(value)))}
        aria-label={ariaLabel}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
};

/**
 * Renders comma-separated artist credits where each individual artist name is
 * clickable (`role="link"`, keyboard accessible, stops propagation on parent track rows)
 * and opens that artist's Spotify Artist Profile.
 */
export const ClickableArtistNames: React.FC<{
  artist?: string;
  artistCredit?: string;
  onSelectArtist?: (artistName: string) => void;
  className?: string;
  suffixText?: string;
}> = ({
  artist,
  artistCredit,
  onSelectArtist,
  className = 'text-xs text-[#B3B3B3] truncate',
  suffixText,
}) => {
  const rawCredit = artist ?? artistCredit ?? '';
  const names = parseArtistNames(rawCredit);

  if (!onSelectArtist || names.length === 0) {
    return (
      <p className={className}>
        {rawCredit}
        {suffixText ? ` ${suffixText}` : ''}
      </p>
    );
  }

  return (
    <p className={className}>
      {names.map((name, idx) => (
        <React.Fragment key={`${name}-${idx}`}>
          {idx > 0 && <span>, </span>}
          <span
            role="link"
            tabIndex={0}
            title={`Open ${name} Artist Profile`}
            aria-label={`Open ${name} Artist Profile`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectArtist(name);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                onSelectArtist(name);
              }
            }}
            className="hover:text-white hover:underline cursor-pointer transition-colors"
          >
            {name}
          </span>
        </React.Fragment>
      ))}
      {suffixText ? <span> {suffixText}</span> : null}
    </p>
  );
};

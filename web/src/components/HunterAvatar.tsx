import React from 'react';

export type HunterClass = 'SHADOW MONARCH' | 'ASSASSIN' | 'TANK' | 'MAGE' | 'FIGHTER';

export const HUNTER_CLASSES: HunterClass[] = [
  'SHADOW MONARCH',
  'ASSASSIN',
  'TANK',
  'MAGE',
  'FIGHTER',
];

export const HunterAvatar: React.FC<{ hunterClass: HunterClass; size?: number }> = ({
  hunterClass,
  size = 76,
}) => {
  const palette = {
    'SHADOW MONARCH': { ring: '#a855f7', glow: 'rgba(168,85,247,0.45)', accent: '#38bdf8' },
    ASSASSIN: { ring: '#22d3ee', glow: 'rgba(34,211,238,0.45)', accent: '#f43f5e' },
    TANK: { ring: '#f59e0b', glow: 'rgba(245,158,11,0.4)', accent: '#38bdf8' },
    MAGE: { ring: '#3b82f6', glow: 'rgba(59,130,246,0.45)', accent: '#c084fc' },
    FIGHTER: { ring: '#ef4444', glow: 'rgba(239,68,68,0.45)', accent: '#fbbf24' },
  }[hunterClass];

  return (
    <div
      style={{
        width: size,
        height: size,
        boxShadow: `0 0 24px ${palette.glow}`,
        borderColor: palette.ring,
      }}
      className="relative flex shrink-0 items-center justify-center rounded-2xl border-2 bg-slate-950/90"
    >
      <svg viewBox="0 0 64 64" className="h-3/4 w-3/4" fill="none">
        <circle cx="32" cy="32" r="26" stroke={palette.ring} strokeWidth="1.5" strokeDasharray="4 3" />
        {hunterClass === 'SHADOW MONARCH' && (
          <>
            <path
              d="M16 42L20 20L28 30L32 14L36 30L44 20L48 42H16Z"
              stroke={palette.ring}
              strokeWidth="2.5"
              fill="rgba(168,85,247,0.22)"
            />
            <circle cx="32" cy="35" r="4" fill={palette.accent} />
          </>
        )}
        {hunterClass === 'ASSASSIN' && (
          <>
            <path d="M18 46L46 18M46 46L18 18" stroke={palette.ring} strokeWidth="3" strokeLinecap="round" />
            <circle cx="32" cy="32" r="6" fill={palette.accent} />
          </>
        )}
        {hunterClass === 'TANK' && (
          <path
            d="M32 12L48 19V33C48 43 40 50 32 53C24 50 16 43 16 33V19L32 12Z"
            stroke={palette.ring}
            strokeWidth="2.5"
            fill="rgba(245,158,11,0.18)"
          />
        )}
        {hunterClass === 'MAGE' && (
          <>
            <polygon
              points="32,12 48,44 16,44"
              stroke={palette.ring}
              strokeWidth="2.5"
              fill="rgba(59,130,246,0.18)"
            />
            <circle cx="32" cy="33" r="5" fill={palette.accent} />
          </>
        )}
        {hunterClass === 'FIGHTER' && (
          <>
            <rect
              x="18"
              y="22"
              width="28"
              height="22"
              rx="6"
              stroke={palette.ring}
              strokeWidth="2.5"
              fill="rgba(239,68,68,0.2)"
            />
            <path d="M24 22V17M32 22V15M40 22V17" stroke={palette.accent} strokeWidth="2.5" strokeLinecap="round" />
          </>
        )}
      </svg>
    </div>
  );
};

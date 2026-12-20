import React, { useState } from 'react';

export type HunterClass = 'SHADOW MONARCH' | 'ASSASSIN' | 'TANK' | 'MAGE' | 'FIGHTER';

export const HUNTER_CLASSES: HunterClass[] = [
  'SHADOW MONARCH',
  'ASSASSIN',
  'TANK',
  'MAGE',
  'FIGHTER',
];

const CLASS_META: Record<
  HunterClass,
  { img: string; ring: string; glow: string; badge: string }
> = {
  'SHADOW MONARCH': {
    img: '/avatars/monarch.jpg',
    ring: '#a855f7',
    glow: 'rgba(168,85,247,0.5)',
    badge: 'text-violet-300 border-violet-400/60 bg-violet-950/80',
  },
  ASSASSIN: {
    img: '/avatars/assassin.jpg',
    ring: '#22d3ee',
    glow: 'rgba(34,211,238,0.5)',
    badge: 'text-cyan-300 border-cyan-400/60 bg-cyan-950/80',
  },
  TANK: {
    img: '/avatars/tank.jpg',
    ring: '#f59e0b',
    glow: 'rgba(245,158,11,0.45)',
    badge: 'text-amber-300 border-amber-400/60 bg-amber-950/80',
  },
  MAGE: {
    img: '/avatars/mage.jpg',
    ring: '#3b82f6',
    glow: 'rgba(59,130,246,0.5)',
    badge: 'text-blue-300 border-blue-400/60 bg-blue-950/80',
  },
  FIGHTER: {
    img: '/avatars/fighter.jpg',
    ring: '#ef4444',
    glow: 'rgba(239,68,68,0.5)',
    badge: 'text-red-300 border-red-400/60 bg-red-950/80',
  },
};

export const HunterAvatar: React.FC<{
  hunterClass: HunterClass;
  size?: number;
}> = ({ hunterClass, size = 64 }) => {
  const meta = CLASS_META[hunterClass] || CLASS_META['SHADOW MONARCH'];
  return (
    <div
      style={{
        width: size,
        height: size,
        borderColor: meta.ring,
        boxShadow: `0 0 20px ${meta.glow}`,
      }}
      className="relative shrink-0 overflow-hidden rounded-xl border-2 bg-slate-950"
    >
      <img
        src={meta.img}
        alt={hunterClass}
        className="h-full w-full object-cover object-top"
      />
    </div>
  );
};

export const HunterCard3D: React.FC<{
  hunterName: string;
  hunterClass: HunterClass;
  rank: string;
  level: number;
  dungeonsCleared: number;
}> = ({ hunterName, hunterClass, rank, level, dungeonsCleared }) => {
  const meta = CLASS_META[hunterClass] || CLASS_META['SHADOW MONARCH'];
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const handleMove = (clientX: number, clientY: number, rect: DOMRect) => {
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 18,
      ry: (x - 0.5) * 18,
      gx: Math.round(x * 100),
      gy: Math.round(y * 100),
    });
  };

  return (
    <div
      className="mx-auto w-full max-w-[270px] select-none"
      onMouseMove={(e) => handleMove(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 })}
      onTouchMove={(e) => {
        const t = e.touches[0];
        if (t) handleMove(t.clientX, t.clientY, e.currentTarget.getBoundingClientRect());
      }}
      onTouchEnd={() => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 })}
    >
      <div
        style={{
          transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          borderColor: meta.ring,
          boxShadow: `0 0 34px ${meta.glow}`,
        }}
        className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl border-2 bg-slate-950 transition-transform duration-150 ease-out"
      >
        <img
          src={meta.img}
          alt={hunterClass}
          className="h-full w-full object-cover object-top"
        />

        {/* Holographic sheen */}
        <div
          style={{
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.22), transparent 55%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />

        {/* Bottom HUD overlay */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-4 pt-12">
          <div className="flex items-center justify-between gap-2">
            <span className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${meta.badge}`}>
              {hunterClass}
            </span>
            <span className="font-mono text-xs font-bold text-cyan-300">
              {rank} • LV.{level}
            </span>
          </div>
          <h3 className="mt-1.5 truncate text-xl font-extrabold tracking-wider text-white uppercase">
            {hunterName || 'HUNTER'}
          </h3>
          <p className="font-mono text-[11px] text-cyan-200/80">
            {dungeonsCleared} DUNGEONS CLEARED
          </p>
        </div>
      </div>
    </div>
  );
};

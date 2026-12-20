export interface DungeonSeed {
  title: string;
  rank: 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'RED';
  bossName: string;
  objective: string;
  durationMinutes: number;
  xpReward: number;
}

export const DEFAULT_DUNGEONS: DungeonSeed[] = [
  {
    title: 'Subway Goblin Den',
    rank: 'E',
    bossName: 'Goblin Runner',
    objective: 'Complete a 5km Run & capture live shoe/watch proof before timer expires.',
    durationMinutes: 45,
    xpReward: 150,
  },
  {
    title: "Kasaka's Lair",
    rank: 'D',
    bossName: 'Blue Venom-Fanged Kasaka',
    objective: 'Memorize 100 vocabulary words for today’s language & snap notebook proof.',
    durationMinutes: 45,
    xpReward: 250,
  },
  {
    title: 'High Orc Citadel',
    rank: 'C',
    bossName: 'Kargalgan',
    objective: '2h uninterrupted Startup deep-work sprint (ship 1 feature) + laptop proof.',
    durationMinutes: 120,
    xpReward: 400,
  },
  {
    title: 'Ice Elf Cavern',
    rank: 'B',
    bossName: 'Baruka',
    objective: '1h continuous Pool/Open-Water Swim + pool/goggles photo proof.',
    durationMinutes: 60,
    xpReward: 600,
  },
  {
    title: 'Demon Castle',
    rank: 'A',
    bossName: 'Demon King Baran',
    objective: 'IRONMAN Brick Raid: 1h Bike immediately followed by 30m Run + proof.',
    durationMinutes: 90,
    xpReward: 900,
  },
  {
    title: 'Jeju Island Raid',
    rank: 'RED',
    bossName: 'Ant King Beru',
    objective: 'Full Day Raid: All 5 Sholat + 4h IRONMAN + Zero Distractions.',
    durationMinutes: 720,
    xpReward: 1500,
  },
];

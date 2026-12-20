export interface CityPreset {
  name: string;
  lat: number;
  lon: number;
  tzHours: number;
}

export const CITIES: CityPreset[] = [
  { name: 'Jakarta', lat: -6.2088, lon: 106.8456, tzHours: 7 },
  { name: 'Bandung', lat: -6.9175, lon: 107.6191, tzHours: 7 },
  { name: 'Surabaya', lat: -7.2575, lon: 112.7521, tzHours: 7 },
  { name: 'Yogyakarta', lat: -7.7956, lon: 110.3695, tzHours: 7 },
  { name: 'Semarang', lat: -6.9667, lon: 110.4167, tzHours: 7 },
  { name: 'Medan', lat: 3.5952, lon: 98.6722, tzHours: 7 },
  { name: 'Denpasar', lat: -8.6705, lon: 115.2126, tzHours: 8 },
  { name: 'Makassar', lat: -5.1477, lon: 119.4327, tzHours: 8 },
];

export interface PrayerTimes {
  subuhMinute: number;
  dzuhurMinute: number;
  asharMinute: number;
  maghribMinute: number;
  isyaMinute: number;
}

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

function fixAngle(a: number) {
  const r = a % 360;
  return r < 0 ? r + 360 : r;
}

function fixHour(a: number) {
  const r = a % 24;
  return r < 0 ? r + 24 : r;
}

function julianDate(year: number, month: number, day: number) {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

function sunAngleTime(angleDeg: number, latDeg: number, declRad: number) {
  const latRad = rad(latDeg);
  const num = -Math.sin(rad(angleDeg)) - Math.sin(latRad) * Math.sin(declRad);
  const den = Math.cos(latRad) * Math.cos(declRad);
  const cosVal = Math.max(-1, Math.min(1, num / den));
  return deg(Math.acos(cosVal)) / 15;
}

function asrTime(factor: number, latDeg: number, declRad: number) {
  const latRad = rad(latDeg);
  const angleRad = Math.atan(1 / (factor + Math.tan(Math.abs(latRad - declRad))));
  const num = Math.sin(angleRad) - Math.sin(latRad) * Math.sin(declRad);
  const den = Math.cos(latRad) * Math.cos(declRad);
  const cosVal = Math.max(-1, Math.min(1, num / den));
  return deg(Math.acos(cosVal)) / 15;
}

export function calculatePrayerTimes(date: Date, city: CityPreset): PrayerTimes {
  const jd = julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) - city.lon / (15 * 24);
  const d = jd - 2451545.0;
  const g = rad(fixAngle(357.529 + 0.98560028 * d));
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = rad(fixAngle(q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)));
  const e = rad(23.439 - 0.00000036 * d);
  const ra = deg(Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l))) / 15;
  const decl = Math.asin(Math.sin(e) * Math.sin(l));
  const eqTime = q / 15 - fixHour(ra);

  const dhuhrHours = fixHour(12 + city.tzHours - city.lon / 15 - eqTime);
  const toMin = (h: number) => Math.max(0, Math.min(1439, Math.round(h * 60) + 2));

  return {
    subuhMinute: toMin(dhuhrHours - sunAngleTime(20, city.lat, decl)),
    dzuhurMinute: toMin(dhuhrHours),
    asharMinute: toMin(dhuhrHours + asrTime(1, city.lat, decl)),
    maghribMinute: toMin(dhuhrHours + sunAngleTime(0.833, city.lat, decl)),
    isyaMinute: toMin(dhuhrHours + sunAngleTime(18, city.lat, decl)),
  };
}

export function formatMinute(min: number): string {
  const m = Math.max(0, Math.min(1439, min));
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getJakartaDateKey(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

export function getJakartaNowMinute(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return h * 60 + m;
}

export interface TaskSeed {
  title: string;
  category: 'IRONMAN' | 'LANGUAGE' | 'SHOLAT' | 'TRADING' | 'STARTUP' | 'OTHER';
  startMinute: number;
  endMinute: number;
  proofHint: string;
}

export function buildDefaultDaySchedule(city: CityPreset): TaskSeed[] {
  const now = new Date();
  const prayers = calculatePrayerTimes(now, city);
  const dayName = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
  }).format(now);

  const langByDay: Record<string, string> = {
    Monday: 'Study: IELTS (English)',
    Tuesday: 'Study: TOPIK (Korean)',
    Wednesday: 'Study: JLPT (Japanese)',
    Thursday: 'Study: HSK (Mandarin)',
    Friday: 'Study: Arabic (MSA)',
    Saturday: 'Study: Spanish (DELE)',
    Sunday: 'Study: German (Goethe)',
  };

  return [
    {
      title: 'Sholat Subuh',
      category: 'SHOLAT',
      startMinute: prayers.subuhMinute,
      endMinute: Math.min(330, prayers.subuhMinute + 55),
      proofHint: 'Live photo of sajadah / prayer mat after Subuh',
    },
    {
      title: 'IRONMAN: Run (1h)',
      category: 'IRONMAN',
      startMinute: 5 * 60 + 30,
      endMinute: 6 * 60 + 30,
      proofHint: 'Live photo of running shoes, watch, or track',
    },
    {
      title: 'IRONMAN: Bike (1h)',
      category: 'IRONMAN',
      startMinute: 6 * 60 + 45,
      endMinute: 7 * 60 + 45,
      proofHint: 'Live photo of bike, helmet, or cycling setup',
    },
    {
      title: langByDay[dayName] || 'Study: Language of the Day',
      category: 'LANGUAGE',
      startMinute: 9 * 60,
      endMinute: 12 * 60,
      proofHint: 'Live photo of study notes, textbook, or flashcards',
    },
    {
      title: 'Sholat Dzuhur',
      category: 'SHOLAT',
      startMinute: prayers.dzuhurMinute,
      endMinute: prayers.asharMinute - 10,
      proofHint: 'Live photo of sajadah / prayer space',
    },
    {
      title: 'Learn: Economics & Trading',
      category: 'TRADING',
      startMinute: 13 * 60,
      endMinute: 14 * 60 + 30,
      proofHint: 'Live photo of trading charts, macro notes, or journal',
    },
    {
      title: 'Sholat Ashar',
      category: 'SHOLAT',
      startMinute: prayers.asharMinute,
      endMinute: prayers.maghribMinute - 10,
      proofHint: 'Live photo of sajadah / prayer space',
    },
    {
      title: 'IRONMAN: Gym & Strength (1h)',
      category: 'IRONMAN',
      startMinute: 15 * 60 + 30,
      endMinute: 16 * 60 + 30,
      proofHint: 'Live photo at the gym / weights / workout mat',
    },
    {
      title: 'IRONMAN: Swim (1h)',
      category: 'IRONMAN',
      startMinute: 17 * 60,
      endMinute: 18 * 60,
      proofHint: 'Live photo of swimming pool, goggles, or swim cap',
    },
    {
      title: 'Sholat Maghrib',
      category: 'SHOLAT',
      startMinute: prayers.maghribMinute,
      endMinute: prayers.isyaMinute - 10,
      proofHint: 'Live photo of sajadah / prayer space',
    },
    {
      title: 'Startup: Build & Ship',
      category: 'STARTUP',
      startMinute: 19 * 60,
      endMinute: 21 * 60,
      proofHint: 'Live photo of laptop, code, or product work',
    },
    {
      title: 'Sholat Isya',
      category: 'SHOLAT',
      startMinute: prayers.isyaMinute,
      endMinute: 22 * 60,
      proofHint: 'Live photo of sajadah / prayer space',
    },
  ];
}

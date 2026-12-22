// Converte um treino da Polar (AccessLink v3, GET /exercises/{id}?samples&route) para o formato do FLOWRITMO. Função pura — testada.
import { cumulative, elevationGain, estimateCalories, maxSpeed, previewCoords } from './geo';
import type { ActivityType, TrackPoint } from './types';

type RoutePoint = { latitude?: number; longitude?: number; time?: string; altitude?: number };
type SampleSet = { recording_rate?: number; sample_type?: string | number; data?: string };
export type PolarExercise = {
  id?: string;
  start_time?: string; // hora local, sem fuso: "2026-12-20T06:10:00"
  start_time_utc_offset?: number; // minutos
  duration?: string; // ISO 8601: "PT24M20S"
  calories?: number;
  distance?: number;
  heart_rate?: { average?: number; maximum?: number };
  sport?: string;
  detailed_sport_info?: string;
  samples?: SampleSet[];
  route?: RoutePoint[];
};

/** "PT1H2M3.5S" → segundos */
export function isoDuration(s?: string): number {
  if (!s) return 0;
  const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?/.exec(s);
  if (!m) return 0;
  return (+(m[1] || 0)) * 86400 + (+(m[2] || 0)) * 3600 + (+(m[3] || 0)) * 60 + (+(m[4] || 0));
}

/** Hora local da Polar + offset → epoch ms (UTC). */
export function polarStart(local?: string, offsetMin?: number): number | null {
  if (!local) return null;
  const asUtc = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(local) ? local : `${local}Z`);
  if (Number.isNaN(asUtc)) return null;
  return /[zZ]|[+-]\d\d:?\d\d$/.test(local) ? asUtc : asUtc - (offsetMin ?? 0) * 60_000;
}

export function polarType(sport?: string, detail?: string): ActivityType {
  const k = `${sport || ''} ${detail || ''}`.toUpperCase();
  if (k.includes('TREADMILL')) return 'treadmill';
  if (k.includes('RUN')) return 'run';
  if (k.includes('CYCL') || k.includes('BIK')) return 'ride';
  if (k.includes('HIK') || k.includes('TREKK')) return 'hike';
  if (k.includes('WALK')) return 'walk';
  if (k.includes('STRENGTH') || k.includes('GYM')) return 'gym';
  return 'workout';
}

const TITLE: Record<ActivityType, string> = {
  run: 'Corrida da Polar',
  walk: 'Caminhada da Polar',
  ride: 'Pedal da Polar',
  hike: 'Trilha da Polar',
  treadmill: 'Esteira da Polar',
  workout: 'Treino da Polar',
  gym: 'Musculação da Polar',
};

function series(ex: PolarExercise, type: number): { rate: number; values: (number | null)[] } | null {
  const s = (ex.samples || []).find((x) => String(x.sample_type) === String(type) && x.data);
  if (!s) return null;
  return { rate: s.recording_rate || 1, values: s.data!.split(',').map((v) => (v === '' || v === 'NaN' ? null : Number(v))) };
}

export type PolarConverted = {
  type: ActivityType;
  title: string;
  start: number;
  end: number;
  distance: number;
  moving: number;
  elapsed: number;
  calories: number;
  avgHr: number | null;
  maxHr: number | null;
  elev: number;
  maxSpeed: number;
  track: TrackPoint[];
  hr: [number, number][];
  preview: string | null;
};

export function convertPolar(ex: PolarExercise, weightKg: number): PolarConverted | null {
  const start = polarStart(ex.start_time, ex.start_time_utc_offset);
  if (start == null) return null;
  const type = polarType(ex.sport, ex.detailed_sport_info);
  const elapsed = isoDuration(ex.duration);

  const alt = series(ex, 3); // altitude (m)
  const altAt = (sec: number) => {
    if (!alt) return null;
    const v = alt.values[Math.round(sec / alt.rate)];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  const track: TrackPoint[] = (ex.route || [])
    .filter((p) => typeof p.latitude === 'number' && typeof p.longitude === 'number')
    .map((p) => {
      const sec = isoDuration(p.time);
      return [start + sec * 1000, p.latitude!, p.longitude!, p.altitude ?? altAt(sec), null, 0] as TrackPoint;
    })
    .sort((a, b) => a[0] - b[0]);

  const hrS = series(ex, 0); // frequência cardíaca (bpm)
  const hr: [number, number][] = [];
  hrS?.values.forEach((v, i) => {
    if (typeof v === 'number' && v > 0) hr.push([start + i * hrS.rate * 1000, v]);
  });

  const hasTrack = track.length > 1;
  const distance = ex.distance ?? (hasTrack ? cumulative(track, type).dist.at(-1) ?? 0 : 0);
  return {
    type,
    title: TITLE[type],
    start,
    end: start + elapsed * 1000,
    distance,
    moving: elapsed,
    elapsed,
    calories: Math.round(ex.calories ?? estimateCalories(type, distance, elapsed, weightKg)),
    avgHr: ex.heart_rate?.average ? Math.round(ex.heart_rate.average) : null,
    maxHr: ex.heart_rate?.maximum ? Math.round(ex.heart_rate.maximum) : null,
    elev: hasTrack ? elevationGain(track) : 0,
    maxSpeed: hasTrack ? maxSpeed(track, type) : 0,
    track: hasTrack ? track : [],
    hr,
    preview: hasTrack ? JSON.stringify(previewCoords(track)) : null,
  };
}

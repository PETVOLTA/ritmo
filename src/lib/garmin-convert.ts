// Converte um treino que a Garmin empurrou (Activity Details) para o formato do FLOWRITMO. Função pura — testada.
import { cumulative, elevationGain, estimateCalories, previewCoords } from './geo';
import type { ActivityType, TrackPoint } from './types';

type Sample = {
  startTimeInSeconds?: number;
  latitudeInDegree?: number;
  longitudeInDegree?: number;
  elevationInMeters?: number;
  heartRate?: number;
  speedMetersPerSecond?: number;
};
type Summary = {
  activityType?: string;
  activityName?: string;
  startTimeInSeconds?: number;
  durationInSeconds?: number;
  distanceInMeters?: number;
  activeKilocalories?: number;
  averageHeartRateInBeatsPerMinute?: number;
  maxHeartRateInBeatsPerMinute?: number;
  totalElevationGainInMeters?: number;
  maxSpeedInMetersPerSecond?: number;
  movingDurationInSeconds?: number;
};
export type GarminPush = { summaryId?: string; summary?: Summary; samples?: Sample[] } & Summary;

export function garminType(t?: string): ActivityType {
  const k = (t || '').toUpperCase();
  if (k.includes('TREADMILL') || k === 'INDOOR_RUNNING') return 'treadmill';
  if (k.includes('RUN')) return 'run';
  if (k.includes('CYCL') || k.includes('BIKING') || k.includes('RIDE')) return 'ride';
  if (k.includes('HIK')) return 'hike';
  if (k.includes('WALK')) return 'walk';
  if (k.includes('STRENGTH')) return 'gym';
  return 'workout';
}

const TITLE: Record<ActivityType, string> = {
  run: 'Corrida do Garmin',
  walk: 'Caminhada do Garmin',
  ride: 'Pedal do Garmin',
  hike: 'Trilha do Garmin',
  treadmill: 'Esteira do Garmin',
  workout: 'Treino do Garmin',
  gym: 'Musculação do Garmin',
};

export type Converted = {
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

export function convertGarmin(p: GarminPush, weightKg: number): Converted | null {
  const s: Summary = p.summary || p;
  if (!s.startTimeInSeconds) return null;
  const type = garminType(s.activityType);
  const start = s.startTimeInSeconds * 1000;
  const elapsed = s.durationInSeconds ?? 0;
  const samples = p.samples || [];
  const track: TrackPoint[] = samples
    .filter((x) => typeof x.latitudeInDegree === 'number' && typeof x.longitudeInDegree === 'number' && x.startTimeInSeconds)
    .map((x) => [x.startTimeInSeconds! * 1000, x.latitudeInDegree!, x.longitudeInDegree!, x.elevationInMeters ?? null, x.speedMetersPerSecond ?? null, 0]);
  const hr: [number, number][] = samples.filter((x) => x.heartRate && x.startTimeInSeconds).map((x) => [x.startTimeInSeconds! * 1000, x.heartRate!]);
  const distance = s.distanceInMeters ?? (track.length > 1 ? cumulative(track, type).dist.at(-1) ?? 0 : 0);
  const moving = s.movingDurationInSeconds ?? elapsed;
  return {
    type,
    title: s.activityName ? `${s.activityName} (Garmin)` : TITLE[type],
    start,
    end: start + elapsed * 1000,
    distance,
    moving,
    elapsed,
    calories: Math.round(s.activeKilocalories ?? estimateCalories(type, distance, moving, weightKg)),
    avgHr: s.averageHeartRateInBeatsPerMinute ? Math.round(s.averageHeartRateInBeatsPerMinute) : null,
    maxHr: s.maxHeartRateInBeatsPerMinute ? Math.round(s.maxHeartRateInBeatsPerMinute) : null,
    elev: s.totalElevationGainInMeters ?? (track.length > 1 ? elevationGain(track) : 0),
    maxSpeed: s.maxSpeedInMetersPerSecond ?? 0,
    track: track.length > 1 ? track : [],
    hr,
    preview: track.length > 1 ? JSON.stringify(previewCoords(track)) : null,
  };
}

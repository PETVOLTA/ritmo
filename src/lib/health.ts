// Integração com o app Saúde da Apple.
// Lê: batimentos, calorias ativas, treinos do relógio (ex.: Haylou via Haylou Fun), VO₂máx, FC de repouso, peso e altura.
// Grava: os treinos feitos no FLOWRITMO (aparecem no Saúde e no anel de atividade).
import * as HK from '@kingstinct/react-native-healthkit';
import { Platform } from 'react-native';

import {
  activityByHealthUuid,
  getProfile,
  insertActivity,
  overlappingActivity,
  saveHeartRate,
  saveProfile,
  updateActivity,
} from './db';
import { estimateCalories } from './geo';
import type { Activity, ActivityType } from './types';

const ok = Platform.OS === 'ios';

const READ = [
  'HKQuantityTypeIdentifierHeartRate',
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierVO2Max',
  'HKQuantityTypeIdentifierBodyMass',
  'HKQuantityTypeIdentifierHeight',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKWorkoutTypeIdentifier',
] as const;

const SHARE = [
  'HKWorkoutTypeIdentifier',
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierDistanceCycling',
] as const;

let authorized = false;

export async function healthAvailable(): Promise<boolean> {
  if (!ok) return false;
  try {
    return await HK.isHealthDataAvailable();
  } catch {
    return false;
  }
}

export async function connectHealth(): Promise<boolean> {
  if (!ok) return false;
  try {
    if (!(await HK.isHealthDataAvailable())) return false;
    await HK.requestAuthorization({ toRead: READ, toShare: SHARE });
    authorized = true;
    saveProfile({ healthConnected: true });
    return true;
  } catch {
    return false;
  }
}

async function ensure(): Promise<boolean> {
  if (!ok || !getProfile().healthConnected) return false;
  if (authorized) return true;
  return connectHealth();
}

const range = (start: number, end: number, padMs = 60_000) => ({
  date: { startDate: new Date(start - padMs), endDate: new Date(end + padMs) },
});

// ---------- leitura ----------
export async function fetchHeartRate(startTs: number, endTs: number): Promise<[number, number][]> {
  if (!(await ensure())) return [];
  try {
    const samples = await HK.queryQuantitySamples('HKQuantityTypeIdentifierHeartRate', {
      limit: 0,
      ascending: true,
      unit: 'count/min',
      filter: range(startTs, endTs),
    });
    return samples
      .map((s) => [new Date(s.startDate).getTime(), Math.round(s.quantity)] as [number, number])
      .filter(([t, bpm]) => t >= startTs - 60_000 && t <= endTs + 60_000 && bpm > 30 && bpm < 240);
  } catch {
    return [];
  }
}

/** Calorias ativas (kcal) registradas pelo relógio/iPhone no intervalo. */
export async function fetchActiveEnergy(startTs: number, endTs: number): Promise<number> {
  if (!(await ensure())) return 0;
  try {
    const samples = await HK.queryQuantitySamples('HKQuantityTypeIdentifierActiveEnergyBurned', {
      limit: 0,
      unit: 'kcal',
      filter: range(startTs, endTs, 0),
    });
    return samples.reduce((s, x) => s + x.quantity, 0);
  } catch {
    return 0;
  }
}

type LatestId =
  | 'HKQuantityTypeIdentifierBodyMass'
  | 'HKQuantityTypeIdentifierHeight'
  | 'HKQuantityTypeIdentifierVO2Max'
  | 'HKQuantityTypeIdentifierRestingHeartRate';
async function latest(id: LatestId, unit: string) {
  try {
    const s = await HK.queryQuantitySamples(id, { limit: 1, ascending: false, unit });
    return s[0]?.quantity ?? null;
  } catch {
    return null;
  }
}

/** Peso e altura do app Saúde (para pré-preencher o cadastro). */
export async function fetchBody(): Promise<{ weight: number | null; heightCm: number | null }> {
  if (!(await ensure())) return { weight: null, heightCm: null };
  const [w, h] = await Promise.all([latest('HKQuantityTypeIdentifierBodyMass', 'kg'), latest('HKQuantityTypeIdentifierHeight', 'cm')]);
  return { weight: w ? Math.round(w * 10) / 10 : null, heightCm: h ? Math.round(h) : null };
}

export async function fetchFitness(): Promise<{ vo2max: number | null; restingHr: number | null }> {
  if (!(await ensure())) return { vo2max: null, restingHr: null };
  const [v, r] = await Promise.all([
    latest('HKQuantityTypeIdentifierVO2Max', 'ml/(kg*min)'),
    latest('HKQuantityTypeIdentifierRestingHeartRate', 'count/min'),
  ]);
  return { vo2max: v ? Math.round(v * 10) / 10 : null, restingHr: r ? Math.round(r) : null };
}

// ---------- treinos do relógio ----------
const A = HK.WorkoutActivityType;
function mapWorkoutType(t: number): ActivityType {
  switch (t) {
    case A.running:
      return 'run';
    case A.walking:
      return 'walk';
    case A.cycling:
      return 'ride';
    case A.hiking:
      return 'hike';
    default:
      return 'workout';
  }
}
function toWorkoutType(t: ActivityType) {
  switch (t) {
    case 'run':
    case 'treadmill':
      return A.running;
    case 'walk':
      return A.walking;
    case 'ride':
      return A.cycling;
    case 'hike':
      return A.hiking;
    default:
      return A.crossTraining;
  }
}

const TITLES: Record<ActivityType, string> = {
  run: 'Corrida do relógio',
  walk: 'Caminhada do relógio',
  ride: 'Pedal do relógio',
  hike: 'Trilha do relógio',
  treadmill: 'Esteira do relógio',
  workout: 'Treino do relógio',
};

type WorkoutJson = {
  uuid: string;
  startDate: string | Date;
  endDate: string | Date;
  workoutActivityType: number;
  duration?: { quantity: number } | number;
  totalDistance?: { quantity: number; unit: string };
  totalEnergyBurned?: { quantity: number; unit: string };
  sourceRevision?: { source?: { name?: string; bundleIdentifier?: string } };
};

/**
 * Importa treinos que o relógio gravou no app Saúde (não os feitos pelo próprio FLOWRITMO).
 * Se já existe uma atividade no mesmo horário (gravada no app e no relógio), só completa FC e calorias.
 * Retorna quantos treinos novos foram importados.
 */
export async function importWatchWorkouts(days = 30): Promise<number> {
  if (!(await ensure())) return 0;
  let added = 0;
  try {
    const since = Date.now() - days * 86400000;
    const workouts = await HK.queryWorkoutSamples({
      limit: 0,
      ascending: false,
      filter: { date: { startDate: new Date(since), endDate: new Date() } },
    });
    for (const w of workouts) {
      const json = w.toJSON() as unknown as WorkoutJson;
      const bundle = json.sourceRevision?.source?.bundleIdentifier ?? '';
      if (bundle.startsWith('com.flowritmo')) continue; // treino que nós mesmos gravamos
      if (activityByHealthUuid(json.uuid)) continue;
      const start = new Date(json.startDate).getTime();
      const end = new Date(json.endDate).getTime();
      const type = mapWorkoutType(json.workoutActivityType);
      const durS = typeof json.duration === 'number' ? json.duration : (json.duration?.quantity ?? (end - start) / 1000);
      const distM = json.totalDistance
        ? json.totalDistance.unit === 'km'
          ? json.totalDistance.quantity * 1000
          : json.totalDistance.quantity
        : 0;
      const kcal = json.totalEnergyBurned?.quantity ?? (await fetchActiveEnergy(start, end));
      const hr = await fetchHeartRate(start, end);

      const existing = overlappingActivity(start, end);
      if (existing) {
        updateActivity(existing.id, { health_uuid: json.uuid, ...(kcal ? { calories: Math.round(kcal) } : {}) });
        if (hr.length && !existing.avg_hr) saveHeartRate(existing.id, hr);
        continue;
      }
      const sourceName = json.sourceRevision?.source?.name;
      const id = insertActivity(
        {
          type,
          title: TITLES[type],
          description: sourceName ? `Importado de ${sourceName}` : '',
          start_ts: start,
          end_ts: end,
          distance: distM,
          moving_time: durS,
          elapsed_time: (end - start) / 1000,
          elev_gain: 0,
          max_speed: 0,
          calories: kcal ? Math.round(kcal) : estimateCalories(type, distM, durS, getProfile().weight),
          gear_id: null,
          effort: null,
          photo_uri: null,
          avg_hr: null,
          max_hr: null,
          manual: 1,
          preview: null,
          health_uuid: json.uuid,
          source: sourceName ?? 'Saúde',
        },
        null,
      );
      if (hr.length) saveHeartRate(id, hr);
      added++;
    }
  } catch {
    // sem permissão ou sem dados
  }
  return added;
}

/** Depois de salvar uma atividade: busca FC e calorias do relógio no mesmo horário. Retorna nº de amostras de FC. */
export async function syncActivityHeartRate(id: number, startTs: number, endTs: number): Promise<number> {
  const s = await fetchHeartRate(startTs, endTs);
  if (s.length) saveHeartRate(id, s);
  const kcal = await fetchActiveEnergy(startTs, endTs);
  if (kcal > 20) updateActivity(id, { calories: Math.round(kcal) });
  return s.length;
}

/** Grava no app Saúde um treino feito no FLOWRITMO. */
export async function saveToHealth(a: Activity): Promise<boolean> {
  if (!getProfile().saveToHealth || !(await ensure())) return false;
  try {
    const start = new Date(a.start_ts);
    const end = new Date(a.end_ts);
    const quantities: HK.QuantitySampleForSaving[] = [];
    if (a.calories > 0)
      quantities.push({
        quantityType: 'HKQuantityTypeIdentifierActiveEnergyBurned',
        quantity: a.calories,
        unit: 'kcal',
        startDate: start,
        endDate: end,
      });
    if (a.distance > 0)
      quantities.push({
        quantityType: a.type === 'ride' ? 'HKQuantityTypeIdentifierDistanceCycling' : 'HKQuantityTypeIdentifierDistanceWalkingRunning',
        quantity: a.distance,
        unit: 'm',
        startDate: start,
        endDate: end,
      });
    const w = await HK.saveWorkoutSample(toWorkoutType(a.type), quantities, start, end, {
      distance: a.distance || undefined,
      energyBurned: a.calories || undefined,
    });
    const uuid = (w?.toJSON?.() as unknown as { uuid?: string } | undefined)?.uuid;
    if (uuid) updateActivity(a.id, { health_uuid: uuid });
    return true;
  } catch {
    return false;
  }
}

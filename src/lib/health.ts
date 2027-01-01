// Integração com o app Saúde da Apple.
// Lê: batimentos, calorias ativas, treinos do relógio (ex.: Haylou via Haylou Fun), VO₂máx, FC de repouso, peso e altura.
// Grava: os treinos feitos no FLOWRITMO (aparecem no Saúde e no anel de atividade).
import * as HK from '@kingstinct/react-native-healthkit';
import { Platform } from 'react-native';

import {
  activitiesBetween,
  activityByHealthUuid,
  getProfile,
  insertActivity,
  kvGet,
  kvSet,
  overlappingActivity,
  saveHeartRate,
  saveProfile,
  setTrack,
  updateActivity,
} from './db';
import { addCross, crossDoRelogio, resumoCross, tituloTreino } from './cross';
import { cumulative, elevationGain, estimateCalories, maxSpeed, previewCoords } from './geo';
import { HYROX_LIVRE, type Activity, type ActivityType, type TrackPoint } from './types';
import { autoTitle } from './useData';
import { hyroxFromWatch } from './watch-hyrox';
import { planFromWatch } from './watch-plan';
import { applyPauses, isOwnWatchWorkout, parsePauses } from './watch-route';
import { findSentPlan } from './watch-sync';

const ok = Platform.OS === 'ios';

const READ = [
  'HKQuantityTypeIdentifierHeartRate',
  'HKQuantityTypeIdentifierActiveEnergyBurned',
  'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierVO2Max',
  'HKQuantityTypeIdentifierBodyMass',
  'HKQuantityTypeIdentifierHeight',
  'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierDistanceCycling',
  'HKWorkoutTypeIdentifier',
  'HKWorkoutRouteTypeIdentifier', // rota GPS dos treinos (Apple Watch, Garmin, Amazfit, Polar...)
] as const;
const AUTH_VERSION = 2; // aumente quando incluir tipos novos em READ/SHARE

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
    kvSet('healthAuthVersion', AUTH_VERSION);
    saveProfile({ healthConnected: true });
    return true;
  } catch {
    return false;
  }
}

async function ensure(): Promise<boolean> {
  if (!ok || !getProfile().healthConnected) return false;
  // tipos novos (ex.: rota GPS) precisam de um novo pedido de permissão, uma vez
  if (authorized && kvGet('healthAuthVersion', 1) >= AUTH_VERSION) return true;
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
    case A.traditionalStrengthTraining:
    case A.functionalStrengthTraining:
      return 'gym';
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
    case 'gym':
      return A.traditionalStrengthTraining;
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
  gym: 'Musculação do relógio',
};

type WorkoutJson = {
  uuid: string;
  startDate: string | Date;
  endDate: string | Date;
  workoutActivityType: number;
  duration?: { quantity: number; unit?: string } | number;
  totalDistance?: { quantity: number; unit: string };
  totalEnergyBurned?: { quantity: number; unit: string };
  metadata?: Record<string, unknown>;
  sourceRevision?: { source?: { name?: string; bundleIdentifier?: string } };
};

const toMeters = (q?: { quantity: number; unit: string }) =>
  !q ? 0 : q.unit === 'km' ? q.quantity * 1000 : q.unit === 'mi' ? q.quantity * 1609.34 : q.unit === 'ft' ? q.quantity * 0.3048 : q.quantity;
const toSeconds = (d: WorkoutJson['duration'], fallback: number) =>
  typeof d === 'number' ? d : !d ? fallback : d.unit === 'min' ? d.quantity * 60 : d.unit === 'hr' || d.unit === 'h' ? d.quantity * 3600 : d.quantity;

/** Nome bonito para tipos que não são corrida/caminhada/pedal/trilha. */
function workoutName(t: number): string | null {
  const names: [number | undefined, string][] = [
    [A.swimming, 'Natação'],
    [A.functionalStrengthTraining, 'Treino funcional'],
    [A.traditionalStrengthTraining, 'Musculação'],
    [A.highIntensityIntervalTraining, 'HIIT'],
    [A.crossTraining, 'Cross training'],
    [A.yoga, 'Yoga'],
    [A.elliptical, 'Elíptico'],
    [A.rowing, 'Remo'],
    [A.soccer, 'Futebol'],
    [A.tennis, 'Tênis'],
    [A.dance, 'Dança'],
    [A.coreTraining, 'Core'],
    [A.mixedCardio, 'Cardio'],
    [A.stairClimbing, 'Escada'],
  ];
  return names.find(([k]) => k === t)?.[1] ?? null;
}

export type ImportReport = { found: number; added: number; withRoute: number; updated: number; errors: number; sources: Record<string, number> };

/** Rota GPS gravada pelo relógio (Apple Watch, Garmin Connect, Zepp, Polar Flow, COROS...). */
async function routeOf(w: { getWorkoutRoutes?: () => Promise<readonly { locations: readonly { date: Date | string; latitude: number; longitude: number; altitude: number; speed: number; horizontalAccuracy: number }[] }[]> }): Promise<TrackPoint[]> {
  try {
    const routes = (await w.getWorkoutRoutes?.()) ?? [];
    const pts: TrackPoint[] = [];
    routes.forEach((r, seg) =>
      r.locations.forEach((l) => {
        if (l.horizontalAccuracy > 50) return; // ponto ruim
        pts.push([new Date(l.date).getTime(), l.latitude, l.longitude, l.altitude ?? null, l.speed >= 0 ? l.speed : null, seg]);
      }),
    );
    return pts.sort((a, b) => a[0] - b[0]);
  } catch {
    return [];
  }
}

let importing: Promise<ImportReport> | null = null;

/**
 * Importa os treinos que QUALQUER relógio/app gravou no app Saúde (Apple Watch, Garmin, Amazfit/Zepp,
 * Huawei, Polar, COROS, Suunto, Haylou Fun...), com rota GPS quando o relógio grava rota.
 * Não importa o que o próprio FLOWRITMO gravou. Se já existe treino no mesmo horário, só completa FC/calorias/rota.
 */
export function importWatchWorkouts(days = 30): Promise<ImportReport> {
  importing ??= doImport(days).finally(() => {
    importing = null;
  });
  return importing;
}

async function doImport(days: number): Promise<ImportReport> {
  const rep: ImportReport = { found: 0, added: 0, withRoute: 0, updated: 0, errors: 0, sources: {} };
  if (!(await ensure())) return rep;
  let workouts: Awaited<ReturnType<typeof HK.queryWorkoutSamples>> = [];
  try {
    workouts = await HK.queryWorkoutSamples({
      limit: 0,
      ascending: false,
      filter: { date: { startDate: new Date(Date.now() - days * 86400000), endDate: new Date() } },
    });
  } catch {
    rep.errors++;
    return rep;
  }
  for (const w of workouts) {
    try {
      const json = w.toJSON() as unknown as WorkoutJson;
      const bundle = json.sourceRevision?.source?.bundleIdentifier ?? '';
      const own = isOwnWatchWorkout(bundle, json.metadata); // gravado no nosso app do Apple Watch
      if (bundle.startsWith('com.flowritmo') && !own) continue; // treino que o app do iPhone salvou no Saúde
      const pauses = own ? parsePauses(json.metadata?.FlowritmoPausas) : [];
      const plan = own ? (hyroxFromWatch(json.metadata?.FlowritmoHyrox) ?? planFromWatch(json.metadata?.FlowritmoPlano, findSentPlan)) : null;
      const cross = own ? crossDoRelogio(json.metadata?.FlowritmoCross, new Date(json.startDate).getTime()) : null;
      rep.found++;
      const sourceName = json.sourceRevision?.source?.name ?? 'Saúde';
      rep.sources[sourceName] = (rep.sources[sourceName] ?? 0) + 1;

      const start = new Date(json.startDate).getTime();
      const end = new Date(json.endDate).getTime();
      let type = mapWorkoutType(json.workoutActivityType);
      if (type === 'run' && json.metadata?.HKIndoorWorkout) type = 'treadmill';
      const gpsType = type === 'run' || type === 'walk' || type === 'ride' || type === 'hike';

      const already = activityByHealthUuid(json.uuid);
      if (already) {
        // treino já importado antes, mas sem rota: tenta buscar a rota agora
        if (gpsType && !already.preview) {
          const track = applyPauses(await routeOf(w), pauses);
          if (track.length > 1) {
            setTrack(already.id, track);
            updateActivity(already.id, { preview: JSON.stringify(previewCoords(track)), elev_gain: elevationGain(track), max_speed: maxSpeed(track, type) });
            rep.withRoute++;
            rep.updated++;
          }
        }
        continue;
      }

      const durS = toSeconds(json.duration, (end - start) / 1000);
      const kcal = json.totalEnergyBurned?.quantity ?? (await fetchActiveEnergy(start, end));
      const hr = await fetchHeartRate(start, end);
      const track = gpsType ? applyPauses(await routeOf(w), pauses) : [];
      // funcional/HYROX: vale a soma das corridas; corrida com treino guiado: a distância medida
      const livre = own && !plan && !cross && !!json.metadata?.FlowritmoHyroxLivre; // HYROX livre: só o tempo
      const distM = cross || livre ? 0 : plan && type === 'workout' ? plan.distance : toMeters(json.totalDistance) || (track.length > 1 ? cumulative(track, type).dist.at(-1) ?? 0 : 0);

      const existing = overlappingActivity(start, end);
      if (existing) {
        updateActivity(existing.id, { health_uuid: json.uuid, ...(kcal ? { calories: Math.round(kcal) } : {}) });
        if (hr.length && !existing.avg_hr) saveHeartRate(existing.id, hr);
        rep.updated++;
        continue;
      }
      const special = type === 'workout' ? workoutName(json.workoutActivityType) : null;
      const id = insertActivity(
        {
          type,
          title: cross ? tituloTreino(cross) : plan ? plan.name : livre ? HYROX_LIVRE : own ? autoTitle(type, start) : special ? `${special} do relógio` : TITLES[type],
          description: cross ? resumoCross(cross) : own ? '' : `Importado de ${sourceName}`,
          start_ts: start,
          end_ts: end,
          distance: distM,
          moving_time: durS,
          elapsed_time: (end - start) / 1000,
          elev_gain: track.length > 1 ? elevationGain(track) : 0,
          max_speed: track.length > 1 ? maxSpeed(track, type) : 0,
          calories: kcal ? Math.round(kcal) : estimateCalories(type, distM, durS, getProfile().weight),
          gear_id: null,
          effort: null,
          photo_uri: null,
          avg_hr: null,
          max_hr: null,
          manual: own || track.length > 1 ? 0 : 1,
          preview: track.length > 1 ? JSON.stringify(previewCoords(track)) : null,
          health_uuid: json.uuid,
          guided: plan ? JSON.stringify({ name: plan.name, blocks: plan.blocks, laps: plan.laps }) : null,
          source: own ? 'gps' : sourceName, // 'gps' = gravado por nós: vale para Território e X1
        },
        track.length > 1 ? track : null,
      );
      if (hr.length) saveHeartRate(id, hr);
      if (cross) addCross({ ...cross, activityId: id });
      rep.added++;
      if (track.length > 1) rep.withRoute++;
    } catch {
      rep.errors++; // um treino com problema não impede os outros
    }
  }
  if (rep.added || rep.updated) kvSet('lastWatchImport', Date.now());
  return rep;
}

/** Depois de salvar uma atividade: busca FC e calorias do relógio no mesmo horário. Retorna nº de amostras de FC. */
export async function syncActivityHeartRate(id: number, startTs: number, endTs: number): Promise<number> {
  const s = await fetchHeartRate(startTs, endTs);
  if (s.length) saveHeartRate(id, s);
  const kcal = await fetchActiveEnergy(startTs, endTs);
  if (kcal > 20) updateActivity(id, { calories: Math.round(kcal) });
  return s.length;
}

/**
 * Relógios que não mandam o treino para o Saúde (ex.: Haylou) só mandam os batimentos — e às vezes
 * minutos/horas depois, quando o app do relógio sincroniza. Aqui, toda vez que o FLOWRITMO volta a abrir,
 * completamos sozinhos FC e calorias dos treinos recentes gravados no app que ainda estão sem batimentos.
 * Devolve os ids que ganharam FC (para subir a atualização para a nuvem).
 */
let backfilling = false;
export async function backfillRecentHeartRate(days = 3): Promise<number[]> {
  if (backfilling || !(await ensure())) return [];
  backfilling = true;
  const done: number[] = [];
  try {
    const now = Date.now();
    const recent = activitiesBetween(now - days * 86400000, now).filter((a) => !a.avg_hr && a.end_ts < now - 60_000);
    for (const a of recent) {
      try {
        const hr = await fetchHeartRate(a.start_ts, a.end_ts);
        if (hr.length < 2) continue;
        saveHeartRate(a.id, hr);
        const kcal = await fetchActiveEnergy(a.start_ts, a.end_ts);
        if (kcal > 20) updateActivity(a.id, { calories: Math.round(kcal) });
        done.push(a.id);
      } catch {
        // tenta de novo na próxima abertura
      }
    }
  } finally {
    backfilling = false;
  }
  return done;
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

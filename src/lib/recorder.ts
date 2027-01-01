// Gravação de atividade com GPS — funciona com a tela apagada (modo "location" em segundo plano).
// Os pontos vão para o SQLite a cada atualização, então nada se perde se o app fechar no meio.
import * as Location from 'expo-location';
import { prepareVoice, say } from './voice';
import * as TaskManager from 'expo-task-manager';
import { useSyncExternalStore } from 'react';

import { db, getProfile, kvGet, kvSet } from './db';
import { fmtDuration, fmtKm, fmtPace, haversine, maxPlausibleSpeed } from './geo';
import { beginGuided, endGuided, guidedResult, guidedView, inicioLivre, isGuided, skipStep, tickGuided } from './guided';
import { liveStart, liveStop, liveUpdate, type LiveData } from './live';
import { isPaceType, typeLabel, type ActivityType, type TrackPoint } from './types';
import { paceText, type Workout } from './workouts';

export const LOCATION_TASK = 'ritmo-location';
const MAX_ACCURACY_M = 30;

export type RecStatus = 'idle' | 'recording' | 'paused' | 'finished';

type Persisted = {
  status: RecStatus;
  type: ActivityType;
  startedAt: number;
  endedAt: number | null;
  seg: number;
  pausedMs: number;
  pauseStart: number | null;
  lastAnnouncedKm: number;
  foregroundOnly: boolean;
  hyrox?: boolean; // HYROX livre: só o tempo
};

const IDLE: Persisted = {
  status: 'idle',
  type: 'run',
  startedAt: 0,
  endedAt: null,
  seg: 0,
  pausedMs: 0,
  pauseStart: null,
  lastAnnouncedKm: 0,
  foregroundOnly: false,
};

// ---------- estado em memória ----------
let state: Persisted = kvGet<Persisted>('rec', IDLE);
let points: TrackPoint[] = loadLivePoints();
let distance = recomputeDistance();
let gpsAccuracy: number | null = null;
let version = 0;
const listeners = new Set<() => void>();
let fgSub: Location.LocationSubscription | null = null;

function loadLivePoints(): TrackPoint[] {
  return db
    .getAllSync<{ ts: number; lat: number; lon: number; alt: number | null; speed: number | null; seg: number }>(
      'SELECT ts, lat, lon, alt, speed, seg FROM live_points ORDER BY id',
    )
    .map((r) => [r.ts, r.lat, r.lon, r.alt, r.speed, r.seg]);
}

function recomputeDistance() {
  let d = 0;
  const vmax = maxPlausibleSpeed(state.type);
  for (let i = 1; i < points.length; i++) d += stepDistance(points[i - 1], points[i], vmax);
  return d;
}

function stepDistance(p: TrackPoint, q: TrackPoint, vmax: number) {
  if (p[5] !== q[5]) return 0;
  const dt = (q[0] - p[0]) / 1000;
  const step = haversine(p[1], p[2], q[1], q[2]);
  return dt > 0 && step / dt <= vmax ? step : 0;
}

function persist() {
  kvSet('rec', state);
}

function notify() {
  version++;
  listeners.forEach((l) => l());
}

// ---------- recebendo localizações ----------
function handleLocations(locs: Location.LocationObject[]) {
  if (!locs?.length) return;
  const last = locs[locs.length - 1];
  gpsAccuracy = last.coords.accuracy ?? null;
  if (state.status !== 'recording') {
    notify();
    return;
  }
  const vmax = maxPlausibleSpeed(state.type);
  for (const l of locs) {
    const acc = l.coords.accuracy ?? 999;
    if (acc > MAX_ACCURACY_M) continue;
    const prev = points[points.length - 1];
    if (prev && l.timestamp <= prev[0]) continue;
    const alt = l.coords.altitude ?? null;
    const spd = l.coords.speed != null && l.coords.speed >= 0 ? l.coords.speed : null;
    const p: TrackPoint = [l.timestamp, l.coords.latitude, l.coords.longitude, alt, spd, state.seg];
    db.runSync(
      'INSERT INTO live_points (ts, lat, lon, alt, speed, seg) VALUES (?,?,?,?,?,?)',
      p[0],
      p[1],
      p[2],
      p[3],
      p[4],
      p[5],
    );
    if (prev) distance += stepDistance(prev, p, vmax);
    points.push(p);
  }
  if (isGuided()) tickGuided(distance, activeSeconds(), currentSpeed());
  else maybeAnnounce();
  pushLive();
  notify();
}

// ---------- tela bloqueada (Live Activity) ----------
function liveData(): LiveData {
  const t = activeSeconds();
  const paused = state.status === 'paused';
  const speed = currentSpeed();
  const paceType = isPaceType(state.type);
  const nowPace = speed && speed > 0.3 ? (paceType ? fmtPace(1000 / speed) : `${(speed * 3.6).toFixed(1)}`) : '--:--';
  const timerFrom = paused ? null : Date.now() - t * 1000;
  const gv = guidedView(distance, t);
  if (gv) {
    const unit = gv.remainingUnit.startsWith('m ') ? ' m' : gv.remainingUnit.startsWith('km') ? ' km' : '';
    return {
      title: paused ? `${gv.label} · PAUSADO` : gv.label,
      metrics: [
        [`${gv.remaining}${unit}`, gv.finished ? 'concluído' : 'restantes'],
        [nowPace, gv.target ? `pace · alvo ${paceText(gv.target)}` : 'pace'],
        [fmtDuration(t), 'tempo total'],
      ],
      footer: gv.next ? `A seguir: ${gv.next}` : gv.name,
      progress: gv.progress,
      timerFrom,
    };
  }
  return {
    title: (state.hyrox ? 'HYROX' : typeLabel(state.type).toUpperCase()) + (paused ? ' · PAUSADO' : ''),
    metrics: [
      [fmtKm(distance), 'km'],
      [nowPace, paceType ? 'pace atual' : 'km/h'],
      [fmtDuration(t), 'tempo'],
    ],
    footer: 'FLOWRITMO',
    progress: null,
    timerFrom,
  };
}
function pushLive(force = false) {
  if (state.status === 'recording' || state.status === 'paused') liveUpdate(liveData(), force);
}

/** Com a tela aberta, chamado a cada segundo: etapas por tempo e a tela bloqueada andam mesmo sem GPS. */
export function guidedTick() {
  if (state.status !== 'recording') return;
  if (isGuided()) tickGuided(distance, activeSeconds(), currentSpeed());
  pushLive();
}
export function skipGuidedStep() {
  skipStep(distance, activeSeconds());
  pushLive(true);
  notify();
}
/** Distância e tempo da parte livre, quando a corrida começou por aquecimento. */
export function depoisDoAquecimento(): { distance: number; t: number } | null {
  const i = inicioLivre();
  return i ? { distance: Math.max(0, distance - i.dist), t: Math.max(0, activeSeconds() - i.t) } : null;
}
export function currentGuided() {
  return guidedView(distance, activeSeconds());
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data) return;
  // Se o iOS reabriu o app em segundo plano, o estado em memória é recarregado do banco
  if (state.status === 'idle' && kvGet<Persisted>('rec', IDLE).status !== 'idle') {
    state = kvGet<Persisted>('rec', IDLE);
    points = loadLivePoints();
    distance = recomputeDistance();
  }
  handleLocations(data.locations);
});

// ---------- voz ----------
function maybeAnnounce() {
  const profile = getProfile();
  if (!profile.voice) return;
  const every = Math.max(0.5, profile.voiceEveryKm || 1);
  // corrida livre depois do aquecimento: não anuncia o km que já passou
  const livre = inicioLivre();
  if (livre) state.lastAnnouncedKm = Math.max(state.lastAnnouncedKm, Math.floor(livre.dist / 1000 / every) * every);
  const km = Math.floor(distance / 1000 / every) * every;
  if (km <= 0 || km <= state.lastAnnouncedKm) return;
  state.lastAnnouncedKm = km;
  persist();
  const t = activeSeconds();
  const avg = livre && distance - livre.dist > 100 ? (t - livre.t) / ((distance - livre.dist) / 1000) : t / (distance / 1000);
  const [m, s] = fmtPace(avg).split(':');
  const dur = fmtDuration(t).split(':');
  const durText =
    dur.length === 3
      ? `${Number(dur[0])} hora${dur[0] === '1' ? '' : 's'} e ${Number(dur[1])} minutos`
      : `${Number(dur[0])} minutos e ${Number(dur[1])} segundos`;
  const kmText = Number.isInteger(km) ? `${km}` : km.toFixed(1).replace('.', ' vírgula ');
  void say(`${kmText} quilômetro${km === 1 ? '' : 's'}. Tempo, ${durText}. Pace médio${livre ? ' sem o aquecimento' : ''}, ${Number(m)} e ${Number(s)} por quilômetro.`);
}

// ---------- tempo ----------
export function activeSeconds(now = Date.now()): number {
  if (state.status === 'idle') return 0;
  const end = state.status === 'finished' && state.endedAt ? state.endedAt : now;
  const pausedNow = state.status === 'paused' && state.pauseStart ? end - state.pauseStart : 0;
  return Math.max(0, (end - state.startedAt - state.pausedMs - pausedNow) / 1000);
}

/** Pace/velocidade atual: últimos ~30 s do segmento atual. */
export function currentSpeed(): number | null {
  const n = points.length;
  if (n < 2) return null;
  const last = points[n - 1];
  if (Date.now() - last[0] > 15000) return 0;
  let d = 0;
  const vmax = maxPlausibleSpeed(state.type);
  let i = n - 1;
  while (i > 0 && last[0] - points[i - 1][0] <= 30000 && points[i - 1][5] === last[5]) {
    d += stepDistance(points[i - 1], points[i], vmax);
    i--;
  }
  const dt = (last[0] - points[i][0]) / 1000;
  return dt >= 5 ? d / dt : null;
}

// ---------- comandos ----------
async function ensurePermissions(): Promise<'always' | 'whenInUse' | 'denied'> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'denied';
  try {
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status === 'granted') return 'always';
  } catch {
    // segue só com "durante o uso"
  }
  return 'whenInUse';
}

async function startGps(foregroundOnly: boolean) {
  const opts = {
    accuracy: Location.Accuracy.BestForNavigation,
    distanceInterval: 3,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
  };
  if (!foregroundOnly) {
    try {
      const started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
      if (!started) await Location.startLocationUpdatesAsync(LOCATION_TASK, opts);
      return false;
    } catch {
      // sem permissão "Sempre": cai para o modo primeiro plano
    }
  }
  fgSub?.remove();
  fgSub = await Location.watchPositionAsync(opts, (l) => handleLocations([l]));
  return true;
}

async function stopGps() {
  fgSub?.remove();
  fgSub = null;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  } catch {
    // ignora
  }
}

/** Liga o GPS antes de começar, só para mostrar a precisão do sinal. */
export async function warmUp(): Promise<'always' | 'whenInUse' | 'denied'> {
  const perm = await ensurePermissions();
  if (perm === 'denied') return perm;
  if (state.status === 'idle' && !fgSub) {
    fgSub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 1 },
      (l) => {
        gpsAccuracy = l.coords.accuracy ?? null;
        notify();
      },
    );
  }
  return perm;
}

export async function coolDown() {
  if (state.status === 'idle') {
    fgSub?.remove();
    fgSub = null;
  }
}

/** Pede as permissões antes da contagem 3, 2, 1 (para o alerta não aparecer no meio dela). */
export async function prepare(useGps = true): Promise<'always' | 'whenInUse' | 'denied'> {
  void prepareVoice(); // áudio pronto para a voz falar com a tela bloqueada
  return useGps ? ensurePermissions() : 'always';
}

export async function start(type: ActivityType, useGps = true, workout: Workout | null = null): Promise<'ok' | 'denied' | 'foreground'> {
  const perm = useGps ? await ensurePermissions() : 'always';
  if (perm === 'denied') return 'denied';
  db.runSync('DELETE FROM live_points');
  points = [];
  distance = 0;
  kvSet('pendingGuided', null);
  state = { ...IDLE, status: 'recording', type, startedAt: Date.now(), foregroundOnly: false, hyrox: !!state.hyrox && type === 'workout' };
  fgSub?.remove();
  fgSub = null;
  if (workout) beginGuided(workout);
  else endGuided();
  liveStart(liveData());
  if (!useGps) {
    persist();
    notify();
    return 'ok';
  }
  // Mesmo só com "Durante o uso" o iPhone deixa continuar com a tela apagada, desde que comece com o app
  // aberto (aparece o aviso azul no topo). O modo que para com a tela apagada fica só de reserva.
  const fgOnly = await startGps(false);
  state.foregroundOnly = fgOnly;
  persist();
  notify();
  return fgOnly ? 'foreground' : 'ok';
}

export function pause() {
  if (state.status !== 'recording') return;
  state.status = 'paused';
  state.pauseStart = Date.now();
  persist();
  pushLive(true);
  notify();
}

export function resume() {
  if (state.status !== 'paused') return;
  state.pausedMs += Date.now() - (state.pauseStart ?? Date.now());
  state.pauseStart = null;
  state.seg += 1;
  state.status = 'recording';
  persist();
  pushLive(true);
  notify();
}

/** Encerra a gravação; os dados ficam guardados até salvar ou descartar. */
export async function finish() {
  if (state.status === 'paused') {
    state.pausedMs += Date.now() - (state.pauseStart ?? Date.now());
    state.pauseStart = null;
  }
  const final = liveData();
  state.status = 'finished';
  state.endedAt = Date.now();
  persist();
  liveStop({ ...final, title: 'TREINO FINALIZADO', footer: 'Salve no FLOWRITMO', timerFrom: null });
  kvSet('pendingGuided', guidedResult(distance, activeSeconds()));
  endGuided();
  await stopGps();
  notify();
}

export function discard() {
  db.runSync('DELETE FROM live_points');
  kvSet('pendingGuided', null);
  points = [];
  distance = 0;
  state = { ...IDLE };
  persist();
  liveStop();
  endGuided();
  void stopGps();
  notify();
}

/** Chamado ao abrir o app: se havia gravação em andamento, religa o GPS. */
export async function restoreIfNeeded() {
  const gpsType = state.type !== 'treadmill' && state.type !== 'workout' && state.type !== 'gym';
  if (gpsType && (state.status === 'recording' || state.status === 'paused')) {
    await startGps(state.foregroundOnly);
  }
}

export function setType(type: ActivityType, hyrox = false) {
  state.type = type;
  state.hyrox = hyrox && type === 'workout';
  if (state.status === 'idle') notify();
}

// ---------- leitura pelas telas ----------
export function getSnapshot() {
  return {
    version,
    status: state.status,
    type: state.type,
    hyrox: !!state.hyrox && state.type === 'workout',
    startedAt: state.startedAt,
    endedAt: state.endedAt,
    distance,
    pointsCount: points.length,
    gpsAccuracy,
    foregroundOnly: state.foregroundOnly,
  };
}
export function getPoints(): TrackPoint[] {
  return points;
}

let cached = getSnapshot();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useRecorder() {
  return useSyncExternalStore(subscribe, () => {
    if (cached.version !== version) cached = getSnapshot();
    return cached;
  });
}

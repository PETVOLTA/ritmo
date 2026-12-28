// Converte um treino do Amazfit (arquivo FIT já lido pelo servidor, formato enxuto) para o formato do FLOWRITMO. Função pura — testada.
import { cumulative, elevationGain, estimateCalories, maxSpeed, previewCoords } from './geo';
import type { ActivityType, TrackPoint } from './types';

/** [segundos desde o início, lat, lon, altitude, FC, velocidade m/s, cadência] */
export type ZeppPoint = [number, number | null, number | null, number | null, number | null, number | null, number | null];
export type ZeppWorkout = {
  inicio?: number; // epoch ms
  decorrido?: number;
  movimento?: number;
  distancia?: number | null;
  calorias?: number | null;
  fc_media?: number | null;
  fc_max?: number | null;
  subida?: number | null;
  vel_max?: number | null;
  esporte?: string | number | null;
  subesporte?: string | number | null;
  tipo?: string | null; // activityType da Zepp: OUTDOOR_RUN, TREADMILL…
  nome?: string | null;
  relogio?: string | null;
  pontos?: ZeppPoint[];
};

export function zeppType(w: Pick<ZeppWorkout, 'tipo' | 'esporte' | 'subesporte'>): ActivityType {
  const pick = (k: string): ActivityType | null => {
    if (k.includes('TREADMILL') || k.includes('INDOOR_RUN')) return 'treadmill';
    if (k.includes('RUN')) return 'run';
    if (k.includes('HIK') || k.includes('TREKK') || k.includes('MOUNTAINEER')) return 'hike';
    if (k.includes('WALK')) return 'walk';
    if (/CYCL|BIK|RIDING/.test(k) && !k.includes('MOTO') && !k.includes('HORSE')) return 'ride';
    if (k.includes('STRENGTH') || k.includes('WEIGHT')) return 'gym';
    return null;
  };
  return pick(String(w.tipo ?? '').toUpperCase()) ?? pick(`${w.esporte ?? ''} ${w.subesporte ?? ''}`.toUpperCase()) ?? 'workout';
}

const TITLE: Record<ActivityType, string> = {
  run: 'Corrida do Amazfit',
  walk: 'Caminhada do Amazfit',
  ride: 'Pedal do Amazfit',
  hike: 'Trilha do Amazfit',
  treadmill: 'Esteira do Amazfit',
  workout: 'Treino do Amazfit',
  gym: 'Musculação do Amazfit',
};

export function convertZepp(w: ZeppWorkout, weightKg: number) {
  const start = w.inicio;
  if (!start || !Number.isFinite(start)) return null;
  const type = zeppType(w);
  const pontos = Array.isArray(w.pontos) ? w.pontos : [];
  const elapsed = w.decorrido || pontos.at(-1)?.[0] || 0;
  if (elapsed < 1) return null;
  const moving = Math.min(w.movimento || elapsed, elapsed);
  const pts: TrackPoint[] = pontos.filter((p) => typeof p[1] === 'number' && typeof p[2] === 'number').map((p) => [start + p[0] * 1000, p[1]!, p[2]!, p[3], p[5], 0]);
  const track = pts.length > 1 ? pts : [];
  const hr: [number, number][] = pontos.filter((p) => p[4]).map((p) => [start + p[0] * 1000, p[4]!]);
  const distance = w.distancia ?? (track.length ? cumulative(track, type).dist.at(-1) ?? 0 : 0);
  return {
    type,
    title: w.nome?.trim() ? w.nome.trim().slice(0, 80) : TITLE[type],
    start,
    end: start + elapsed * 1000,
    distance,
    moving,
    elapsed,
    calories: Math.round(w.calorias ?? estimateCalories(type, distance, moving, weightKg)),
    avgHr: w.fc_media ? Math.round(w.fc_media) : hr.length ? Math.round(hr.reduce((s, x) => s + x[1], 0) / hr.length) : null,
    maxHr: w.fc_max ? Math.round(w.fc_max) : hr.length ? hr.reduce((m, x) => Math.max(m, x[1]), 0) : null,
    elev: w.subida ?? (track.length ? elevationGain(track) : 0),
    maxSpeed: track.length ? maxSpeed(track, type) : 0,
    track,
    hr,
    preview: track.length ? JSON.stringify(previewCoords(track)) : null,
  };
}

// Treinos gravados pelo app FLOWRITMO do Apple Watch (pasta ios-watch), que chegam pelo app Saúde.
import type { TrackPoint } from './types';

/** O treino veio do nosso app do relógio? (os que o iPhone salvou no Saúde não levam a marca) */
export function isOwnWatchWorkout(bundle: string, metadata?: Record<string, unknown>): boolean {
  return bundle.startsWith('com.flowritmo') && (metadata?.FlowritmoRelogio != null || bundle.includes('watchkitapp'));
}

/** "início-fim;início-fim" (ms) → pausas em ordem */
export function parsePauses(v: unknown): [number, number][] {
  if (typeof v !== 'string') return [];
  return v
    .split(';')
    .map((p) => p.split('-').map(Number) as [number, number])
    .filter(([a, b]) => a > 0 && b >= a)
    .sort((a, b) => a[0] - b[0]);
}

/** Tira os pontos gravados durante a pausa e começa um trecho novo depois dela (assim a pausa não conta nos parciais). */
export function applyPauses(track: TrackPoint[], pauses: [number, number][]): TrackPoint[] {
  if (!pauses.length) return track;
  return track
    .filter((p) => !pauses.some(([a, b]) => p[0] > a && p[0] < b))
    .map((p) => [p[0], p[1], p[2], p[3], p[4], p[5] + pauses.filter(([, b]) => p[0] >= b).length]);
}

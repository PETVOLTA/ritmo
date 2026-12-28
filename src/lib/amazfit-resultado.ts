// Tempo de cada etapa feito na página do Amazfit → resultado do treino guiado. Função pura, testada em tests/amazfit.test.ts.
import type { GuidedResult } from './guided';
import { hyroxFromWatch } from './watch-hyrox';
import { planFromWatch } from './watch-plan';
import type { Workout } from './workout-plan';

export type ResultadoAmazfit = { inicio: number; fim: number; feito: boolean; r: { v: number; d?: string; l: unknown[] } };

/** O relógio manda no mesmo formato do Apple Watch: HYROX da casa (com divisão) ou treino montado. */
export function lerResultado(d: ResultadoAmazfit | null | undefined, find: (key: string) => Workout | null): (GuidedResult & { distance: number }) | null {
  if (!d || typeof d !== 'object' || !d.r || !(d.fim >= d.inicio)) return null;
  const s = JSON.stringify(d.r);
  return d.r.d ? hyroxFromWatch(s) : planFromWatch(s, find);
}

/** O mesmo resultado chega de novo a cada etapa: a marca muda quando ele cresce. */
export const marcaResultado = (id: string, d: ResultadoAmazfit) => `${id}:${d.r?.l?.length ?? 0}`;

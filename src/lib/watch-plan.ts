// Treinos montados no iPhone ⇄ app do Apple Watch. Funções puras, testadas em tests/watch-plan.test.ts.
import type { GuidedResult, Lap } from './guided';
import { flatten, uid, type Block, type StepKind, type Workout } from './workout-plan';

const KINDS: StepKind[] = ['warmup', 'work', 'rest', 'cooldown', 'run', 'station'];

/** Muda quando o treino é editado: assim o resultado sempre volta com a versão que foi corrida. */
export function planKey(w: Workout): string {
  const s = JSON.stringify([w.name, w.tolerance, flatten(w).map((x) => [x.kind, x.label, x.dist, x.dur, x.pace, x.amount, x.st])]);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${w.id}:${h.toString(36)}`;
}

/** Pacote que o relógio entende (ios-watch/Planos.swift). */
export function encodePlans(list: Workout[], cross: unknown[] = []): string {
  return JSON.stringify({
    v: 1,
    w: list
      .map((w) => ({
        k: planKey(w),
        n: w.name,
        t: w.tolerance || 5,
        s: flatten(w).map((s) => [s.kind, s.label, s.dist ?? null, s.dist ? null : (s.dur ?? null), s.pace ?? null, s.amount ?? null, s.st ?? null]),
      }))
      .filter((w) => w.s.length),
    // WODs do Cross (ios-watch/Cross.swift); versões antigas do app do relógio ignoram
    ...(cross.length ? { c: cross } : {}),
  });
}

/** Resultado que o relógio grava junto do treino no app Saúde. `find` devolve o treino original pela chave. */
export function planFromWatch(v: unknown, find: (key: string) => Workout | null): (GuidedResult & { distance: number }) | null {
  if (typeof v !== 'string') return null;
  try {
    const j = JSON.parse(v) as { v: number; k: string; n: string; l: [StepKind, string, number | null, number, number, string | null][] };
    if (j.v !== 1 || typeof j.n !== 'string' || !Array.isArray(j.l) || !j.l.length) return null;
    let dist = 0;
    const laps: Lap[] = [];
    for (const [kind, label, target, time, meters, st] of j.l) {
      if (!KINDS.includes(kind) || typeof label !== 'string' || !(time >= 0) || !(meters >= 0)) return null;
      laps.push({ kind, label, target: target ?? null, startDist: dist, endDist: dist + meters, time, ...(st ? { st } : {}) });
      dist += meters;
    }
    // sem o original (app reinstalado, por exemplo), monta com o que foi feito
    const blocks: Block[] =
      find(j.k)?.blocks ??
      laps.map((l) => ({
        id: uid(),
        type: 'step',
        step: { id: uid(), kind: l.kind, name: l.label, dist: l.kind === 'station' ? null : Math.round(l.endDist - l.startDist), dur: l.kind === 'station' ? null : l.endDist > l.startDist ? null : Math.round(l.time), pace: l.target, ...(l.st ? { st: l.st } : {}) },
      }));
    return { name: j.n, blocks, laps, distance: dist };
  } catch {
    return null;
  }
}

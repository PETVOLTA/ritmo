// HYROX feito no app do Apple Watch: o relógio manda os trechos junto do treino (ios-watch/Hyrox.swift)
// e aqui eles viram o mesmo resultado do HYROX feito no iPhone.
import type { GuidedResult, Lap } from './guided';
import { DIVISIONS, FORMATOS, hyroxWorkout, type Division, type Formato } from './hyrox';

export function hyroxFromWatch(v: unknown): (GuidedResult & { distance: number }) | null {
  if (typeof v !== 'string') return null;
  try {
    const j = JSON.parse(v) as { v: number; d: Division; f: Formato; l: [string, number, number][] };
    if (j.v !== 1 || !DIVISIONS.some((d) => d.key === j.d) || !FORMATOS.some((f) => f.key === j.f) || !Array.isArray(j.l) || !j.l.length) return null;
    const w = hyroxWorkout(j.d, j.f);
    if (j.l.length > w.blocks.length) return null;
    let dist = 0;
    const laps: Lap[] = [];
    for (let i = 0; i < j.l.length; i++) {
      const [key, time, meters] = j.l[i];
      const b = w.blocks[i];
      if (b.type !== 'step' || (b.step.st ?? 'run') !== key || !(time >= 0) || !(meters >= 0)) return null;
      laps.push({ kind: b.step.kind, label: b.step.name ?? '', target: null, startDist: dist, endDist: dist + meters, time, ...(b.step.st ? { st: b.step.st } : {}) });
      dist += meters;
    }
    return { name: w.name, blocks: w.blocks, laps, distance: dist };
  } catch {
    return null;
  }
}

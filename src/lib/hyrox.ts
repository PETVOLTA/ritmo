// HYROX: 8 × (1 km de corrida + 1 estação). Monta o treino guiado (corridas pelo GPS, estações por toque)
// e estima as calorias de cada trecho. Funções puras — testadas em tests/hyrox.test.ts.
import { estimateCalories } from './geo';
import type { Lap } from './guided';
import { uid, type Block, type Workout } from './workout-plan';

export type Division = 'open-m' | 'open-f' | 'pro-m' | 'pro-f';
export type Formato = 'completo' | 'meio' | 'estacoes';

export const DIVISIONS: { key: Division; label: string }[] = [
  { key: 'open-m', label: 'Open masculino' },
  { key: 'open-f', label: 'Open feminino' },
  { key: 'pro-m', label: 'Pro masculino' },
  { key: 'pro-f', label: 'Pro feminino' },
];
export const FORMATOS: { key: Formato; label: string; desc: string }[] = [
  { key: 'completo', label: 'Prova completa', desc: '8 km de corrida + 8 estações' },
  { key: 'meio', label: 'Meio HYROX', desc: '8 × 500 m + estações pela metade' },
  { key: 'estacoes', label: 'Só as estações', desc: 'As 8 estações em sequência, sem corrida' },
];

type Station = {
  key: string;
  name: string;
  /** quantidade na prova completa (m ou reps) */
  qty: number;
  unit: 'm' | 'reps';
  /** carga por divisão (texto) */
  load?: Record<Division, string>;
  /** MET (gasto relativo ao repouso) para estimar calorias */
  met: number;
  /** tempo médio (s) na prova completa, para a barra de evolução */
  est: number;
};

// Pesos da prova oficial (Open/Pro). Podem mudar de temporada para temporada — o atleta pode editar.
export const STATIONS: Station[] = [
  { key: 'ski', name: 'SkiErg', qty: 1000, unit: 'm', met: 9, est: 270 },
  { key: 'push', name: 'Sled Push', qty: 50, unit: 'm', met: 9, est: 210, load: { 'open-m': '152 kg', 'open-f': '102 kg', 'pro-m': '202 kg', 'pro-f': '152 kg' } },
  { key: 'pull', name: 'Sled Pull', qty: 50, unit: 'm', met: 8, est: 270, load: { 'open-m': '103 kg', 'open-f': '78 kg', 'pro-m': '153 kg', 'pro-f': '103 kg' } },
  { key: 'burpee', name: 'Burpee Broad Jump', qty: 80, unit: 'm', met: 8, est: 300 },
  { key: 'row', name: 'Remo', qty: 1000, unit: 'm', met: 8.5, est: 270 },
  { key: 'farmers', name: 'Farmers Carry', qty: 200, unit: 'm', met: 6, est: 120, load: { 'open-m': '2 × 24 kg', 'open-f': '2 × 16 kg', 'pro-m': '2 × 32 kg', 'pro-f': '2 × 24 kg' } },
  { key: 'lunges', name: 'Sandbag Lunges', qty: 100, unit: 'm', met: 7, est: 300, load: { 'open-m': '20 kg', 'open-f': '10 kg', 'pro-m': '30 kg', 'pro-f': '20 kg' } },
  { key: 'wallballs', name: 'Wall Balls', qty: 100, unit: 'reps', met: 8, est: 330, load: { 'open-m': '6 kg', 'open-f': '4 kg', 'pro-m': '9 kg', 'pro-f': '6 kg' } },
];
export const stationByKey = (k?: string) => STATIONS.find((s) => s.key === k) ?? null;
export const stationByName = (n?: string) => STATIONS.find((s) => s.name.toLowerCase() === (n || '').trim().toLowerCase()) ?? null;

/** Exercícios comuns em provas e treinos não oficiais (para escolher rápido ao editar uma estação). */
export const EXTRA_EXERCISES: { name: string; met: number }[] = [
  { name: 'Bike Erg', met: 8.5 },
  { name: 'Assault Bike', met: 10 },
  { name: 'Burpees', met: 8 },
  { name: 'Box Jump', met: 8 },
  { name: 'Thruster', met: 8 },
  { name: 'Kettlebell Swing', met: 9 },
  { name: 'Pular corda', met: 11 },
  { name: 'Agachamento', met: 6 },
  { name: 'Flexão', met: 8 },
  { name: 'Abdominal', met: 4 },
  { name: 'Corrida na esteira', met: 9 },
  { name: 'Shuttle run', met: 9 },
];
export const metOf = (st?: string, name?: string) =>
  stationByKey(st)?.met ?? stationByName(name)?.met ?? EXTRA_EXERCISES.find((e) => e.name.toLowerCase() === (name || '').trim().toLowerCase())?.met ?? 8;

const fmtQty = (q: number, unit: 'm' | 'reps') => (unit === 'm' ? `${q.toLocaleString('pt-BR')} m` : `${q} reps`);

export function stationAmount(st: Station, division: Division, half = false) {
  const q = half ? Math.round(st.qty / 2) : st.qty;
  return [fmtQty(q, st.unit), st.load?.[division]].filter(Boolean).join(' · ');
}

/** Monta o treino guiado de HYROX. */
export function hyroxWorkout(division: Division, formato: Formato): Workout {
  const half = formato === 'meio';
  const blocks: Block[] = [];
  STATIONS.forEach((st, i) => {
    if (formato !== 'estacoes') {
      blocks.push({ id: uid(), type: 'step', step: { id: uid(), kind: 'run', name: `Corrida ${i + 1}`, dist: half ? 500 : 1000, dur: null, pace: null } });
    }
    blocks.push({
      id: uid(),
      type: 'step',
      step: { id: uid(), kind: 'station', name: st.name, st: st.key, amount: stationAmount(st, division, half), est: half ? st.est / 2 : st.est, dist: null, dur: null, pace: null },
    });
  });
  const div = DIVISIONS.find((d) => d.key === division)?.label ?? '';
  const nome = formato === 'completo' ? 'HYROX' : formato === 'meio' ? 'Meio HYROX' : 'HYROX só estações';
  return { id: uid(), name: `${nome} · ${div}`, blocks, tolerance: 5, createdAt: Date.now(), hyrox: { division } };
}

export type TrechoKcal = { label: string; kind: 'run' | 'station' | 'other'; time: number; dist: number; kcal: number };

/** Calorias estimadas de cada trecho feito (corrida pela distância; estação por MET × peso × tempo). */
export function hyroxCalories(laps: Lap[], weightKg: number): { trechos: TrechoKcal[]; total: number; corrida: number; estacoes: number } {
  const w = weightKg > 0 ? weightKg : 70;
  const trechos = laps.map((l): TrechoKcal => {
    const dist = Math.max(0, l.endDist - l.startDist);
    if (l.kind === 'station') {
      return { label: l.label, kind: 'station', time: l.time, dist: 0, kcal: metOf(l.st, l.label) * w * (l.time / 3600) };
    }
    if (l.kind === 'run') return { label: l.label, kind: 'run', time: l.time, dist, kcal: estimateCalories('run', dist, l.time, w) };
    return { label: l.label, kind: 'other', time: l.time, dist, kcal: estimateCalories('run', dist, l.time, w) };
  });
  const sum = (k: TrechoKcal['kind']) => trechos.filter((t) => t.kind === k).reduce((a, t) => a + t.kcal, 0);
  const corrida = sum('run');
  const estacoes = sum('station');
  return { trechos, total: corrida + estacoes + sum('other'), corrida, estacoes };
}

/** Tempo total de corrida e de estações (s). */
export function hyroxSplit(laps: Lap[]) {
  const run = laps.filter((l) => l.kind === 'run').reduce((a, l) => a + l.time, 0);
  const st = laps.filter((l) => l.kind === 'station').reduce((a, l) => a + l.time, 0);
  return { run, stations: st, total: laps.reduce((a, l) => a + l.time, 0) };
}

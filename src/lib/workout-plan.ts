// Treinos personalizados — funções puras (sem banco), testadas em tests/workouts.test.ts.

export type StepKind = 'warmup' | 'work' | 'rest' | 'cooldown' | 'run' | 'station';
/**
 * Uma etapa: termina por distância (m) OU por tempo (s). Pace alvo em s/km (opcional).
 * Estação (HYROX/CrossFit): sem distância nem tempo — termina quando o atleta toca em "Terminei".
 */
export type Step = {
  id: string;
  kind: StepKind;
  dist: number | null;
  dur: number | null;
  pace: number | null;
  /** nome próprio da etapa (ex.: "Corrida 3", "SkiErg") */
  name?: string;
  /** chave da estação HYROX (ver hyrox.ts) */
  st?: string;
  /** o que fazer na estação (ex.: "1.000 m", "100 reps · 6 kg") */
  amount?: string;
  /** tempo estimado da estação, para a barra de evolução */
  est?: number;
};
export type Block =
  | { id: string; type: 'step'; step: Step }
  | { id: string; type: 'repeat'; times: number; steps: Step[]; skipLastRest: boolean };
export type Workout = { id: string; name: string; blocks: Block[]; tolerance: number; createdAt: number; hyrox?: { division: string }; /** só aquecimento: depois das etapas a gravação segue livre */ livreDepois?: boolean };

/** Etapa já "desenrolada" na ordem em que acontece. */
export type FlatStep = Step & { label: string; short: string; rep: number | null; reps: number | null };

export const KIND_LABEL: Record<StepKind, string> = {
  warmup: 'Aquecimento',
  work: 'Tiro',
  rest: 'Descanso',
  cooldown: 'Desaquecimento',
  run: 'Corrida',
  station: 'Estação',
};
export const KIND_COLOR: Record<StepKind, string> = {
  warmup: '#8B8E94',
  work: '#00F52A',
  rest: '#3B82F6',
  cooldown: '#8B8E94',
  run: '#00F52A',
  station: '#FFC24D',
};
const FREE_PACE = 360; // 6:00/km para estimar etapas sem pace alvo

export const uid = () => Math.random().toString(36).slice(2, 10);

export function newStep(kind: StepKind, patch: Partial<Step> = {}): Step {
  const base: Record<StepKind, Partial<Step>> = {
    warmup: { dist: 2000, pace: null },
    work: { dist: 400, pace: 230 },
    rest: { dist: 1000, pace: 420 },
    cooldown: { dist: 1000, pace: null },
    run: { dist: 1000, pace: null },
    station: { est: 300 },
  };
  return { id: uid(), kind, dist: null, dur: null, pace: null, ...base[kind], ...patch };
}

/** O exemplo do Paulo: 7 tiros de 400 m a 3:50, descanso de 1 km a 7:00. */
export function exampleWorkout(): Workout {
  return {
    id: uid(),
    name: '7 tiros de 400 m',
    tolerance: 5,
    createdAt: Date.now(),
    blocks: [
      { id: uid(), type: 'step', step: newStep('warmup') },
      { id: uid(), type: 'repeat', times: 7, skipLastRest: true, steps: [newStep('work'), newStep('rest')] },
      { id: uid(), type: 'step', step: newStep('cooldown') },
    ],
  };
}

export function flatten(w: Workout): FlatStep[] {
  const out: FlatStep[] = [];
  for (const b of w.blocks) {
    if (b.type === 'step') {
      const name = b.step.name || KIND_LABEL[b.step.kind];
      out.push({ ...b.step, label: name, short: name, rep: null, reps: null });
      continue;
    }
    for (let i = 1; i <= b.times; i++) {
      b.steps.forEach((s, j) => {
        const last = i === b.times && j === b.steps.length - 1;
        if (last && b.skipLastRest && s.kind === 'rest' && b.steps.length > 1) return;
        const name = KIND_LABEL[s.kind];
        out.push({ ...s, label: `${name} ${i} de ${b.times}`, short: `${name[0]}${i}/${b.times}`, rep: i, reps: b.times });
      });
    }
  }
  return out;
}

/** Duração estimada de uma etapa em segundos (para a barra de evolução e o resumo). */
export function isStation(s: Step) {
  return s.kind === 'station';
}
export function stepSeconds(s: Step): number {
  if (isStation(s)) return s.est ?? 300;
  if (s.dur) return s.dur;
  return ((s.dist ?? 0) / 1000) * (s.pace ?? FREE_PACE);
}
export function stepMeters(s: Step): number {
  if (isStation(s)) return 0;
  if (s.dist) return s.dist;
  return s.dur && s.pace ? (s.dur / s.pace) * 1000 : s.dur ? (s.dur / FREE_PACE) * 1000 : 0;
}
export function totals(w: Workout) {
  const f = flatten(w);
  return { steps: f.length, meters: f.reduce((a, s) => a + stepMeters(s), 0), seconds: f.reduce((a, s) => a + stepSeconds(s), 0) };
}

// ---------- textos ----------
export function paceText(p: number | null) {
  if (!p) return 'livre';
  return `${Math.floor(p / 60)}:${String(Math.round(p % 60)).padStart(2, '0')}`;
}
export function distText(m: number) {
  return m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 1 : 0).replace('.', ',')} km` : `${Math.round(m)} m`;
}
export function durText(s: number) {
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return r ? `${m}:${String(r).padStart(2, '0')}` : `${m} min`;
}
export function stepText(s: Step) {
  if (isStation(s)) return s.amount || 'termina quando você tocar em Terminei';
  const amount = s.dist ? distText(s.dist) : durText(s.dur ?? 0);
  return s.pace ? `${amount} · pace ${paceText(s.pace)} /km` : `${amount} · ritmo livre`;
}
/** Fala em português: "400 metros a 3 e 50 por quilômetro". */
export function stepSpeech(s: FlatStep) {
  if (isStation(s)) return `${s.label}. ${(s.amount || '').replace(/·/g, ',')}. Quando terminar, toque em terminei.`;
  const amount = s.dist
    ? s.dist >= 1000
      ? `${String(+(s.dist / 1000).toFixed(1)).replace('.', ' vírgula ')} quilômetro${s.dist === 1000 ? '' : 's'}`
      : `${s.dist} metros`
    : `${Math.round((s.dur ?? 0) / 60)} minutos`;
  const pace = s.pace ? `, a ${paceSpeech(s.pace)} por quilômetro` : s.kind === 'warmup' ? '' : ', ritmo livre';
  return `${s.label}. ${amount}${pace}.`;
}
/** Pace falado: 230 → "3 e 50"; 420 → "7 minutos". */
export function paceSpeech(p: number) {
  const m = Math.floor(p / 60);
  const sec = Math.round(p % 60);
  return sec ? `${m} e ${sec}` : `${m} minutos`;
}
/** Lê "3:50", "350", "3.50" → segundos por km. */
export function parsePace(t: string): number | null {
  const m = t.trim().match(/^(\d{1,2})[:.,h]?(\d{2})$/);
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v >= 120 && v <= 1200 && Number(m[2]) < 60 ? v : null;
}


// Aquecimentos prontos (500 m, 1 km, 2 km) e o montado pela pessoa, sempre no ritmo de quem corre.
// Funções puras, testadas em tests/warmup.test.ts.
import { riegel } from './geo';
import { newStep, stepSeconds, uid, type Block, type Step, type Workout } from './workout-plan';

export type Forca = 'leve' | 'solto' | 'medio' | 'forte';
export type AquecKey = '500' | '1k' | '2k' | 'meu';
export type Trecho = { dist: number; forca: Forca };

export const FORCAS: Record<Forca, { nome: string; dica: string; cor: string; fator: number }> = {
  leve: { nome: 'Leve', dica: 'Bem leve, dá pra conversar', cor: '#5C9EFF', fator: 1.4 },
  solto: { nome: 'Solto', dica: 'Soltando o ritmo', cor: '#00F52A', fator: 1.2 },
  medio: { nome: 'Médio', dica: 'Já começando a puxar', cor: '#FFD60A', fator: 1.12 },
  forte: { nome: 'Forte', dica: 'Forte, sem dar o máximo', cor: '#FFB020', fator: 1.05 },
};

export const PRONTOS: Record<Exclude<AquecKey, 'meu'>, { nome: string; para: string; trechos: Trecho[]; aceleracoes: number }> = {
  '500': { nome: '500 m', para: 'Bom antes de uma corrida leve', trechos: [{ dist: 300, forca: 'leve' }, { dist: 200, forca: 'solto' }], aceleracoes: 0 },
  '1k': { nome: '1 km', para: 'Bom antes de uma corrida em ritmo constante', trechos: [{ dist: 400, forca: 'leve' }, { dist: 300, forca: 'solto' }, { dist: 300, forca: 'forte' }], aceleracoes: 0 },
  '2k': { nome: '2 km', para: 'Bom antes de tiros ou de uma prova', trechos: [{ dist: 1200, forca: 'leve' }, { dist: 400, forca: 'medio' }], aceleracoes: 4 },
};
export const MEU_PADRAO: Trecho[] = [{ dist: 400, forca: 'leve' }, { dist: 400, forca: 'solto' }];

/** Pace do trecho a partir do ritmo de limiar (s/km), de 5 em 5 s. Sem histórico, vai só pela sensação. */
export function paceDoTrecho(forca: Forca, limiar: number | null): number | null {
  if (!limiar || limiar < 150 || limiar > 600) return null;
  return Math.min(660, Math.round((limiar * FORCAS[forca].fator) / 5) * 5);
}

const etapa = (name: string, dist: number, pace: number | null): Step => newStep('warmup', { name, dist, dur: null, pace });

export function etapasAquecimento(key: AquecKey, limiar: number | null, meu: Trecho[] = MEU_PADRAO): Step[] {
  const def = key === 'meu' ? { trechos: meu, aceleracoes: 0 } : PRONTOS[key];
  const out = def.trechos.filter((t) => t.dist > 0).map((t) => etapa(`Aquecimento ${FORCAS[t.forca].nome.toLowerCase()}`, t.dist, paceDoTrecho(t.forca, limiar)));
  // acelerações curtas: 60 m crescendo + 40 m soltando (sem pace: em 60 m o GPS não mede direito)
  for (let i = 1; i <= def.aceleracoes; i++) {
    out.push(etapa(`Aceleração ${i} de ${def.aceleracoes}`, 60, null));
    out.push(etapa('Solta o corpo', 40, null));
  }
  return out;
}

export const metrosAquecimento = (steps: Step[]) => steps.reduce((t, s) => t + (s.dist ?? 0), 0);
export const minutosAquecimento = (steps: Step[]) => Math.max(1, Math.round(steps.reduce((t, s) => t + stepSeconds(s.pace ? s : { ...s, pace: 420 }), 0) / 60));

const blocos = (steps: Step[]): Block[] => steps.map((step) => ({ id: uid(), type: 'step', step }));

export const temAquecimento = (w: Workout) => {
  const b = w.blocks[0];
  return !!b && (b.type === 'step' ? b.step.kind === 'warmup' : b.steps[0]?.kind === 'warmup');
};
/** Tira o aquecimento do começo do treino (só as etapas soltas; nunca mexe nos tiros). */
export function semAquecimento(w: Workout): Workout {
  let i = 0;
  while (i < w.blocks.length) {
    const b = w.blocks[i];
    if (b.type !== 'step' || b.step.kind !== 'warmup') break;
    i++;
  }
  return i ? { ...w, blocks: w.blocks.slice(i) } : w;
}
export const comAquecimento = (w: Workout, steps: Step[]): Workout => {
  const base = semAquecimento(w);
  return { ...base, blocks: [...blocos(steps), ...base.blocks] };
};
/** Corrida livre que começa pelo aquecimento: terminadas as etapas, segue gravando sem guia. */
export const livreComAquecimento = (steps: Step[]): Workout => ({ id: uid(), name: 'Corrida livre', tolerance: 15, createdAt: Date.now(), blocks: blocos(steps), livreDepois: true });

/** Melhor esforço de onde saiu o ritmo: explica para a pessoa de onde veio a conta. */
export function origemDoRitmo<T extends { label: string; meters: number; time: number }>(best: T[]): T | null {
  let melhor: T | null = null;
  let pace = Infinity;
  for (const b of best) {
    if (b.meters < 1000) continue;
    const p = riegel(b.time, b.meters, 10000) / 10;
    if (p < pace) {
      pace = p;
      melhor = b;
    }
  }
  return melhor;
}

/** Pace (s/km) só da parte principal de um treino com aquecimento (sem aquecer nem desaquecer); null se não dá para separar. */
export function paceSemAquecimento(g: { laps: { kind: string; startDist: number; endDist: number; time: number }[] } | null | undefined): number | null {
  const laps = g?.laps ?? [];
  if (!laps.some((l) => l.kind === 'warmup') || laps.some((l) => l.kind === 'station')) return null;
  const main = laps.filter((l) => l.kind !== 'warmup' && l.kind !== 'cooldown');
  const m = main.reduce((t, l) => t + l.endDist - l.startDist, 0);
  const s = main.reduce((t, l) => t + l.time, 0);
  return m >= 200 && s > 0 ? s / (m / 1000) : null;
}

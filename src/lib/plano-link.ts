// Treino que vai de uma pessoa para outra (personal → aluno). O que chega de fora é conferido campo a campo aqui.
import { exercicioByName, focoDaFicha, GRUPOS, type Ficha, type Grupo, type ItemFicha } from './academia-plan';
import { lerWod, nomeWod, type Wod } from './cross-plan';
import { uid, type Block, type Step, type StepKind, type Workout } from './workout-plan';

export const SITE_TREINO = 'https://easytime-henna.vercel.app/flowritmo/t/';
export type FichaPlano = { dia: number | null; ficha: Ficha };
export type Plano = { v: 1; tipo: 'academia' | 'corrida' | 'cross'; nome: string; de: string; fichas: FichaPlano[]; corrida: Workout | null; wod?: Wod | null };

const texto = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const num = (x: unknown, min: number, max: number): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : null);
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const lista = (x: unknown, max: number): unknown[] => (Array.isArray(x) ? x.slice(0, max) : []);
const TIPOS_ETAPA: StepKind[] = ['warmup', 'work', 'rest', 'cooldown', 'run', 'station'];

function lerItem(x: unknown): ItemFicha | null {
  const o = obj(x);
  const name = texto(o.name, 60);
  if (!name) return null;
  const g = GRUPOS.includes(o.group as Grupo) ? (o.group as Grupo) : (exercicioByName(name)?.group ?? null);
  return { id: uid(), name, group: g, sets: Math.round(num(o.sets, 1, 20) ?? 3), reps: texto(o.reps, 16) || '10', kg: num(o.kg, 0.1, 1000), rest: Math.round(num(o.rest, 0, 900) ?? 60) };
}
function lerEtapa(x: unknown): Step | null {
  const o = obj(x);
  if (!TIPOS_ETAPA.includes(o.kind as StepKind)) return null;
  const s: Step = { id: uid(), kind: o.kind as StepKind, dist: num(o.dist, 1, 200000), dur: num(o.dur, 1, 36000), pace: num(o.pace, 100, 1500) };
  if (s.kind !== 'station' && s.dist == null && s.dur == null) return null;
  if (texto(o.name, 40)) s.name = texto(o.name, 40);
  if (texto(o.st, 24)) s.st = texto(o.st, 24);
  if (texto(o.amount, 40)) s.amount = texto(o.amount, 40);
  const est = num(o.est, 1, 7200);
  if (est) s.est = est;
  return s;
}
function lerCorrida(x: unknown): Workout | null {
  const o = obj(x);
  const blocks = lista(o.blocks, 60).flatMap((b): Block[] => {
    const k = obj(b);
    if (k.type === 'step') {
      const step = lerEtapa(k.step);
      return step ? [{ id: uid(), type: 'step', step }] : [];
    }
    const steps = lista(k.steps, 12).flatMap((s) => lerEtapa(s) ?? []);
    return k.type === 'repeat' && steps.length ? [{ id: uid(), type: 'repeat', times: Math.round(num(k.times, 1, 60) ?? 1), steps, skipLastRest: k.skipLastRest === true }] : [];
  });
  if (!blocks.length) return null;
  const w: Workout = { id: uid(), name: texto(o.name, 60) || 'Treino', tolerance: num(o.tolerance, 1, 60) ?? 5, createdAt: Date.now(), blocks };
  const div = texto(obj(o.hyrox).division, 20);
  if (div) w.hyrox = { division: div };
  return w;
}

/** Confere o que veio do link. Ids são refeitos: importar duas vezes nunca passa por cima do que a pessoa tem. */
export function lerPlano(x: unknown): Plano | null {
  const o = obj(x);
  if (o.v !== 1) return null;
  const base = { v: 1 as const, nome: texto(o.nome, 60), de: texto(o.de, 40) };
  if (o.tipo === 'corrida') {
    const corrida = lerCorrida(o.corrida);
    return corrida ? { ...base, nome: base.nome || corrida.name, tipo: 'corrida', fichas: [], corrida } : null;
  }
  if (o.tipo === 'cross') {
    const wod = lerWod({ ...obj(o.wod), k: '' });
    return wod ? { ...base, nome: base.nome || nomeWod(wod), tipo: 'cross', fichas: [], corrida: null, wod } : null;
  }
  if (o.tipo !== 'academia') return null;
  const dias = new Set<number>();
  const fichas = lista(o.fichas, 14).flatMap((f): FichaPlano[] => {
    const p = obj(f);
    const q = obj(p.ficha);
    const items = lista(q.items, 40).flatMap((i) => lerItem(i) ?? []);
    if (!items.length) return [];
    let dia = num(p.dia, 0, 6);
    if (dia != null && (!Number.isInteger(dia) || dias.has(dia))) dia = null;
    if (dia != null) dias.add(dia);
    return [{ dia, ficha: { id: uid(), name: texto(q.name, 40) || 'Treino', focus: texto(q.focus, 60), items } }];
  });
  return fichas.length ? { ...base, nome: base.nome || 'Treino', tipo: 'academia', fichas, corrida: null } : null;
}

export const planoAcademia = (nome: string, de: string, fichas: FichaPlano[]): Plano => ({
  v: 1,
  tipo: 'academia',
  nome: nome.trim(),
  de: de.trim(),
  fichas: fichas.map((f) => ({ dia: f.dia, ficha: { ...f.ficha, focus: f.ficha.focus || focoDaFicha(f.ficha) } })),
  corrida: null,
});
export const planoCorrida = (w: Workout, de: string): Plano => ({ v: 1, tipo: 'corrida', nome: w.name, de: de.trim(), fichas: [], corrida: w });

export const planoCross = (w: Wod, de: string): Plano => ({ v: 1, tipo: 'cross', nome: nomeWod(w), de: de.trim(), fichas: [], corrida: null, wod: w });

/** Aceita o código sozinho, com espaços/traços, ou o link inteiro (até no meio da mensagem do WhatsApp). */
export function acharCodigo(t: string): string | null {
  const link = t.match(/\/t\/([0-9a-f]{10})\b/i) ?? t.match(/[?&]c=([0-9a-f]{10})\b/i);
  if (link) return link[1].toUpperCase();
  const so = t.trim().replace(/[\s-]/g, '');
  return /^[0-9a-f]{10}$/i.test(so) ? so.toUpperCase() : null;
}
export function mensagem(p: Plano, codigo: string): string {
  const oque = p.tipo === 'corrida' ? 'treino de corrida' : p.tipo === 'cross' ? 'WOD' : p.fichas.length > 1 ? 'treino da semana' : 'treino';
  return `${p.nome}\nSeu ${oque} no FLOWRITMO. Toque para ver e colocar no app:\n${SITE_TREINO}${codigo}`;
}

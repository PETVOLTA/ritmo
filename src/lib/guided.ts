// "Motor" do treino guiado: sabe em qual etapa você está, avisa por voz/vibração quando troca de etapa
// e quando o pace sai do alvo, e calcula a barra de evolução. Guardado no banco para sobreviver se o app fechar.
import * as Haptics from 'expo-haptics';
import { say as speak } from './voice';

import { kvGet, kvSet } from './db';
import { KIND_COLOR, distText, flatten, paceSpeech, paceText, stepSeconds, stepSpeech, type Block, type FlatStep, type StepKind, type Workout } from './workout-plan';

/** Etapa realizada (para compartilhar o treino e recortar aquecimento/desaquecimento). */
export type Lap = { kind: StepKind; label: string; target: number | null; startDist: number; endDist: number; time: number; st?: string };
/** O que fica salvo junto com a atividade quando foi um treino guiado. */
export type GuidedResult = { name: string; blocks: Block[]; laps: Lap[] };

type Guided = {
  active: boolean;
  name: string;
  tolerance: number;
  steps: FlatStep[];
  index: number; // etapa atual; === steps.length quando terminou
  stepStartDist: number;
  stepStartT: number;
  alert: 'ok' | 'fast' | 'slow' | null;
  lastAlertT: number;
  blocks?: Block[];
  laps?: Lap[];
  /** só aquecimento guiado: depois dele a gravação segue livre */
  free?: boolean;
};
const NONE: Guided = { active: false, name: '', tolerance: 5, steps: [], index: 0, stepStartDist: 0, stepStartT: 0, alert: null, lastAlertT: -999, blocks: [], laps: [] };

let g: Guided = kvGet<Guided>('guided', NONE);
const save = () => kvSet('guided', g);

function say(text: string) {
  void speak(text, 1.02);
}
function buzz(kind: 'step' | 'warn' | 'done') {
  const type =
    kind === 'warn' ? Haptics.NotificationFeedbackType.Warning : kind === 'done' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Success;
  void Haptics.notificationAsync(type).catch(() => null);
}

/** Aquecimento terminou e a pessoa já está na parte livre. */
const naParteLivre = () => g.active && !!g.free && g.index >= g.steps.length;
export function isGuided() {
  return g.active && !naParteLivre();
}
/** Onde a parte livre começou (para o pace médio não contar o aquecimento). */
export function inicioLivre(): { dist: number; t: number } | null {
  return naParteLivre() ? { dist: g.stepStartDist, t: g.stepStartT } : null;
}
export function guidedName() {
  return g.active ? g.name : null;
}

export function beginGuided(w: Workout) {
  const steps = flatten(w);
  if (!steps.length) return;
  g = { ...NONE, active: true, name: w.name, tolerance: w.tolerance || 5, steps, blocks: w.blocks, laps: [], free: !!w.livreDepois };
  save();
  say(g.free ? stepSpeech(steps[0]) : `Treino ${w.name}. ${stepSpeech(steps[0])}`);
}

export function endGuided() {
  g = { ...NONE };
  save();
}

function closeLap(distance: number, t: number) {
  const s = g.steps[g.index];
  if (!s) return;
  (g.laps ||= []).push({ kind: s.kind, label: s.label, target: s.pace, startDist: g.stepStartDist, endDist: distance, time: Math.max(0, t - g.stepStartT), st: s.st });
}

/** Resultado do treino guiado (etapas feitas), para salvar com a atividade. */
export function guidedResult(distance: number, t: number): GuidedResult | null {
  if (!g.active) return null;
  const laps = [...(g.laps || [])];
  const s = g.steps[g.index];
  if (s && (distance - g.stepStartDist > 10 || (s.kind === 'station' && t - g.stepStartT > 5)))
    laps.push({ kind: s.kind, label: s.label, target: s.pace, startDist: g.stepStartDist, endDist: distance, time: Math.max(0, t - g.stepStartT), st: s.st });
  if (naParteLivre() && distance - g.stepStartDist > 10)
    laps.push({ kind: 'run', label: 'Corrida livre', target: null, startDist: g.stepStartDist, endDist: distance, time: Math.max(0, t - g.stepStartT) });
  return { name: g.name, blocks: g.blocks || [], laps };
}

function goTo(index: number, distance: number, t: number, spoken = true) {
  if (index > g.index) closeLap(distance, t);
  g.index = index;
  g.stepStartDist = distance;
  g.stepStartT = t;
  g.alert = null;
  g.lastAlertT = t;
  save();
  if (!spoken) return;
  if (index >= g.steps.length) {
    buzz('done');
    if (g.free) {
      say('Aquecimento concluído. Agora é a sua corrida livre. Bom treino!');
      return;
    }
    say('Treino concluído! Mandou bem. Pode finalizar quando quiser.');
    return;
  }
  buzz('step');
  const s = g.steps[index];
  const next = g.steps[index + 1];
  const tail = s.kind === 'rest' && next ? ` A seguir, ${next.label.toLowerCase()}.` : '';
  say(stepSpeech(s) + tail);
}

export function skipStep(distance: number, t: number) {
  if (!g.active || g.index >= g.steps.length) return;
  goTo(g.index + 1, distance, t);
}

/** Chamado a cada atualização do GPS (e a cada segundo com a tela aberta). */
export function tickGuided(distance: number, t: number, speed: number | null) {
  if (!g.active || g.index >= g.steps.length) return;
  const s = g.steps[g.index];
  const doneDist = distance - g.stepStartDist;
  const doneT = t - g.stepStartT;
  if ((s.dist && doneDist >= s.dist) || (!s.dist && s.dur && doneT >= s.dur)) {
    goTo(g.index + 1, distance, t);
    return;
  }
  // alerta de pace: depois de 20 s e 50 m na etapa, no máximo a cada 25 s
  if (!s.pace || !speed || speed <= 0.5 || doneT < 20 || doneDist < 50) return;
  const pace = 1000 / speed;
  // no aquecimento ninguém precisa acelerar: só avisa se estiver rápido demais
  const aquecendo = s.kind === 'warmup';
  const tol = aquecendo ? Math.max(20, g.tolerance) : g.tolerance;
  const state = pace > s.pace + tol ? (aquecendo ? 'ok' : 'slow') : pace < s.pace - tol ? 'fast' : 'ok';
  if (state === g.alert && state === 'ok') return;
  if (state !== 'ok' && t - g.lastAlertT < 25) return;
  if (state === 'ok' && g.alert !== null && g.alert !== 'ok') {
    g.alert = 'ok';
    save();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => null);
    say('No ritmo.');
    return;
  }
  if (state === 'ok') {
    g.alert = 'ok';
    save();
    return;
  }
  g.alert = state;
  g.lastAlertT = t;
  save();
  buzz('warn');
  const now = paceSpeech(Math.round(pace));
  say(`${state === 'slow' ? 'Acelere' : 'Segura um pouco'}. Pace ${now}. Alvo ${paceSpeech(s.pace)}.`);
}

export type GuidedView = {
  name: string;
  finished: boolean;
  label: string;
  color: string;
  remaining: string; // "180" / "2:30"
  remainingUnit: string; // "m restantes" / "restantes"
  stepProgress: number; // 0..1
  target: number | null; // pace alvo s/km
  range: string | null; // "3:45 a 3:55"
  status: 'ok' | 'fast' | 'slow' | null;
  next: string | null;
  progress: number; // treino inteiro 0..1
  segs: { flex: number; color: string; fill: number }[];
  short: string; // "T3/7"
  /** estação: termina no toque em "Terminei" */
  manual: boolean;
  detail: string | null; // "100 reps · 6 kg"
};

export function guidedView(distance: number, t: number): GuidedView | null {
  if (!g.active || naParteLivre()) return null;
  const weights = g.steps.map((s) => Math.max(1, stepSeconds(s)));
  const total = weights.reduce((a, b) => a + b, 0);
  const finished = g.index >= g.steps.length;
  const s = finished ? null : g.steps[g.index];
  let part = 0;
  let remaining = '';
  let unit = '';
  if (s) {
    const doneDist = distance - g.stepStartDist;
    const doneT = t - g.stepStartT;
    if (s.kind === 'station') {
      part = Math.min(0.95, doneT / Math.max(30, stepSeconds(s)));
      remaining = `${Math.floor(doneT / 60)}:${String(Math.floor(doneT % 60)).padStart(2, '0')}`;
      unit = 'na estação';
    } else if (s.dist) {
      part = Math.min(1, doneDist / s.dist);
      const left = Math.max(0, s.dist - doneDist);
      remaining = left >= 1000 ? distText(left).replace(' km', '') : String(Math.round(left));
      unit = left >= 1000 ? 'km restantes' : 'm restantes';
    } else if (s.dur) {
      part = Math.min(1, doneT / s.dur);
      const left = Math.max(0, s.dur - doneT);
      remaining = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      unit = 'restantes';
    }
  }
  const folga = s?.kind === 'warmup' ? Math.max(20, g.tolerance) : g.tolerance;
  const doneW = weights.slice(0, g.index).reduce((a, b) => a + b, 0) + (s ? weights[g.index] * part : 0);
  const next = finished ? null : g.steps[g.index + 1];
  return {
    name: g.name,
    finished,
    label: s ? s.label.toUpperCase() : 'TREINO CONCLUÍDO',
    color: s ? KIND_COLOR[s.kind] : '#00F52A',
    remaining: s ? remaining : '✓',
    remainingUnit: s ? unit : '',
    stepProgress: part,
    target: s?.pace ?? null,
    range: s?.pace ? `${paceText(s.pace - folga)} a ${paceText(s.pace + folga)}` : null,
    status: s?.pace ? g.alert : null,
    next: next
      ? next.kind === 'station'
        ? `${next.label}${next.amount ? ` · ${next.amount}` : ''}`
        : `${next.label} · ${next.dist ? distText(next.dist) : `${Math.round((next.dur ?? 0) / 60)} min`}${next.pace ? ` a ${paceText(next.pace)}` : ''}`
      : finished
        ? null
        : g.free
          ? 'Corrida livre'
          : 'Fim do treino',
    progress: finished ? 1 : doneW / total,
    segs: g.steps.map((st, i) => ({ flex: weights[i], color: KIND_COLOR[st.kind], fill: i < g.index ? 1 : i === g.index ? part : 0 })),
    short: s ? s.short : 'Fim',
    manual: s?.kind === 'station',
    detail: s?.kind === 'station' ? (s.amount ?? null) : null,
  };
}

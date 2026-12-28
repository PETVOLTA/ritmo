// Treinos personalizados (ex.: 7 tiros de 400 m a 3:50 com 1 km de descanso a 7:00), guardados no iPhone.
// As funções puras ficam em workout-plan.ts; o "motor" que guia durante a corrida fica em guided.ts.
import { emitDataChange, kvGet, kvSet, personalRecords } from './db';
import { thresholdPace } from './geo';
import { etapasAquecimento, MEU_PADRAO, type AquecKey, type Trecho } from './warmup';
import { syncWatchPlans } from './watch-sync';
import { enviarTreinosAmazfit } from './amazfit';
import type { Workout } from './workout-plan';

export * from './workout-plan';

// ---------- guardados no iPhone ----------
export function listWorkouts(): Workout[] {
  return kvGet<Workout[]>('workouts', []);
}
export function getWorkout(id: string | null | undefined): Workout | null {
  return id ? listWorkouts().find((w) => w.id === id) ?? null : null;
}
function mandarParaRelogios() {
  syncWatchPlans();
  void enviarTreinosAmazfit().catch(() => null); // sem internet: vai na próxima abertura do app
}
export function saveWorkout(w: Workout) {
  const all = listWorkouts().filter((x) => x.id !== w.id);
  kvSet('workouts', [w, ...all]);
  mandarParaRelogios();
  emitDataChange();
}
export function deleteWorkout(id: string) {
  kvSet('workouts', listWorkouts().filter((x) => x.id !== id));
  mandarParaRelogios();
  if (selectedWorkoutId() === id) selectWorkout(null);
  emitDataChange();
}
/**
 * Treino escolhido para a próxima gravação (null = corrida livre). Fica só na memória, de propósito:
 * abriu o app de novo ou já usou o treino, volta para livre — ninguém começa um treino sem querer.
 */
let escolhido: string | null = null;
export function selectedWorkoutId(): string | null {
  return escolhido;
}
export function selectWorkout(id: string | null) {
  escolhido = id;
  emitDataChange();
}

// ---------- aquecimento ----------
/** Aquecimento da próxima gravação (também só na memória). */
let aquec: AquecKey | null = null;
export const aquecimentoEscolhido = () => aquec;
export function escolherAquecimento(k: AquecKey | null) {
  aquec = k;
  emitDataChange();
}
export const meuAquecimento = () => kvGet<Trecho[]>('warmupCustom', MEU_PADRAO);
export function salvarMeuAquecimento(t: Trecho[]) {
  kvSet('warmupCustom', t);
  emitDataChange();
}
/** Ritmo de limiar (s/km) tirado dos melhores tempos da pessoa; null se ainda não tem histórico. */
export const ritmoDeLimiar = () => thresholdPace(personalRecords('run'));
export const etapasDoAquecimento = (k: AquecKey) => etapasAquecimento(k, ritmoDeLimiar(), meuAquecimento());

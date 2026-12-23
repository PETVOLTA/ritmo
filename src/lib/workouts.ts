// Treinos personalizados (ex.: 7 tiros de 400 m a 3:50 com 1 km de descanso a 7:00), guardados no iPhone.
// As funções puras ficam em workout-plan.ts; o "motor" que guia durante a corrida fica em guided.ts.
import { emitDataChange, kvGet, kvSet } from './db';
import { syncWatchPlans } from './watch-sync';
import type { Workout } from './workout-plan';

export * from './workout-plan';

// ---------- guardados no iPhone ----------
export function listWorkouts(): Workout[] {
  return kvGet<Workout[]>('workouts', []);
}
export function getWorkout(id: string | null | undefined): Workout | null {
  return id ? listWorkouts().find((w) => w.id === id) ?? null : null;
}
export function saveWorkout(w: Workout) {
  const all = listWorkouts().filter((x) => x.id !== w.id);
  kvSet('workouts', [w, ...all]);
  syncWatchPlans();
  emitDataChange();
}
export function deleteWorkout(id: string) {
  kvSet('workouts', listWorkouts().filter((x) => x.id !== id));
  syncWatchPlans();
  if (selectedWorkoutId() === id) selectWorkout(null);
  emitDataChange();
}
/** Treino escolhido para a próxima gravação (null = treino livre). */
export function selectedWorkoutId(): string | null {
  return kvGet<string | null>('workoutSelected', null);
}
export function selectWorkout(id: string | null) {
  kvSet('workoutSelected', id);
  emitDataChange();
}

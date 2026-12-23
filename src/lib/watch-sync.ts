// Mantém os treinos montados sempre iguais no app do Apple Watch.
import { requireOptionalNativeModule } from 'expo';

import { kvGet, kvSet } from './db';
import { encodePlans, planKey } from './watch-plan';
import type { Workout } from './workout-plan';

const Relogio = requireOptionalNativeModule<{ enviarTreinos(json: string): void }>('Relogio');

/** Cópia dos treinos já mandados, para reconhecer o resultado mesmo se o treino for editado ou apagado depois. */
type Sent = { k: string; w: Workout }[];

export function syncWatchPlans() {
  if (!Relogio) return;
  try {
    const list = kvGet<Workout[]>('workouts', []).slice(0, 40);
    const now: Sent = list.map((w) => ({ k: planKey(w), w }));
    const old = kvGet<Sent>('watchPlans', []).filter((x) => !now.some((n) => n.k === x.k));
    kvSet('watchPlans', [...now, ...old].slice(0, 80));
    Relogio.enviarTreinos(encodePlans(list));
  } catch {
    // o relógio é um extra: nunca atrapalha o app
  }
}

export const findSentPlan = (key: string) => kvGet<Sent>('watchPlans', []).find((x) => x.k === key)?.w ?? null;

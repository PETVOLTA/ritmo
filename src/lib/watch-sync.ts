// Mantém os treinos montados sempre iguais no app do Apple Watch.
import { requireOptionalNativeModule } from 'expo';

import { classicos, melhorResultado, textoPlacar, wodParaRelogio, type RegistroCross, type Wod } from './cross-plan';
import { getActivity, getProfile, kvGet, kvSet } from './db';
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
    const meus = kvGet<Wod[]>('crossWods', []).slice(0, 40);
    const wods = [...meus, ...classicos(getProfile().sex === 'F').filter((c) => !meus.some((m) => m.id === c.id))];
    const feitos = kvGet<RegistroCross[]>('crossLog', []).filter((r) => r.activityId == null || getActivity(r.activityId));
    Relogio.enviarTreinos(encodePlans(list, wods.map((w) => {
      const m = melhorResultado(feitos, w);
      return { ...wodParaRelogio(w), ...(m ? { b: textoPlacar(w, m.placar) } : {}) };
    })));
  } catch {
    // o relógio é um extra: nunca atrapalha o app
  }
}

export const findSentPlan = (key: string) => kvGet<Sent>('watchPlans', []).find((x) => x.k === key)?.w ?? null;

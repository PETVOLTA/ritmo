// Cross guardado no iPhone: meus WODs, treino em andamento e resultados.
import { emitDataChange, getActivity, getProfile, kvGet, kvSet } from './db';
import { classicos, melhorResultado, type RegistroCross, type SessaoCross, type Wod } from './cross-plan';
import { syncWatchPlans } from './watch-sync';

export * from './cross-plan';

export const listWods = (): Wod[] => kvGet<Wod[]>('crossWods', []);
/** Clássicos que a pessoa ainda não editou (editou, vira um dos meus com o mesmo id e o recorde continua). */
export const listClassicos = (): Wod[] => {
  const meus = new Set(listWods().map((w) => w.id));
  return classicos(getProfile().sex === 'F').filter((w) => !meus.has(w.id));
};
export const getWod = (id: string): Wod | null => listWods().find((w) => w.id === id) ?? listClassicos().find((w) => w.id === id) ?? null;

function gravarWods(list: Wod[]) {
  kvSet('crossWods', list);
  emitDataChange();
  syncWatchPlans();
}
export function saveWod(w: Wod) {
  const all = listWods();
  gravarWods(all.some((x) => x.id === w.id) ? all.map((x) => (x.id === w.id ? w : x)) : [w, ...all]);
}
export const deleteWod = (id: string) => gravarWods(listWods().filter((w) => w.id !== id));

// ---------- treino em andamento (sobrevive se o app fechar) ----------
export const getCross = (): SessaoCross | null => kvGet<SessaoCross | null>('crossSession', null);
export const setCross = (s: SessaoCross | null) => kvSet('crossSession', s);

// ---------- resultados ----------
/** Do mais novo para o mais velho; some sozinho o que pertence a uma atividade apagada. */
export const historicoCross = (): RegistroCross[] => kvGet<RegistroCross[]>('crossLog', []).filter((r) => r.activityId == null || getActivity(r.activityId) != null);
export function addCross(r: RegistroCross) {
  kvSet('crossLog', [r, ...kvGet<RegistroCross[]>('crossLog', [])].sort((a, b) => b.ts - a.ts).slice(0, 500));
  emitDataChange();
  syncWatchPlans(); // recorde novo aparece no relógio
}
export const crossDaAtividade = (id: number): RegistroCross | null => kvGet<RegistroCross[]>('crossLog', []).find((r) => r.activityId === id) ?? null;
export const recordeDoWod = (w: Wod) => melhorResultado(historicoCross(), w);

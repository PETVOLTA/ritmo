// Academia guardada no iPhone: fichas, treino em andamento e histórico de cargas.
import { emitDataChange, getActivity, kvGet, kvSet } from './db';
import type { Ficha, Registro, Sessao } from './academia-plan';

export * from './academia-plan';

export function listFichas(): Ficha[] {
  return kvGet<Ficha[]>('gymFichas', []);
}
export function getFicha(id: string | null | undefined): Ficha | null {
  return id ? listFichas().find((f) => f.id === id) ?? null : null;
}
export function saveFicha(f: Ficha) {
  const all = listFichas();
  const i = all.findIndex((x) => x.id === f.id);
  if (i >= 0) all[i] = f;
  else all.push(f);
  kvSet('gymFichas', all);
  emitDataChange();
}
export function saveFichas(list: Ficha[]) {
  kvSet('gymFichas', list);
  emitDataChange();
}
export function deleteFicha(id: string) {
  kvSet('gymFichas', listFichas().filter((f) => f.id !== id));
  emitDataChange();
}

// ---------- treino em andamento (sobrevive se o app fechar) ----------
export function getSessao(): Sessao | null {
  return kvGet<Sessao | null>('gymSession', null);
}
export function setSessao(s: Sessao | null) {
  kvSet('gymSession', s);
}

// ---------- histórico ----------
/** Do mais novo para o mais velho; some sozinho o que pertence a uma atividade apagada. */
export function historico(): Registro[] {
  return kvGet<Registro[]>('gymLog', []).filter((r) => r.activityId == null || getActivity(r.activityId) != null);
}
export function addRegistro(r: Registro) {
  kvSet('gymLog', [r, ...kvGet<Registro[]>('gymLog', [])].slice(0, 500));
  emitDataChange();
}
export function registroDaAtividade(activityId: number): Registro | null {
  return kvGet<Registro[]>('gymLog', []).find((r) => r.activityId === activityId) ?? null;
}

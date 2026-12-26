// Liga a análise de tipo de corrida aos treinos guardados no iPhone.
import { effectiveMaxHr, getActivity, getGuided, getHeartRate, getProfile, getTrack, listActivities, personalRecords, updateActivity } from './db';
import { thresholdPace } from './geo';
import { analisarCorrida, type Analise, type TipoCorrida } from './tipo-corrida';

const limiar = () => thresholdPace(personalRecords('run'));

export function analiseDe(id: number, ritmo = limiar()): Analise | null {
  const a = getActivity(id);
  if (!a || (a.type !== 'run' && a.type !== 'treadmill')) return null;
  return analisarCorrida({ type: a.type, track: getTrack(id), hr: getHeartRate(id), maxHr: effectiveMaxHr(getProfile()), limiar: ritmo, laps: getGuided(id)?.laps });
}
/** Guarda o que o app achou; nunca passa por cima do que a pessoa escolheu. */
export function guardarTipo(id: number, tipo: TipoCorrida | null) {
  const a = getActivity(id);
  if (!a || a.tipo_por === 'pessoa' || (a.tipo_por === 'app' && (a.tipo ?? null) === tipo)) return;
  updateActivity(id, { tipo, tipo_por: 'app' });
}
export const escolherTipo = (id: number, tipo: TipoCorrida) => updateActivity(id, { tipo, tipo_por: 'pessoa' });
export function deixarOApp(id: number) {
  updateActivity(id, { tipo: null, tipo_por: null });
  guardarTipo(id, analiseDe(id)?.tipo ?? null);
}

let rodando = false;
/** Identifica os treinos que ainda não têm tipo, aos poucos para não travar a tela. */
export async function identificarTreinos() {
  if (rodando) return;
  rodando = true;
  try {
    const ritmo = limiar();
    for (const a of listActivities()) {
      if (a.tipo_por || (a.type !== 'run' && a.type !== 'treadmill')) continue;
      guardarTipo(a.id, analiseDe(a.id, ritmo)?.tipo ?? null);
      await new Promise((r) => setTimeout(r, 30));
    }
  } finally {
    rodando = false;
  }
}

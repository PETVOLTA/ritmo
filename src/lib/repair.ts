// Conserto único: treinos antigos em que o GPS parou no meio ficaram com tempo curto demais
// (3,94 km em 1:40). Refaz o tempo a partir do trajeto guardado e reenvia para a Matilha.
import { getActivity, getGuided, getProfile, getTrack, kvGet, kvSet, listActivities, updateActivity } from './db';
import { estimateCalories, movingTime } from './geo';
import { syncActivity } from './social';

export async function consertarTempos() {
  if (!kvGet<boolean>('tempoGpsOk', false)) {
    const ids: number[] = [];
    for (const a of listActivities()) {
      if (a.manual || (a.source && a.source !== 'gps') || a.distance <= 0) continue;
      const track = getTrack(a.id);
      if (track.length < 2) continue;
      const certo = Math.min(movingTime(track, a.type), a.elapsed_time || Infinity);
      if (certo < a.moving_time + 30) continue;
      const hyrox = getGuided(a.id)?.laps?.some((l) => l.kind === 'station');
      updateActivity(a.id, { moving_time: certo, ...(hyrox ? {} : { calories: estimateCalories(a.type, a.distance, certo, getProfile().weight) }) });
      ids.push(a.id);
    }
    kvSet('tempoGpsReenviar', ids);
    kvSet('tempoGpsOk', true);
  }
  // sem internet ou sem login: tenta de novo na próxima abertura
  const faltam: number[] = [];
  for (const id of kvGet<number[]>('tempoGpsReenviar', [])) {
    if (!getActivity(id)?.cloud_id) continue; // apagado, ou nunca foi para a Matilha
    const ok = await syncActivity(id).catch(() => null);
    if (!ok) faltam.push(id);
  }
  kvSet('tempoGpsReenviar', faltam);
}

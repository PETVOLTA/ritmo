// Conexão direta com a Polar (AccessLink): o atleta autoriza no Polar Flow e os treinos novos chegam sozinhos, com mapa e FC.
// O servidor (site do easytime na Vercel) guarda o token e recebe os avisos; aqui o app só importa os seus.
import * as WebBrowser from 'expo-web-browser';

import { emitDataChange, getProfile, insertActivity, kvGet, kvSet, overlappingActivity, saveHeartRate, updateActivity } from './db';
import { convertPolar, type PolarExercise } from './polar-convert';
import { supabase } from './supabase';

const SERVER = 'https://easytime-henna.vercel.app';
const RETURN = 'flowritmo://polar';

async function authHeader(): Promise<Record<string, string>> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) throw new Error('Entre na sua conta do FLOWRITMO para conectar a Polar.');
  return { Authorization: `Bearer ${token}` };
}

export async function polarStatus(): Promise<{ connected: boolean; since: string | null }> {
  if (!supabase) return { connected: false, since: null };
  const { data, error } = await supabase.rpc('polar_status');
  if (error || !data) return { connected: false, since: null };
  return data as { connected: boolean; since: string | null };
}

/** Abre a tela da Polar. Retorna true se o atleta autorizou. */
export async function connectPolar(): Promise<boolean> {
  const r = await fetch(`${SERVER}/api/polar/start`, { method: 'POST', headers: await authHeader() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(j.error || 'Não foi possível abrir a Polar agora. Tente de novo.');
  const res = await WebBrowser.openAuthSessionAsync(j.url, RETURN);
  if (res.type !== 'success') return false;
  const ok = new URL(res.url).searchParams.get('ok') === '1';
  if (ok) setPolarConnected(true);
  return ok;
}

export async function disconnectPolar() {
  await fetch(`${SERVER}/api/polar/disconnect`, { method: 'POST', headers: await authHeader() });
  setPolarConnected(false);
}

export function setPolarConnected(v: boolean) {
  if (kvGet<boolean>('polarConnected', false) === v) return;
  kvSet('polarConnected', v);
  emitDataChange();
}

/** Puxa os treinos que a Polar mandou e ainda não estão no iPhone. Retorna quantos entraram. */
export async function importPolar(): Promise<number> {
  if (!supabase || !kvGet<boolean>('polarConnected', false)) return 0;
  const { data, error } = await supabase.from('polar_activities').select('exercise_id,data').order('received_at', { ascending: true }).limit(200);
  if (error || !data?.length) return 0;
  const done = new Set(kvGet<string[]>('polarImported', []));
  const weight = getProfile().weight;
  let added = 0;
  for (const row of data as { exercise_id: string; data: PolarExercise }[]) {
    if (done.has(row.exercise_id)) continue;
    const c = convertPolar(row.data, weight);
    done.add(row.exercise_id);
    if (!c) continue;
    // o mesmo treino pode já ter vindo pelo app Saúde (sem mapa): completa em vez de duplicar
    const existing = overlappingActivity(c.start, c.end);
    if (existing) {
      if (c.hr.length && !existing.avg_hr) saveHeartRate(existing.id, c.hr);
      if (!existing.calories && c.calories) updateActivity(existing.id, { calories: c.calories });
      continue;
    }
    const id = insertActivity(
      {
        type: c.type,
        title: c.title,
        description: 'Importado do Polar Flow',
        start_ts: c.start,
        end_ts: c.end,
        distance: c.distance,
        moving_time: c.moving,
        elapsed_time: c.elapsed,
        elev_gain: c.elev,
        max_speed: c.maxSpeed,
        calories: c.calories,
        gear_id: null,
        effort: null,
        photo_uri: null,
        avg_hr: c.avgHr,
        max_hr: c.maxHr,
        manual: c.track.length ? 0 : 1,
        preview: c.preview,
        source: 'Polar',
      },
      c.track.length ? c.track : null,
    );
    if (c.hr.length) saveHeartRate(id, c.hr);
    added++;
  }
  kvSet('polarImported', [...done].slice(-2000));
  if (added) emitDataChange();
  return added;
}

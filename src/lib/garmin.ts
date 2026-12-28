// Conexão direta com a Garmin: o atleta autoriza na tela oficial da Garmin e os treinos do relógio chegam sozinhos.
// O servidor (site do easytime na Vercel) guarda os tokens e recebe os treinos; aqui o app só importa os seus.
import * as WebBrowser from 'expo-web-browser';

import { emitDataChange, getProfile, insertActivity, kvGet, kvSet, overlappingActivity, saveHeartRate, updateActivity } from './db';
import { convertGarmin, type GarminPush } from './garmin-convert';
import { supabase } from './supabase';
import type { Workout } from './workout-plan';

const SERVER = 'https://easytime-henna.vercel.app';
const RETURN = 'flowritmo://garmin';

async function authHeader(): Promise<Record<string, string>> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) throw new Error('Entre na sua conta do FLOWRITMO para conectar a Garmin.');
  return { Authorization: `Bearer ${token}` };
}

export async function garminStatus(): Promise<{ connected: boolean; since: string | null }> {
  if (!supabase) return { connected: false, since: null };
  const { data, error } = await supabase.rpc('garmin_status');
  if (error || !data) return { connected: false, since: null };
  return data as { connected: boolean; since: string | null };
}

/** Abre a tela da Garmin. Retorna true se o atleta autorizou. */
export async function connectGarmin(): Promise<boolean> {
  const r = await fetch(`${SERVER}/api/garmin/start`, { method: 'POST', headers: await authHeader() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(j.error || 'Não foi possível abrir a Garmin agora. Tente de novo.');
  const res = await WebBrowser.openAuthSessionAsync(j.url, RETURN);
  if (res.type !== 'success') return false;
  const ok = new URL(res.url).searchParams.get('ok') === '1';
  if (ok) setConnected(true);
  return ok;
}

export async function disconnectGarmin() {
  await fetch(`${SERVER}/api/garmin/disconnect`, { method: 'POST', headers: await authHeader() });
  kvSet('garminTreinos', {}); // outra conta da Garmin tem outros números de treino
  setConnected(false);
}

/** Guarda no iPhone se a Garmin está conectada (e atualiza a tela). */
export function setConnected(v: boolean) {
  if (kvGet<boolean>('garminConnected', false) === v) return;
  kvSet('garminConnected', v);
  emitDataChange();
}

/** Puxa os treinos que a Garmin mandou e ainda não estão no iPhone. Retorna quantos entraram. */
export async function importGarmin(): Promise<number> {
  if (!supabase || !kvGet<boolean>('garminConnected', false)) return 0;
  const { data, error } = await supabase.from('garmin_activities').select('summary_id,data').order('received_at', { ascending: true }).limit(200);
  if (error || !data?.length) return 0;
  const done = new Set(kvGet<string[]>('garminImported', []));
  const weight = getProfile().weight;
  let added = 0;
  for (const row of data as { summary_id: string; data: GarminPush }[]) {
    if (done.has(row.summary_id)) continue;
    const c = convertGarmin(row.data, weight);
    done.add(row.summary_id);
    if (!c) continue;
    // o mesmo treino pode já ter vindo pelo app Saúde: completa em vez de duplicar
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
        description: 'Importado do Garmin Connect',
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
        source: 'Garmin',
      },
      c.track.length ? c.track : null,
    );
    if (c.hr.length) saveHeartRate(id, c.hr);
    added++;
  }
  kvSet('garminImported', [...done].slice(-2000));
  if (added) emitDataChange();
  return added;
}

type Enviado = { workoutId: string; scheduleId: string | null };

/** Dia no formato da Garmin, na hora do iPhone. `mais` = quantos dias para a frente. */
export function diaGarmin(mais = 0, agora = new Date()): string {
  const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + mais);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Manda um treino montado para o Garmin Connect. `data` marca no calendário (null = só na lista de treinos). */
export async function enviarTreinoGarmin(w: Workout, data: string | null): Promise<{ semCalendario: boolean }> {
  const enviados = kvGet<Record<string, Enviado>>('garminTreinos', {});
  const r = await fetch(`${SERVER}/api/garmin/workout`, {
    method: 'POST',
    headers: { ...(await authHeader()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ treino: { name: w.name, tolerance: w.tolerance, blocks: w.blocks }, data, anterior: enviados[w.id] ?? null }),
  }).catch(() => null);
  if (!r) throw new Error('Sem internet agora. Tente de novo.');
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.workoutId) throw new Error(j.error || 'Não foi possível enviar agora. Tente de novo.');
  // guarda o número do treino na Garmin: enviar de novo atualiza o mesmo, sem duplicar
  kvSet('garminTreinos', { ...enviados, [w.id]: { workoutId: String(j.workoutId), scheduleId: j.scheduleId ? String(j.scheduleId) : null } });
  return { semCalendario: Boolean(j.semCalendario) };
}

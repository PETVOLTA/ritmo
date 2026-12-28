// Conexão direta com a Zepp (relógios Amazfit): o atleta autoriza na Zepp e os treinos chegam sozinhos, com mapa e FC.
// O servidor (site do easytime na Vercel) guarda os tokens e recebe os avisos; aqui o app só importa os seus.
import * as WebBrowser from 'expo-web-browser';

import { emitDataChange, getProfile, insertActivity, kvGet, kvSet, overlappingActivity, saveHeartRate, updateActivity } from './db';
import { supabase } from './supabase';
import { convertZepp, type ZeppWorkout } from './zepp-convert';

const SERVER = 'https://easytime-henna.vercel.app';
const RETURN = 'flowritmo://zepp';

async function authHeader(): Promise<Record<string, string>> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) throw new Error('Entre na sua conta do FLOWRITMO para conectar o Amazfit.');
  return { Authorization: `Bearer ${token}` };
}

/** null = não deu para saber agora (sem internet): mantém como estava. */
export async function zeppStatus(): Promise<{ connected: boolean; since: string | null } | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('zepp_status');
  if (error || !data) return null;
  return data as { connected: boolean; since: string | null };
}

/** Abre a tela da Zepp. Retorna true se o atleta autorizou, false se fechou a tela. */
export async function connectZepp(): Promise<boolean> {
  const r = await fetch(`${SERVER}/api/zepp/start`, { method: 'POST', headers: await authHeader() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(j.error || 'Não foi possível abrir a Zepp agora. Tente de novo.');
  const res = await WebBrowser.openAuthSessionAsync(j.url, RETURN);
  if (res.type !== 'success') return false;
  const q = new URL(res.url).searchParams;
  if (q.get('ok') === '1') {
    setZeppConnected(true);
    return true;
  }
  if (q.get('erro') === 'falha' || q.get('erro') === 'expirado') throw new Error('A Zepp não confirmou a conexão. Tente de novo.');
  return false;
}

export async function disconnectZepp() {
  const r = await fetch(`${SERVER}/api/zepp/disconnect`, { method: 'POST', headers: await authHeader() });
  if (!r.ok) throw new Error('Não foi possível desconectar agora. Tente de novo.');
  setZeppConnected(false);
}

export function setZeppConnected(v: boolean) {
  if (kvGet<boolean>('zeppConnected', false) === v) return;
  kvSet('zeppConnected', v);
  emitDataChange();
}

let emAndamento: Promise<number> | null = null;

/** Puxa os treinos que a Zepp mandou e ainda não estão no iPhone. Retorna quantos entraram. */
export function importZepp(): Promise<number> {
  // abertura do app + botão ao mesmo tempo não podem duplicar treino
  emAndamento ??= puxar().finally(() => {
    emAndamento = null;
  });
  return emAndamento;
}

async function puxar(): Promise<number> {
  if (!supabase || !kvGet<boolean>('zeppConnected', false)) return 0;
  // primeiro só a lista (leve); cada treino inteiro é baixado uma vez, só se ainda não entrou
  const { data, error } = await supabase.from('zepp_activities').select('summary_id').order('received_at', { ascending: false }).limit(300);
  if (error || !data?.length) return 0;
  const done = new Set(kvGet<string[]>('zeppImported', []));
  const novos = (data as { summary_id: string }[]).map((r) => r.summary_id).filter((id) => !done.has(id)).reverse();
  const weight = getProfile().weight;
  let added = 0;
  for (const summaryId of novos) {
    const { data: row, error: e } = await supabase.from('zepp_activities').select('data').eq('summary_id', summaryId).maybeSingle();
    if (e) break; // sem internet: continua na próxima vez
    const c = row ? convertZepp(row.data as ZeppWorkout, weight) : null;
    if (c) {
      // o mesmo treino pode já ter vindo pelo app Saúde: completa em vez de duplicar
      const existing = overlappingActivity(c.start, c.end);
      if (existing) {
        if (c.hr.length && !existing.avg_hr) saveHeartRate(existing.id, c.hr);
        if (!existing.calories && c.calories) updateActivity(existing.id, { calories: c.calories });
      } else {
        const id = insertActivity(
          {
            type: c.type,
            title: c.title,
            description: 'Importado do Zepp (Amazfit)',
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
            source: 'Amazfit',
          },
          c.track.length ? c.track : null,
        );
        if (c.hr.length) saveHeartRate(id, c.hr);
        added++;
      }
    }
    done.add(summaryId);
    kvSet('zeppImported', [...done].slice(-2000));
  }
  if (added) emitDataChange();
  return added;
}

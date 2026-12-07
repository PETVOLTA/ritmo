// Matilha: tudo que vai para a nuvem (Supabase do easytime, tabelas fr_*).
import { useEffect, useState } from 'react';

import { activitiesBetween, activityByCloudId, activitiesToSync, getActivity, getProfile, getTrack, saveProfile, updateActivity } from './db';
import { splits as computeSplits } from './geo';
import { cleanRoute } from './social-route';
import { bestTimeFor, matchSegment, privateRoute, sprint100 } from './social-geo';
import type { LatLon } from './social-geo';
import { supabase } from './supabase';
import type { Activity, ActivityType, Visibility } from './types';

// ---------- tipos da nuvem ----------
export type Athlete = { id: string; name: string; username: string | null; city: string | null; avatar_url: string | null };
export type CloudActivity = {
  id: string;
  user_id: string;
  local_id: number;
  type: ActivityType;
  title: string;
  description: string;
  start_ts: number;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  elev_gain: number;
  avg_hr: number | null;
  calories: number | null;
  route: LatLon[][] | null;
  splits: { km: number; time: number; elev: number }[] | null;
  sprint100: number | null;
  visibility: Visibility;
};
export type FeedItem = CloudActivity & { athlete: Athlete | null; kudos: number; kudoed: boolean; comments: number };
export type Comment = { id: string; activity_id: string; user_id: string; body: string; created_at: string; athlete: Athlete | null };
export type Segment = { id: string; creator: string; name: string; type: 'run' | 'ride' | 'walk'; line: LatLon[]; length_m: number; created_at: string };
export type SegmentEffort = { id: string; segment_id: string; user_id: string; activity_id: string; time_s: number; start_ts: number; athlete?: Athlete | null };
export type Challenge = {
  id: string;
  creator: string;
  opponent: string;
  distance_m: number | null;
  segment_id: string | null;
  starts_at: string;
  ends_at: string;
  message: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  created_at: string;
};
export type ChallengeEntry = { challenge_id: string; user_id: string; activity_id: string; time_s: number };

const ACT_COLS =
  'id,user_id,local_id,type,title,description,start_ts,distance,moving_time,elapsed_time,elev_gain,avg_hr,calories,route,splits,sprint100,visibility';

function sb() {
  if (!supabase) throw new Error('Sem conexão com a Matilha');
  return supabase;
}
export async function myId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

// ---------- atleta ----------
export async function ensureAthlete() {
  const uid = await myId();
  if (!uid) return;
  const p = getProfile();
  await sb()
    .from('fr_athletes')
    .upsert({ id: uid, name: p.name, city: p.city, username: p.username }, { onConflict: 'id' });
}

export async function athletesByIds(ids: string[]): Promise<Map<string, Athlete>> {
  const uniq = [...new Set(ids)].filter(Boolean);
  if (!uniq.length) return new Map();
  const { data } = await sb().from('fr_athletes').select('id,name,username,city,avatar_url').in('id', uniq);
  return new Map((data ?? []).map((a: Athlete) => [a.id, a]));
}

export async function searchAthletes(q: string): Promise<Athlete[]> {
  const term = q.trim().replace(/[%_,()]/g, '');
  let query = sb().from('fr_athletes').select('id,name,username,city,avatar_url').order('name').limit(30);
  if (term) query = query.or(`name.ilike.%${term}%,username.ilike.%${term.replace(/^@/, '')}%`);
  const { data, error } = await query;
  if (error) throw error;
  const me = await myId();
  return (data ?? []).filter((a: Athlete) => a.id !== me);
}

export async function setUsername(username: string) {
  const uid = await myId();
  if (!uid) return;
  const u = username.trim().toLowerCase().replace(/^@/, '');
  const { error } = await sb().from('fr_athletes').upsert({ id: uid, name: getProfile().name, username: u || null }, { onConflict: 'id' });
  if (error) throw new Error(error.code === '23505' ? 'Esse @ já está em uso.' : 'Use de 3 a 20 letras minúsculas, números, ponto ou _.');
  saveProfile({ username: u || null });
}

// ---------- seguir ----------
export async function following(uid?: string): Promise<string[]> {
  const me = uid ?? (await myId());
  if (!me) return [];
  const { data } = await sb().from('fr_follows').select('followee').eq('follower', me);
  return (data ?? []).map((r: { followee: string }) => r.followee);
}
export async function followers(uid?: string): Promise<string[]> {
  const me = uid ?? (await myId());
  if (!me) return [];
  const { data } = await sb().from('fr_follows').select('follower').eq('followee', me);
  return (data ?? []).map((r: { follower: string }) => r.follower);
}
export async function follow(id: string) {
  const { error } = await sb().from('fr_follows').insert({ followee: id });
  if (error && error.code !== '23505') throw error;
}
export async function unfollow(id: string) {
  const me = await myId();
  await sb().from('fr_follows').delete().eq('follower', me).eq('followee', id);
}

// ---------- enviar meus treinos ----------
function visibilityOf(a: Activity): Visibility {
  return a.visibility ?? getProfile().defaultVisibility;
}

/** Envia (ou atualiza) um treino na nuvem. Devolve o id na nuvem. */
export async function syncActivity(localId: number): Promise<string | null> {
  const uid = await myId();
  const a = getActivity(localId);
  if (!uid || !a) return null;
  const p = getProfile();
  const track = getTrack(localId);
  const route = track.length > 1 ? privateRoute(track, p.privacyZone, p.privacyTrimM) : a.preview ? [JSON.parse(a.preview) as LatLon[]] : null;
  const sp = track.length > 1 ? computeSplits(track, a.type).map((s) => ({ km: s.km, time: Math.round(s.time), elev: Math.round(s.elev) })) : null;
  const recordedHere = a.source === 'gps' || (a.source == null && a.manual === 0 && track.length > 1);
  const row = {
    user_id: uid,
    local_id: a.id,
    type: a.type,
    title: a.title,
    description: a.description,
    start_ts: a.start_ts,
    distance: a.distance,
    moving_time: Math.round(a.moving_time),
    elapsed_time: Math.round(a.elapsed_time),
    elev_gain: a.elev_gain,
    avg_hr: a.avg_hr ? Math.round(a.avg_hr) : null,
    calories: a.calories ? Math.round(a.calories) : null,
    route,
    splits: sp,
    sprint100: recordedHere ? sprint100(track, a.type) : null,
    visibility: visibilityOf(a),
  };
  const { data, error } = await sb().from('fr_activities').upsert(row, { onConflict: 'user_id,local_id' }).select('id').single<{ id: string }>();
  if (error) throw error;
  if (a.cloud_id !== data.id) updateActivity(a.id, { cloud_id: data.id });
  // Território e X1 só valem para treino gravado pelo app (GPS)
  if (recordedHere && track.length > 1) {
    await Promise.allSettled([checkSegments(a, track, data.id), checkChallenges(a, track, data.id)]);
  }
  return data.id;
}

let syncing = false;
/** Envia o que ainda não subiu (chamado ao abrir o app e depois de salvar). */
export async function syncPending() {
  if (syncing || !(await myId())) return;
  syncing = true;
  try {
    await ensureAthlete();
    for (const a of activitiesToSync()) {
      try {
        await syncActivity(a.id);
      } catch {
        // tenta de novo na próxima vez
      }
    }
  } finally {
    syncing = false;
  }
}

export async function deleteCloudActivity(cloudId: string | null) {
  if (!cloudId || !(await myId())) return;
  await sb().from('fr_activities').delete().eq('id', cloudId);
}

// ---------- feed ----------
async function decorate(rawActs: CloudActivity[]): Promise<FeedItem[]> {
  if (!rawActs.length) return [];
  const acts = rawActs.map((a) => ({ ...a, route: cleanRoute(a.route), splits: Array.isArray(a.splits) ? a.splits : null }));
  const ids = acts.map((a) => a.id);
  const me = await myId();
  const [athletes, kudos, comments] = await Promise.all([
    athletesByIds(acts.map((a) => a.user_id)),
    sb().from('fr_kudos').select('activity_id,user_id').in('activity_id', ids),
    sb().from('fr_comments').select('activity_id').in('activity_id', ids),
  ]);
  return acts.map((a) => {
    const k = (kudos.data ?? []).filter((x: { activity_id: string }) => x.activity_id === a.id);
    return {
      ...a,
      athlete: athletes.get(a.user_id) ?? null,
      kudos: k.length,
      kudoed: k.some((x: { user_id: string }) => x.user_id === me),
      comments: (comments.data ?? []).filter((x: { activity_id: string }) => x.activity_id === a.id).length,
    };
  });
}

// ---------- denunciar e bloquear ----------
export const REPORT_REASONS = ['Ofensivo ou abusivo', 'Spam ou propaganda', 'Conteúdo impróprio', 'Perfil falso', 'Outro'];

/** Quem eu bloqueei. */
export async function blockedIds(): Promise<string[]> {
  const me = await myId();
  if (!me) return [];
  const { data } = await sb().from('fr_blocks').select('blocked').eq('blocker', me);
  return (data ?? []).map((r: { blocked: string }) => r.blocked);
}
/** Conteúdos que eu já denunciei (somem para mim na hora). */
async function reportedIds(): Promise<Set<string>> {
  const me = await myId();
  if (!me) return new Set();
  const { data } = await sb().from('fr_reports').select('target_id').eq('reporter', me);
  return new Set((data ?? []).map((r: { target_id: string }) => r.target_id));
}
export async function block(userId: string) {
  const { error } = await sb().rpc('fr_block', { p_user: userId });
  if (error) throw error;
}
export async function unblock(userId: string) {
  const me = await myId();
  await sb().from('fr_blocks').delete().eq('blocker', me).eq('blocked', userId);
}
export async function report(targetType: 'activity' | 'comment' | 'athlete', targetId: string, targetUser: string | null, reason: string) {
  const { error } = await sb().from('fr_reports').insert({ target_type: targetType, target_id: targetId, target_user: targetUser, reason });
  if (error) throw error;
}
async function hiddenFilter() {
  const [blocked, reported] = await Promise.all([blockedIds(), reportedIds()]);
  const b = new Set(blocked);
  return (userId: string, id?: string) => !b.has(userId) && !(id && reported.has(id));
}

export async function feed(before?: number): Promise<FeedItem[]> {
  const me = await myId();
  if (!me) return [];
  const blocked = new Set(await blockedIds());
  const ids = [me, ...(await following(me))].filter((x) => !blocked.has(x));
  let q = sb().from('fr_activities').select(ACT_COLS).in('user_id', ids).order('start_ts', { ascending: false }).limit(20);
  if (before) q = q.lt('start_ts', before);
  const { data, error } = await q;
  if (error) throw error;
  const ok = await hiddenFilter();
  return decorate(((data ?? []) as CloudActivity[]).filter((a) => ok(a.user_id, a.id)));
}

export async function athleteActivities(uid: string, limit = 30): Promise<FeedItem[]> {
  const { data, error } = await sb().from('fr_activities').select(ACT_COLS).eq('user_id', uid).order('start_ts', { ascending: false }).limit(limit);
  if (error) throw error;
  return decorate((data ?? []) as CloudActivity[]);
}

export async function cloudActivity(id: string): Promise<FeedItem | null> {
  const { data } = await sb().from('fr_activities').select(ACT_COLS).eq('id', id).maybeSingle<CloudActivity>();
  if (!data) return null;
  return (await decorate([data]))[0];
}

// ---------- uivos e comentários ----------
export async function toggleKudo(activityId: string, on: boolean) {
  if (on) {
    const { error } = await sb().from('fr_kudos').insert({ activity_id: activityId });
    if (error && error.code !== '23505') throw error;
  } else {
    const me = await myId();
    await sb().from('fr_kudos').delete().eq('activity_id', activityId).eq('user_id', me);
  }
}
export async function kudosOf(activityId: string): Promise<Athlete[]> {
  const { data } = await sb().from('fr_kudos').select('user_id').eq('activity_id', activityId);
  const map = await athletesByIds((data ?? []).map((r: { user_id: string }) => r.user_id));
  return [...map.values()];
}
export async function commentsOf(activityId: string): Promise<Comment[]> {
  const { data: raw, error } = await sb().from('fr_comments').select('id,activity_id,user_id,body,created_at').eq('activity_id', activityId).order('created_at');
  if (error) throw error;
  const ok = await hiddenFilter();
  const data = (raw ?? []).filter((c: { user_id: string; id: string }) => ok(c.user_id, c.id));
  const athletes = await athletesByIds((data ?? []).map((c: { user_id: string }) => c.user_id));
  return (data ?? []).map((c: Omit<Comment, 'athlete'>) => ({ ...c, athlete: athletes.get(c.user_id) ?? null }));
}
export async function addComment(activityId: string, body: string) {
  const text = body.trim().slice(0, 500);
  if (!text) return;
  const { error } = await sb().from('fr_comments').insert({ activity_id: activityId, body: text });
  if (error) throw error;
}
export async function deleteComment(id: string) {
  await sb().from('fr_comments').delete().eq('id', id);
}

// ---------- Território / Alfa do Trajeto ----------
export async function listSegments(): Promise<Segment[]> {
  const { data, error } = await sb().from('fr_segments').select('*').order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  return (data ?? []) as Segment[];
}
export async function getSegment(id: string): Promise<Segment | null> {
  const { data } = await sb().from('fr_segments').select('*').eq('id', id).maybeSingle<Segment>();
  return data;
}
export async function createSegment(name: string, type: Segment['type'], line: LatLon[], lengthM: number): Promise<string> {
  const { data, error } = await sb()
    .from('fr_segments')
    .insert({ name: name.trim(), type, line, length_m: Math.round(lengthM) })
    .select('id')
    .single<{ id: string }>();
  if (error) throw error;
  // já confere os treinos antigos gravados no app
  void recheckAllSegments();
  return data.id;
}
export async function deleteSegment(id: string) {
  await sb().from('fr_segments').delete().eq('id', id);
}

/** Ranking: melhor tempo de cada atleta, do mais rápido ao mais lento. O primeiro é o Alfa. */
export async function leaderboard(segmentId: string): Promise<SegmentEffort[]> {
  const { data, error } = await sb().from('fr_segment_efforts').select('*').eq('segment_id', segmentId).order('time_s').limit(500);
  if (error) throw error;
  const best = new Map<string, SegmentEffort>();
  for (const e of (data ?? []) as SegmentEffort[]) if (!best.has(e.user_id)) best.set(e.user_id, e);
  const list = [...best.values()];
  const athletes = await athletesByIds(list.map((e) => e.user_id));
  return list.map((e) => ({ ...e, athlete: athletes.get(e.user_id) ?? null }));
}

/** Quantos trajetos cada atleta lidera (é o Alfa). */
export async function alphaCount(uid: string): Promise<number> {
  const { data } = await sb().from('fr_segment_efforts').select('segment_id,user_id,time_s').order('time_s').limit(2000);
  const leader = new Map<string, string>();
  for (const e of (data ?? []) as SegmentEffort[]) if (!leader.has(e.segment_id)) leader.set(e.segment_id, e.user_id);
  return [...leader.values()].filter((u) => u === uid).length;
}

const segType = (t: ActivityType): Segment['type'] | null => (t === 'ride' ? 'ride' : t === 'run' ? 'run' : t === 'walk' || t === 'hike' ? 'walk' : null);

function bboxNear(line: LatLon[], track: [number, number][], marginDeg = 0.003) {
  let [minA, minB, maxA, maxB] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [a, b] of track) {
    minA = Math.min(minA, a);
    maxA = Math.max(maxA, a);
    minB = Math.min(minB, b);
    maxB = Math.max(maxB, b);
  }
  const inBox = ([a, b]: LatLon) => a >= minA - marginDeg && a <= maxA + marginDeg && b >= minB - marginDeg && b <= maxB + marginDeg;
  return inBox(line[0]) && inBox(line[line.length - 1]);
}

export type SegmentMatch = { segment: Segment; result: ReturnType<typeof matchSegment> };

/** Confere em quais trajetos o treino passou e grava o tempo (o servidor também barra velocidade impossível). */
async function checkSegments(a: Activity, track: ReturnType<typeof getTrack>, cloudId: string): Promise<SegmentMatch[]> {
  const st = segType(a.type);
  if (!st) return [];
  const coords = track.map((p) => [p[1], p[2]] as [number, number]);
  const segs = (await listSegments()).filter((s) => s.type === st && bboxNear(s.line, coords));
  const out: SegmentMatch[] = [];
  for (const s of segs) {
    const result = matchSegment(track, s.line, a.type);
    out.push({ segment: s, result });
    if (result.valid) {
      await sb()
        .from('fr_segment_efforts')
        .upsert({ segment_id: s.id, activity_id: cloudId, time_s: Math.round(result.time * 10) / 10, start_ts: result.startTs }, { onConflict: 'segment_id,activity_id' });
    }
  }
  return out;
}

/** Resultado dos trajetos para a tela do treino (sem gravar nada). */
export async function segmentMatchesFor(localId: number): Promise<SegmentMatch[]> {
  const a = getActivity(localId);
  const track = getTrack(localId);
  const st = a ? segType(a.type) : null;
  if (!a || !st || track.length < 2) return [];
  const coords = track.map((p) => [p[1], p[2]] as [number, number]);
  const segs = (await listSegments()).filter((s) => s.type === st && bboxNear(s.line, coords));
  return segs.map((segment) => ({ segment, result: matchSegment(track, segment.line, a.type) }));
}

async function recheckAllSegments() {
  for (const a of activitiesToSyncAll()) {
    const track = getTrack(a.id);
    if (a.cloud_id && track.length > 1) await checkSegments(a, track, a.cloud_id).catch(() => null);
  }
}
function activitiesToSyncAll(): Activity[] {
  // treinos já enviados e gravados no app, dos últimos 90 dias
  const since = Date.now() - 90 * 86400_000;
  return activitiesBetween(since, Date.now()).filter((a) => a.cloud_id && (a.source === 'gps' || a.source == null));
}

// ---------- X1 ----------
export async function listChallenges(): Promise<Challenge[]> {
  const { data, error } = await sb().from('fr_challenges').select('*').order('created_at', { ascending: false }).limit(100);
  if (error) throw error;
  return (data ?? []) as Challenge[];
}
export async function getChallenge(id: string): Promise<{ c: Challenge; entries: ChallengeEntry[] } | null> {
  const { data } = await sb().from('fr_challenges').select('*').eq('id', id).maybeSingle<Challenge>();
  if (!data) return null;
  const { data: entries } = await sb().from('fr_challenge_entries').select('*').eq('challenge_id', id);
  return { c: data, entries: (entries ?? []) as ChallengeEntry[] };
}
export async function createChallenge(input: {
  opponent: string;
  distance_m: number | null;
  segment_id: string | null;
  starts_at: Date;
  ends_at: Date;
  message: string;
}): Promise<string> {
  const { data, error } = await sb()
    .from('fr_challenges')
    .insert({
      opponent: input.opponent,
      distance_m: input.distance_m,
      segment_id: input.segment_id,
      starts_at: input.starts_at.toISOString(),
      ends_at: input.ends_at.toISOString(),
      message: input.message.trim() || null,
    })
    .select('id')
    .single<{ id: string }>();
  if (error) throw error;
  return data.id;
}
export async function setChallengeStatus(id: string, status: Challenge['status']) {
  const { error } = await sb().from('fr_challenges').update({ status }).eq('id', id);
  if (error) throw error;
  if (status === 'accepted') void recheckChallenges();
}

async function checkChallenges(a: Activity, track: ReturnType<typeof getTrack>, cloudId: string) {
  const me = await myId();
  if (!me) return;
  const active = (await listChallenges()).filter(
    (c) => c.status === 'accepted' && a.start_ts >= Date.parse(c.starts_at) && a.start_ts <= Date.parse(c.ends_at),
  );
  for (const c of active) {
    let time: number | null = null;
    if (c.segment_id) {
      const s = await getSegment(c.segment_id);
      const r = s ? matchSegment(track, s.line, a.type) : null;
      time = r && r.valid ? Math.round(r.time) : null;
    } else if (c.distance_m && (a.type === 'run' || a.type === 'walk' || a.type === 'hike')) {
      time = bestTimeFor(track, a.type, c.distance_m);
    }
    if (time == null) continue;
    const { data: mine } = await sb().from('fr_challenge_entries').select('time_s').eq('challenge_id', c.id).eq('user_id', me).maybeSingle<{ time_s: number }>();
    if (!mine) await sb().from('fr_challenge_entries').insert({ challenge_id: c.id, activity_id: cloudId, time_s: time });
    else if (time < mine.time_s)
      await sb().from('fr_challenge_entries').update({ activity_id: cloudId, time_s: time }).eq('challenge_id', c.id).eq('user_id', me);
  }
}
async function recheckChallenges() {
  for (const a of activitiesToSyncAll()) {
    const track = getTrack(a.id);
    if (a.cloud_id && track.length > 1) await checkChallenges(a, track, a.cloud_id).catch(() => null);
  }
}

// ---------- Caçada 100 m ----------
export type SprintRow = { user_id: string; time: number; activity_id: string; start_ts: number; athlete: Athlete | null };
export async function sprintBoard(): Promise<SprintRow[]> {
  const me = await myId();
  if (!me) return [];
  const ids = [me, ...(await following(me))];
  const { data } = await sb()
    .from('fr_activities')
    .select('id,user_id,sprint100,start_ts')
    .in('user_id', ids)
    .not('sprint100', 'is', null)
    .order('sprint100')
    .limit(300);
  const best = new Map<string, SprintRow>();
  for (const r of (data ?? []) as { id: string; user_id: string; sprint100: number; start_ts: number }[]) {
    if (!best.has(r.user_id)) best.set(r.user_id, { user_id: r.user_id, time: r.sprint100, activity_id: r.id, start_ts: r.start_ts, athlete: null });
  }
  const athletes = await athletesByIds([...best.keys()]);
  return [...best.values()].map((r) => ({ ...r, athlete: athletes.get(r.user_id) ?? null }));
}

// ---------- helpers de tela ----------
/** Carrega dados assíncronos com estado de carregando/erro e função de recarregar. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | null; loading: boolean; error: string | null; reload: () => void } {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null }>({ data: null, loading: true, error: null });
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    fn().then(
      (data) => alive && setState({ data, loading: false, error: null }),
      (e: unknown) => alive && setState({ data: null, loading: false, error: (e as Error)?.message ?? 'Erro' }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  const reload = () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    setN((x) => x + 1);
  };
  return { ...state, reload };
}

export function localFromCloud(cloudId: string) {
  return activityByCloudId(cloudId);
}

export function routePreview(a: { route: LatLon[][] | null }): [number, number][] {
  return (a.route ?? []).flat();
}


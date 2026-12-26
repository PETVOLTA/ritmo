import * as SQLite from 'expo-sqlite';

import { bestEfforts } from './geo';
import type { Activity, ActivityType, BestEffort, Gear, Goal, Profile, TrackPoint } from './types';

export const db = SQLite.openDatabaseSync('ritmo.db');

db.execSync(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS activities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_ts INTEGER NOT NULL,
  end_ts INTEGER NOT NULL,
  distance REAL NOT NULL DEFAULT 0,
  moving_time REAL NOT NULL DEFAULT 0,
  elapsed_time REAL NOT NULL DEFAULT 0,
  elev_gain REAL NOT NULL DEFAULT 0,
  max_speed REAL NOT NULL DEFAULT 0,
  calories REAL NOT NULL DEFAULT 0,
  gear_id INTEGER,
  effort INTEGER,
  photo_uri TEXT,
  avg_hr REAL,
  max_hr REAL,
  manual INTEGER NOT NULL DEFAULT 0,
  preview TEXT
);
CREATE INDEX IF NOT EXISTS idx_act_start ON activities(start_ts DESC);
CREATE TABLE IF NOT EXISTS tracks (activity_id INTEGER PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS heartrate (activity_id INTEGER PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS gear (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'shoe',
  start_km REAL NOT NULL DEFAULT 0,
  limit_km REAL NOT NULL DEFAULT 700,
  retired INTEGER NOT NULL DEFAULT 0,
  is_default INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period TEXT NOT NULL,
  scope TEXT NOT NULL,
  target_km REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS efforts (activity_id INTEGER NOT NULL, label TEXT NOT NULL, meters REAL NOT NULL, time REAL NOT NULL);
CREATE INDEX IF NOT EXISTS idx_efforts ON efforts(label, time);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS nutri_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, dia TEXT NOT NULL, refeicao TEXT NOT NULL, ref TEXT NOT NULL, nome TEXT NOT NULL,
  gramas REAL NOT NULL, kcal REAL NOT NULL, p REAL NOT NULL, c REAL NOT NULL, g REAL NOT NULL, ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS nutri_log_dia ON nutri_log (dia);
CREATE TABLE IF NOT EXISTS nutri_alimentos (
  ref TEXT PRIMARY KEY, nome TEXT NOT NULL, marca TEXT, kcal REAL NOT NULL, p REAL NOT NULL, c REAL NOT NULL, g REAL NOT NULL,
  porcao REAL, codigo TEXT, fonte TEXT NOT NULL, itens TEXT, ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS nutri_agua (dia TEXT PRIMARY KEY, ml INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS live_points (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,
  alt REAL, speed REAL, seg INTEGER NOT NULL
);
`);

// migrações (colunas novas em bancos já existentes)
for (const sql of [
  'ALTER TABLE activities ADD COLUMN health_uuid TEXT',
  'ALTER TABLE activities ADD COLUMN source TEXT',
  'ALTER TABLE activities ADD COLUMN cloud_id TEXT',
  'ALTER TABLE activities ADD COLUMN visibility TEXT',
  'ALTER TABLE activities ADD COLUMN guided TEXT',
  'ALTER TABLE activities ADD COLUMN tipo TEXT',
  'ALTER TABLE activities ADD COLUMN tipo_por TEXT',
  'ALTER TABLE nutri_log ADD COLUMN medida TEXT',
  'ALTER TABLE nutri_log ADD COLUMN n REAL',
  'ALTER TABLE nutri_log ADD COLUMN unidade TEXT',
  'ALTER TABLE nutri_alimentos ADD COLUMN medida TEXT',
  'ALTER TABLE nutri_alimentos ADD COLUMN unidade TEXT',
]) {
  try {
    db.execSync(sql);
  } catch {
    // coluna já existe
  }
}
db.execSync('CREATE UNIQUE INDEX IF NOT EXISTS idx_act_health ON activities(health_uuid) WHERE health_uuid IS NOT NULL');

// ---------- pequenos "eventos" para as telas se atualizarem ----------
type Listener = () => void;
const listeners = new Set<Listener>();
export function onDataChange(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function emitDataChange() {
  listeners.forEach((l) => l());
}

// ---------- kv ----------
export function kvGet<T>(key: string, fallback: T): T {
  const row = db.getFirstSync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}
export function kvSet(key: string, value: unknown) {
  db.runSync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, JSON.stringify(value));
}

// ---------- perfil ----------
const DEFAULT_PROFILE: Profile = {
  name: 'Atleta',
  photo: null,
  weight: 75,
  heightCm: null,
  birthDate: null,
  sex: null,
  birthYear: null,
  maxHr: null,
  voice: true,
  voiceEveryKm: 1,
  healthConnected: false,
  saveToHealth: true,
  privacyZone: null,
  privacyTrimM: 200,
  defaultVisibility: 'followers',
  username: null,
  city: null,
};
export function getProfile(): Profile {
  return { ...DEFAULT_PROFILE, ...kvGet<Partial<Profile>>('profile', {}) };
}
export function saveProfile(p: Partial<Profile>) {
  kvSet('profile', { ...getProfile(), ...p });
  emitDataChange();
}
export function effectiveMaxHr(p: Profile): number {
  if (p.maxHr) return p.maxHr;
  if (p.birthYear) return Math.round(208 - 0.7 * (new Date().getFullYear() - p.birthYear));
  return 190;
}

// ---------- atividades ----------
export type NewActivity = Omit<Activity, 'id' | 'health_uuid' | 'source' | 'cloud_id' | 'visibility'> & {
  health_uuid?: string | null;
  source?: string | null;
  cloud_id?: string | null;
  visibility?: Activity['visibility'];
};

export function insertActivity(a: NewActivity, track: TrackPoint[] | null): number {
  let id = 0;
  db.withTransactionSync(() => {
    const r = db.runSync(
      `INSERT INTO activities (type,title,description,start_ts,end_ts,distance,moving_time,elapsed_time,elev_gain,max_speed,calories,gear_id,effort,photo_uri,avg_hr,max_hr,manual,preview,health_uuid,source,guided)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      a.type,
      a.title,
      a.description,
      a.start_ts,
      a.end_ts,
      a.distance,
      a.moving_time,
      a.elapsed_time,
      a.elev_gain,
      a.max_speed,
      a.calories,
      a.gear_id,
      a.effort,
      a.photo_uri,
      a.avg_hr,
      a.max_hr,
      a.manual,
      a.preview,
      a.health_uuid ?? null,
      a.source ?? null,
      a.guided ?? null,
    );
    id = Number(r.lastInsertRowId);
    if (track && track.length) {
      db.runSync('INSERT OR REPLACE INTO tracks (activity_id, data) VALUES (?, ?)', id, JSON.stringify(track));
      storeEfforts(id, a.type, track);
    }
  });
  emitDataChange();
  return id;
}

/** Grava/substitui a rota de uma atividade (ex.: rota do relógio importada depois). */
export function setTrack(id: number, track: TrackPoint[]) {
  const a = getActivity(id);
  db.runSync('INSERT OR REPLACE INTO tracks (activity_id, data) VALUES (?, ?)', id, JSON.stringify(track));
  if (a) storeEfforts(id, a.type, track);
}

export function updateActivity(id: number, patch: Partial<NewActivity>) {
  const keys = Object.keys(patch) as (keyof NewActivity)[];
  if (!keys.length) return;
  const sql = `UPDATE activities SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`;
  db.runSync(sql, ...keys.map((k) => (patch[k] ?? null) as SQLite.SQLiteBindValue), id);
  emitDataChange();
}

export function deleteActivity(id: number) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM activities WHERE id = ?', id);
    db.runSync('DELETE FROM tracks WHERE activity_id = ?', id);
    db.runSync('DELETE FROM heartrate WHERE activity_id = ?', id);
    db.runSync('DELETE FROM efforts WHERE activity_id = ?', id);
  });
  emitDataChange();
}

// ---------- melhores esforços / recordes ----------
function storeEfforts(id: number, type: ActivityType, track: TrackPoint[]) {
  db.runSync('DELETE FROM efforts WHERE activity_id = ?', id);
  if (type !== 'run' && type !== 'ride') return;
  for (const e of bestEfforts(track, type)) {
    db.runSync('INSERT INTO efforts (activity_id, label, meters, time) VALUES (?,?,?,?)', id, `${type}:${e.label}`, e.meters, e.time);
  }
}

/** Recalcula os esforços (ex.: depois de mudar a modalidade). */
export function refreshEfforts(id: number) {
  const a = getActivity(id);
  if (!a) return;
  storeEfforts(id, a.type, getTrack(id));
}

/** Etapas do treino guiado salvas com a atividade (ou null). */
export function getGuided(id: number): import('./guided').GuidedResult | null {
  const r = db.getFirstSync<{ guided: string | null }>('SELECT guided FROM activities WHERE id = ?', id);
  if (!r?.guided) return null;
  try {
    const g = JSON.parse(r.guided);
    return g && Array.isArray(g.laps) ? g : null;
  } catch {
    return null;
  }
}

/** Uma vez só: recalcula os melhores esforços de tudo (entrou o 3 km). */
export function migrateEfforts() {
  if (kvGet<number>('effortsVersion', 1) >= 2) return;
  const ids = db.getAllSync<{ id: number; type: ActivityType }>("SELECT a.id, a.type FROM activities a JOIN tracks t ON t.activity_id = a.id WHERE a.type IN ('run','ride')");
  db.withTransactionSync(() => {
    for (const r of ids) storeEfforts(r.id, r.type, getTrack(r.id));
  });
  kvSet('effortsVersion', 2);
}

export function activityEfforts(id: number): (BestEffort & { rank: number })[] {
  return db.getAllSync<BestEffort & { rank: number; label: string }>(
    `SELECT e.label, e.meters, e.time,
       (SELECT COUNT(*) FROM efforts x WHERE x.label = e.label AND x.time < e.time) + 1 AS rank
     FROM efforts e WHERE e.activity_id = ? ORDER BY e.meters`,
    id,
  ).map((e) => ({ ...e, label: e.label.split(':')[1] }));
}

/** Todos os melhores esforços de corrida com a data, para a previsão de provas. */
export function runEffortsWithDates(): { meters: number; time: number; ts: number }[] {
  return db.getAllSync<{ meters: number; time: number; ts: number }>(
    `SELECT e.meters, e.time, a.start_ts AS ts FROM efforts e JOIN activities a ON a.id = e.activity_id WHERE e.label LIKE 'run:%'`,
  );
}

export function personalRecords(type: 'run' | 'ride') {
  return db.getAllSync<{ label: string; meters: number; time: number; activity_id: number; start_ts: number }>(
    `SELECT e.label, e.meters, MIN(e.time) AS time, e.activity_id, a.start_ts
     FROM efforts e JOIN activities a ON a.id = e.activity_id
     WHERE e.label LIKE ? GROUP BY e.label ORDER BY e.meters`,
    `${type}:%`,
  ).map((r) => ({ ...r, label: r.label.split(':')[1] }));
}

export function listActivities(type?: string): Activity[] {
  if (type) return db.getAllSync<Activity>('SELECT * FROM activities WHERE type = ? ORDER BY start_ts DESC', type);
  return db.getAllSync<Activity>('SELECT * FROM activities ORDER BY start_ts DESC');
}

export function activitiesBetween(from: number, to: number): Activity[] {
  return db.getAllSync<Activity>('SELECT * FROM activities WHERE start_ts >= ? AND start_ts < ? ORDER BY start_ts', from, to);
}

export function activityByHealthUuid(uuid: string): Activity | null {
  return db.getFirstSync<Activity>('SELECT * FROM activities WHERE health_uuid = ?', uuid);
}

/** Atividade já gravada que se sobrepõe a esse intervalo (para não duplicar treinos do relógio). */
export function overlappingActivity(start: number, end: number): Activity | null {
  return db.getFirstSync<Activity>(
    'SELECT * FROM activities WHERE start_ts < ? AND end_ts > ? ORDER BY ABS(start_ts - ?) LIMIT 1',
    end,
    start,
    start,
  );
}

export function activitiesToSync(): Activity[] {
  return db.getAllSync<Activity>('SELECT * FROM activities WHERE cloud_id IS NULL ORDER BY start_ts DESC LIMIT 50');
}
export function activityByCloudId(cloudId: string): Activity | null {
  return db.getFirstSync<Activity>('SELECT * FROM activities WHERE cloud_id = ?', cloudId) ?? null;
}

export function getActivity(id: number): Activity | null {
  return db.getFirstSync<Activity>('SELECT * FROM activities WHERE id = ?', id);
}

export function getTrack(id: number): TrackPoint[] {
  const row = db.getFirstSync<{ data: string }>('SELECT data FROM tracks WHERE activity_id = ?', id);
  return row ? (JSON.parse(row.data) as TrackPoint[]) : [];
}

export function getHeartRate(id: number): [number, number][] {
  const row = db.getFirstSync<{ data: string }>('SELECT data FROM heartrate WHERE activity_id = ?', id);
  return row ? (JSON.parse(row.data) as [number, number][]) : [];
}

export function saveHeartRate(id: number, samples: [number, number][]) {
  db.runSync('INSERT OR REPLACE INTO heartrate (activity_id, data) VALUES (?, ?)', id, JSON.stringify(samples));
  if (samples.length) {
    const avg = samples.reduce((s, x) => s + x[1], 0) / samples.length;
    const max = Math.max(...samples.map((x) => x[1]));
    db.runSync('UPDATE activities SET avg_hr = ?, max_hr = ? WHERE id = ?', Math.round(avg), Math.round(max), id);
  }
  emitDataChange();
}

// ---------- equipamentos ----------
export function listGear(): (Gear & { used_km: number })[] {
  return db.getAllSync<Gear & { used_km: number }>(
    `SELECT g.*, g.start_km + COALESCE((SELECT SUM(distance) FROM activities a WHERE a.gear_id = g.id), 0) / 1000.0 AS used_km
     FROM gear g ORDER BY g.retired, g.is_default DESC, g.id DESC`,
  );
}
export function saveGear(g: Omit<Gear, 'id'> & { id?: number }) {
  if (g.is_default) db.runSync('UPDATE gear SET is_default = 0 WHERE kind = ?', g.kind);
  if (g.id) {
    db.runSync(
      'UPDATE gear SET name=?, kind=?, start_km=?, limit_km=?, retired=?, is_default=? WHERE id=?',
      g.name,
      g.kind,
      g.start_km,
      g.limit_km,
      g.retired,
      g.is_default,
      g.id,
    );
  } else {
    db.runSync(
      'INSERT INTO gear (name, kind, start_km, limit_km, retired, is_default) VALUES (?,?,?,?,?,?)',
      g.name,
      g.kind,
      g.start_km,
      g.limit_km,
      g.retired,
      g.is_default,
    );
  }
  emitDataChange();
}
export function deleteGear(id: number) {
  db.runSync('UPDATE activities SET gear_id = NULL WHERE gear_id = ?', id);
  db.runSync('DELETE FROM gear WHERE id = ?', id);
  emitDataChange();
}
export function defaultGearFor(kind: 'shoe' | 'bike'): number | null {
  const r = db.getFirstSync<{ id: number }>('SELECT id FROM gear WHERE kind = ? AND is_default = 1 AND retired = 0', kind);
  return r?.id ?? null;
}

// ---------- metas ----------
export function listGoals(): Goal[] {
  return db.getAllSync<Goal>('SELECT * FROM goals ORDER BY id');
}
export function saveGoal(g: Omit<Goal, 'id'>) {
  db.runSync('DELETE FROM goals WHERE period = ? AND scope = ?', g.period, g.scope);
  if (g.target_km > 0) db.runSync('INSERT INTO goals (period, scope, target_km) VALUES (?,?,?)', g.period, g.scope, g.target_km);
  emitDataChange();
}

// ---------- backup ----------
export function exportAll() {
  return {
    app: 'ritmo',
    version: 1,
    exportedAt: new Date().toISOString(),
    activities: db.getAllSync('SELECT * FROM activities'),
    tracks: db.getAllSync('SELECT * FROM tracks'),
    heartrate: db.getAllSync('SELECT * FROM heartrate'),
    gear: db.getAllSync('SELECT * FROM gear'),
    goals: db.getAllSync('SELECT * FROM goals'),
    profile: getProfile(),
    nutriLog: db.getAllSync('SELECT * FROM nutri_log'),
    nutriAlimentos: db.getAllSync('SELECT * FROM nutri_alimentos'),
    nutriAgua: db.getAllSync('SELECT * FROM nutri_agua'),
    nutriConfig: kvGet<unknown>('nutri', null),
    nutriFavoritos: kvGet<unknown>('nutriFavoritos', null),
    nutriMedidas: kvGet<unknown>('nutriMedidas', null),
  };
}

type Row = Record<string, SQLite.SQLiteBindValue>;
export function importAll(data: ReturnType<typeof exportAll>) {
  if (data?.app !== 'ritmo') throw new Error('Arquivo não é um backup do Ritmo.');
  const insertRows = (table: string, rows: unknown[]) => {
    for (const r of rows as Row[]) {
      const keys = Object.keys(r);
      db.runSync(
        `INSERT OR REPLACE INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`,
        ...keys.map((k) => r[k]),
      );
    }
  };
  db.withTransactionSync(() => {
    insertRows('activities', data.activities);
    insertRows('tracks', data.tracks);
    insertRows('heartrate', data.heartrate);
    insertRows('gear', data.gear);
    insertRows('goals', data.goals);
    insertRows('nutri_log', data.nutriLog ?? []);
    insertRows('nutri_alimentos', data.nutriAlimentos ?? []);
    insertRows('nutri_agua', data.nutriAgua ?? []);
    for (const a of data.activities as { id: number; type: ActivityType }[]) {
      const t = (data.tracks as { activity_id: number; data: string }[]).find((x) => x.activity_id === a.id);
      if (t) storeEfforts(a.id, a.type, JSON.parse(t.data));
    }
  });
  if (data.profile) kvSet('profile', data.profile);
  if (data.nutriConfig) kvSet('nutri', data.nutriConfig);
  if (data.nutriFavoritos) kvSet('nutriFavoritos', data.nutriFavoritos);
  if (data.nutriMedidas) kvSet('nutriMedidas', data.nutriMedidas);
  emitDataChange();
}

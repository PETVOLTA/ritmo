export type ActivityType = 'run' | 'walk' | 'ride' | 'hike' | 'treadmill' | 'workout' | 'gym';

export const ACTIVITY_TYPES: { key: ActivityType; label: string; icon: string; gps: boolean }[] = [
  { key: 'run', label: 'Corrida', icon: 'figure.run', gps: true },
  { key: 'walk', label: 'Caminhada', icon: 'figure.walk', gps: true },
  { key: 'ride', label: 'Pedal', icon: 'bicycle', gps: true },
  { key: 'hike', label: 'Trilha', icon: 'figure.hiking', gps: true },
  { key: 'treadmill', label: 'Esteira', icon: 'figure.run.treadmill', gps: false },
  { key: 'workout', label: 'Funcional / Hyrox', icon: 'figure.cross.training', gps: false },
  { key: 'gym', label: 'Academia', icon: 'dumbbell.fill', gps: false },
];

/** HYROX livre: só o tempo, sem marcar estações. É um treino funcional sem distância com HYROX no nome. */
export const HYROX_LIVRE = 'HYROX';
export const ehHyroxLivre = (a: { type: ActivityType; title: string; distance: number; guided?: string | null }) =>
  a.type === 'workout' && !a.distance && !a.guided && /\bhyrox\b/i.test(a.title);

export const typeLabel = (t: ActivityType) => ACTIVITY_TYPES.find((x) => x.key === t)?.label ?? t;
export const typeIcon = (t: ActivityType) => ACTIVITY_TYPES.find((x) => x.key === t)?.icon ?? 'figure.run';
export const isPaceType = (t: ActivityType) => t !== 'ride';

/** Ponto de GPS: [timestamp ms, lat, lon, altitude m | null, velocidade m/s | null, segmento] */
export type TrackPoint = [number, number, number, number | null, number | null, number];

export type Split = { km: number; distance: number; time: number; elev: number };
export type BestEffort = { label: string; meters: number; time: number };

export type Activity = {
  id: number;
  type: ActivityType;
  title: string;
  description: string;
  start_ts: number;
  end_ts: number;
  distance: number; // m
  moving_time: number; // s
  elapsed_time: number; // s
  elev_gain: number; // m
  max_speed: number; // m/s
  calories: number;
  gear_id: number | null;
  effort: number | null; // 1..10
  photo_uri: string | null;
  avg_hr: number | null;
  max_hr: number | null;
  manual: number; // 0/1
  preview: string | null; // JSON [[lat,lon],...] simplificado para miniaturas
  health_uuid: string | null; // treino importado do app Saúde (ex.: relógio Haylou)
  source: string | null; // 'gps' | 'manual' | nome do app de origem
  cloud_id: string | null; // id na Matilha (Supabase), se já foi enviado
  visibility: Visibility | null; // quem vê na Matilha (null = padrão do perfil)
  guided?: string | null; // JSON das etapas quando foi treino guiado
  tipo?: 'linear' | 'leve' | 'tiros' | null; // que corrida foi (tipo-corrida.ts)
  tipo_por?: 'app' | 'pessoa' | null; // quem definiu; o que a pessoa escolheu o app não muda
};

export type Visibility = 'public' | 'followers' | 'private';
export const VISIBILITY: { key: Visibility; label: string; hint: string; icon: string }[] = [
  { key: 'public', label: 'Todos', hint: 'Qualquer atleta do FLOWRITMO', icon: 'globe' },
  { key: 'followers', label: 'Matilha', hint: 'Só quem segue você', icon: 'person.2.fill' },
  { key: 'private', label: 'Só eu', hint: 'Ninguém mais vê', icon: 'lock.fill' },
];

export type Gear = {
  id: number;
  name: string;
  kind: 'shoe' | 'bike';
  start_km: number;
  limit_km: number;
  retired: number;
  is_default: number;
};

export type Goal = { id: number; period: 'week' | 'month' | 'year'; scope: 'run' | 'ride' | 'all'; target_km: number };

export type Profile = {
  name: string;
  photo: string | null;
  weight: number; // kg
  heightCm: number | null;
  birthDate: string | null; // AAAA-MM-DD
  sex: 'M' | 'F' | null;
  birthYear: number | null;
  maxHr: number | null;
  voice: boolean;
  voiceEveryKm: number;
  healthConnected: boolean;
  saveToHealth: boolean;
  /** Zona de privacidade: some com a rota perto de casa para os outros. */
  privacyZone: { lat: number; lon: number; radius: number } | null;
  /** Esconde também os primeiros/últimos metros de toda rota. */
  privacyTrimM: number;
  defaultVisibility: Visibility;
  username: string | null;
  city: string | null;
};

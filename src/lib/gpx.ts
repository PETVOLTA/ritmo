// Lê arquivos GPX exportados por outros apps/relógios (ex.: Haylou Fun). Funções puras — testadas.
import { cumulative, elevationGain, estimateCalories, haversine, maxSpeed, movingTime, previewCoords } from './geo';
import type { Activity, ActivityType, TrackPoint } from './types';

export type GpxResult = {
  type: ActivityType;
  creator: string;
  start: number;
  end: number;
  distance: number;
  moving: number;
  elapsed: number;
  calories: number;
  elev: number;
  maxSpeed: number;
  track: TrackPoint[];
  hr: [number, number][];
  preview: string;
};

/** Sem ponto por mais que isto (s) e praticamente sem sair do lugar = pausa. */
const PAUSE_GAP_S = 10;
const PAUSE_SPEED = 0.9;

const tag = (xml: string, name: string) => new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>\\s*([^<]*?)\\s*</`, 'i').exec(xml)?.[1] ?? null;
const attr = (attrs: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(attrs)?.[1] ?? null;

function guessType(label: string, speed: number): ActivityType {
  const k = label.toLowerCase();
  if (/run|corrida|^9$/.test(k)) return 'run';
  if (/cycl|bik|ride|pedal|^1$/.test(k)) return 'ride';
  if (/hik|trek|trilha/.test(k)) return 'hike';
  if (/walk|caminhada/.test(k)) return 'walk';
  // o arquivo não diz a modalidade: decide pela velocidade média em movimento
  if (speed > 5.6) return 'ride';
  return speed > 0 && speed < 1.8 ? 'walk' : 'run';
}

/** Lança erro com mensagem para o usuário quando o arquivo não serve. */
export function parseGpx(xml: string, weightKg: number): GpxResult {
  const head = /<gpx\b([^>]*)>/i.exec(xml);
  if (!head) throw new Error('Este arquivo não é um GPX válido.');
  const raw: TrackPoint[] = [];
  const hr: [number, number][] = [];
  const segs = xml.match(/<trkseg\b[^>]*>[\s\S]*?<\/trkseg>/gi) ?? [];
  let coords = 0;
  segs.forEach((seg, s) => {
    for (const m of seg.matchAll(/<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/gi)) {
      const lat = parseFloat(attr(m[1], 'lat') ?? '');
      const lon = parseFloat(attr(m[1], 'lon') ?? '');
      if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) || (lat === 0 && lon === 0)) continue;
      coords++;
      const body = m[2] ?? '';
      const t = Date.parse(tag(body, 'time') ?? '');
      if (Number.isNaN(t)) continue;
      const ele = parseFloat(tag(body, 'ele') ?? '');
      raw.push([t, lat, lon, Number.isFinite(ele) ? ele : null, null, s]);
      const bpm = parseInt(tag(body, 'hr') ?? '', 10);
      if (bpm > 20 && bpm < 260) hr.push([t, bpm]);
    }
  });
  if (raw.length < 2) throw new Error(coords > 1 ? 'Este GPX só tem o desenho da rota, sem os horários. Exporte o treino, não a rota.' : 'Este GPX não tem trajeto.');

  raw.sort((a, b) => a[0] - b[0]);
  // relógio sem barômetro manda altitude 0 em tudo: trata como "sem altitude"
  const semAltitude = raw.every((p) => !p[3]);
  let seg = 0;
  const track: TrackPoint[] = [];
  raw.forEach((p, i) => {
    const q = raw[i - 1];
    if (q) {
      const dt = (p[0] - q[0]) / 1000;
      if (dt <= 0) return; // horário repetido
      if (p[5] !== q[5] || (dt > PAUSE_GAP_S && haversine(q[1], q[2], p[1], p[2]) / dt < PAUSE_SPEED)) seg++;
    }
    track.push([p[0], p[1], p[2], semAltitude ? null : p[3], null, seg]);
  });
  if (track.length < 2) throw new Error('Este GPX não tem trajeto.');

  const start = track[0][0];
  const end = track[track.length - 1][0];
  const runMoving = movingTime(track, 'walk') || (end - start) / 1000;
  const gps = cumulative(track, 'ride').dist.at(-1) ?? 0;
  const type = guessType(tag(xml.replace(/<trkseg[\s\S]*<\/trkseg>/i, ''), 'type') ?? '', gps / Math.max(1, runMoving));
  const own = cumulative(track, type).dist.at(-1) ?? 0;
  // distância informada pelo relógio, se for coerente com o trajeto
  const told = parseFloat(tag(xml, 'totalDistance') ?? '');
  const distance = told > 0 && Math.abs(told - own) <= own * 0.1 ? told : own;
  if (distance < 50) throw new Error('O trajeto deste GPX é curto demais.');
  const moving = movingTime(track, type) || (end - start) / 1000;
  return {
    type,
    creator: (attr(head[1], 'creator') ?? '').replace(/^hay\s?lou.*/i, 'Haylou Fun').slice(0, 40) || 'GPX',
    start,
    end,
    distance,
    moving,
    elapsed: (end - start) / 1000,
    calories: Math.round(estimateCalories(type, distance, moving, weightKg)),
    elev: elevationGain(track),
    maxSpeed: maxSpeed(track, type),
    track,
    hr,
    preview: JSON.stringify(previewCoords(track)),
  };
}

/** O treino que já está no app é este mesmo do arquivo? (mesmo horário e não é musculação) */
export function sameWorkout(a: Pick<Activity, 'start_ts' | 'end_ts' | 'type'>, g: Pick<GpxResult, 'start' | 'end'>): boolean {
  if (a.type === 'gym') return false;
  const over = Math.min(a.end_ts, g.end) - Math.max(a.start_ts, g.start);
  const shorter = Math.max(1, Math.min(a.end_ts - a.start_ts, g.end - g.start));
  return over / shorter >= 0.6;
}

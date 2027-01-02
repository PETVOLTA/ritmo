// Cálculos puros (sem dependência de React Native) — testáveis em Node.
import type { ActivityType, BestEffort, Split, TrackPoint } from './types';

const R_EARTH = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Velocidade máxima plausível por modalidade (m/s) — descarta "saltos" de GPS. */
export function maxPlausibleSpeed(type: ActivityType): number {
  return type === 'ride' ? 28 : 12;
}

/** Velocidade abaixo da qual consideramos parado (m/s). */
const STOP_SPEED: Record<ActivityType, number> = {
  run: 0.9,
  walk: 0.4,
  hike: 0.3,
  ride: 1.2,
  treadmill: 0,
  workout: 0,
  gym: 0,
};

export type Cumulative = {
  /** distância acumulada (m) por ponto */
  dist: number[];
  /** tempo ativo acumulado (s) por ponto — exclui pausas manuais */
  time: number[];
};

/** Distância/tempo acumulados, ignorando o intervalo entre segmentos (pausas). */
export function cumulative(points: TrackPoint[], type: ActivityType): Cumulative {
  const dist: number[] = [];
  const time: number[] = [];
  const vmax = maxPlausibleSpeed(type);
  let d = 0;
  let t = 0;
  for (let i = 0; i < points.length; i++) {
    if (i > 0) {
      const p = points[i - 1];
      const q = points[i];
      if (p[5] === q[5]) {
        const dt = (q[0] - p[0]) / 1000;
        const step = haversine(p[1], p[2], q[1], q[2]);
        if (dt > 0) {
          t += dt;
          if (step / dt <= vmax) d += step;
        }
      }
    }
    dist.push(d);
    time.push(t);
  }
  return { dist, time };
}

/** Tempo em movimento (s): soma dos intervalos em que a velocidade passou do limite de parado. */
export function movingTime(points: TrackPoint[], type: ActivityType): number {
  const vmin = STOP_SPEED[type];
  const vmax = maxPlausibleSpeed(type);
  let mt = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1];
    const q = points[i];
    if (p[5] !== q[5]) continue;
    const dt = (q[0] - p[0]) / 1000;
    if (dt <= 0) continue;
    const step = haversine(p[1], p[2], q[1], q[2]);
    const v = step / dt;
    if (v > vmax) continue;
    // buraco do GPS: a distância dele conta inteira, então o tempo também conta
    // (descontando só o que passar do ritmo de "parado"). Senão a velocidade sai absurda.
    if (dt > 30) mt += vmin > 0 ? Math.min(dt, step / vmin) : dt;
    else if (v >= vmin) mt += dt;
  }
  return mt;
}

/** Tempo (s) que o GPS ficou sem sinal com a pessoa andando: nesses trechos o mapa vira linha reta. */
export function tempoSemGps(points: TrackPoint[]): number {
  let s = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1];
    const q = points[i];
    const dt = (q[0] - p[0]) / 1000;
    if (p[5] === q[5] && dt > 60 && haversine(p[1], p[2], q[1], q[2]) > 150) s += dt;
  }
  return s;
}

/** Ganho de elevação com suavização (média móvel) e histerese, para não somar ruído do GPS. */
export function elevationGain(points: TrackPoint[], threshold = 3): number {
  const alts = points.map((p) => p[3]).filter((a): a is number => a != null && isFinite(a));
  if (alts.length < 3) return 0;
  const w = 5;
  const smooth = alts.map((_, i) => {
    const a = Math.max(0, i - w);
    const b = Math.min(alts.length, i + w + 1);
    let s = 0;
    for (let j = a; j < b; j++) s += alts[j];
    return s / (b - a);
  });
  let gain = 0;
  let ref = smooth[0];
  for (const h of smooth) {
    if (h - ref >= threshold) {
      gain += h - ref;
      ref = h;
    } else if (h < ref) {
      ref = h;
    }
  }
  return gain;
}

export function maxSpeed(points: TrackPoint[], type: ActivityType): number {
  // velocidade máxima sustentada em ~10 s, para evitar picos falsos
  const vmax = maxPlausibleSpeed(type);
  let best = 0;
  let j = 0;
  const c = cumulative(points, type);
  for (let i = 0; i < points.length; i++) {
    while (j < i && points[i][0] - points[j][0] > 10000) j++;
    const dt = c.time[i] - c.time[j];
    if (dt >= 5) {
      const v = (c.dist[i] - c.dist[j]) / dt;
      if (v <= vmax && v > best) best = v;
    }
  }
  return best;
}

/** Interpola o tempo ativo em que a distância acumulada atinge `target`. */
function timeAtDistance(c: Cumulative, target: number, from = 0): { t: number; idx: number } | null {
  for (let i = Math.max(1, from); i < c.dist.length; i++) {
    if (c.dist[i] >= target) {
      const d0 = c.dist[i - 1];
      const d1 = c.dist[i];
      const f = d1 > d0 ? (target - d0) / (d1 - d0) : 0;
      return { t: c.time[i - 1] + f * (c.time[i] - c.time[i - 1]), idx: i };
    }
  }
  return null;
}

/** Parciais a cada `unit` metros (padrão 1 km). A última pode ser parcial. */
export function splits(points: TrackPoint[], type: ActivityType, unit = 1000): Split[] {
  if (points.length < 2) return [];
  const c = cumulative(points, type);
  const total = c.dist[c.dist.length - 1];
  const out: Split[] = [];
  let prevT = 0;
  let prevIdx = 0;
  let k = 1;
  const altAt = (i: number) => {
    for (let j = i; j >= 0; j--) if (points[j][3] != null) return points[j][3] as number;
    return 0;
  };
  while (k * unit <= total) {
    const r = timeAtDistance(c, k * unit, prevIdx);
    if (!r) break;
    out.push({ km: k, distance: unit, time: r.t - prevT, elev: altAt(r.idx) - altAt(prevIdx) });
    prevT = r.t;
    prevIdx = r.idx;
    k++;
  }
  const rest = total - (k - 1) * unit;
  if (rest > unit * 0.05) {
    const last = c.time[c.time.length - 1];
    out.push({ km: k - 1 + rest / unit, distance: rest, time: last - prevT, elev: altAt(points.length - 1) - altAt(prevIdx) });
  }
  return out;
}

export const BEST_EFFORT_TARGETS: { label: string; meters: number; types: ActivityType[] }[] = [
  { label: '400 m', meters: 400, types: ['run'] },
  { label: '1 km', meters: 1000, types: ['run'] },
  { label: '1 milha', meters: 1609.34, types: ['run'] },
  { label: '3 km', meters: 3000, types: ['run'] },
  { label: '5 km', meters: 5000, types: ['run', 'ride'] },
  { label: '10 km', meters: 10000, types: ['run', 'ride'] },
  { label: '15 km', meters: 15000, types: ['run'] },
  { label: 'Meia maratona', meters: 21097.5, types: ['run'] },
  { label: '20 km', meters: 20000, types: ['ride'] },
  { label: '30 km', meters: 30000, types: ['run'] },
  { label: 'Maratona', meters: 42195, types: ['run'] },
  { label: '40 km', meters: 40000, types: ['ride'] },
  { label: '50 km', meters: 50000, types: ['ride'] },
  { label: '100 km', meters: 100000, types: ['ride'] },
];

/** Recorta a rota entre duas distâncias (m), para compartilhar só o "meio" do treino. */
export function sliceTrack(points: TrackPoint[], type: ActivityType, fromM: number, toM: number): TrackPoint[] {
  if (points.length < 2) return points;
  const c = cumulative(points, type);
  let i0 = 0;
  while (i0 < points.length - 1 && c.dist[i0] < fromM) i0++;
  let i1 = points.length - 1;
  while (i1 > i0 && c.dist[i1] > toM) i1--;
  return points.slice(i0, i1 + 1);
}

/** Distância e tempo em movimento de um pedaço da rota. */
export function trackTotals(points: TrackPoint[], type: ActivityType) {
  const c = cumulative(points, type);
  const n = points.length - 1;
  return { distance: n > 0 ? c.dist[n] : 0, time: n > 0 ? c.time[n] : 0 };
}

/** Melhor tempo para cobrir cada distância-alvo dentro da atividade (janela deslizante). */
export function bestEfforts(points: TrackPoint[], type: ActivityType): BestEffort[] {
  const c = cumulative(points, type);
  const total = c.dist[c.dist.length - 1] ?? 0;
  const out: BestEffort[] = [];
  for (const target of BEST_EFFORT_TARGETS) {
    if (!target.types.includes(type) || target.meters > total) continue;
    let best = Infinity;
    let j = 0;
    for (let i = 0; i < c.dist.length; i++) {
      // avança o início da janela enquanto ainda cobrimos a distância
      while (j + 1 < i && c.dist[i] - c.dist[j + 1] >= target.meters) j++;
      const span = c.dist[i] - c.dist[j];
      if (span >= target.meters && span > 0) {
        // ajusta proporcionalmente o excesso de distância
        const t = (c.time[i] - c.time[j]) * (target.meters / span);
        if (t < best) best = t;
      }
    }
    if (isFinite(best)) out.push({ label: target.label, meters: target.meters, time: best });
  }
  return out;
}

/** Série para gráficos: [distância km, pace s/km ou velocidade km/h, altitude m] a cada ~`step` m. */
export function chartSeries(points: TrackPoint[], type: ActivityType, step = 50) {
  const c = cumulative(points, type);
  const pace: { x: number; y: number }[] = [];
  const speed: { x: number; y: number }[] = [];
  const elev: { x: number; y: number }[] = [];
  let next = 0;
  let j = 0;
  for (let i = 0; i < points.length; i++) {
    if (c.dist[i] < next) continue;
    next = c.dist[i] + step;
    // janela de ~200 m para suavizar
    while (j < i && c.dist[i] - c.dist[j] > 200) j++;
    const dd = c.dist[i] - c.dist[j];
    const dt = c.time[i] - c.time[j];
    const x = c.dist[i] / 1000;
    if (dd > 30 && dt > 0) {
      const v = dd / dt;
      speed.push({ x, y: v * 3.6 });
      const p = 1000 / v;
      if (p < 1800) pace.push({ x, y: p });
    }
    if (points[i][3] != null) elev.push({ x, y: points[i][3] as number });
  }
  return { pace, speed, elev };
}

/** Simplificação Douglas-Peucker (em graus, aproximado) para miniaturas e cards. */
export function simplify(coords: [number, number][], tolerance = 0.00002): [number, number][] {
  if (coords.length <= 2) return coords;
  const sqSegDist = (p: [number, number], a: [number, number], b: [number, number]) => {
    let x = a[0];
    let y = a[1];
    let dx = b[0] - x;
    let dy = b[1] - y;
    if (dx !== 0 || dy !== 0) {
      const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) {
        x = b[0];
        y = b[1];
      } else if (t > 0) {
        x += dx * t;
        y += dy * t;
      }
    }
    dx = p[0] - x;
    dy = p[1] - y;
    return dx * dx + dy * dy;
  };
  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const stack: [number, number][] = [[0, coords.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    let maxD = sqTol;
    let idx = -1;
    for (let i = first + 1; i < last; i++) {
      const d = sqSegDist(coords[i], coords[first], coords[last]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx > -1) {
      keep[idx] = 1;
      stack.push([first, idx], [idx, last]);
    }
  }
  return coords.filter((_, i) => keep[i]);
}

/** Reduz até no máximo `max` pontos (para miniaturas). */
export function previewCoords(points: TrackPoint[], max = 300): [number, number][] {
  let coords = points.map((p) => [p[1], p[2]] as [number, number]);
  let tol = 0.00002;
  coords = simplify(coords, tol);
  while (coords.length > max) {
    tol *= 2;
    coords = simplify(coords, tol);
  }
  return coords.map(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5]);
}

/** Calorias estimadas (kcal) por MET/distância. */
export function estimateCalories(type: ActivityType, distanceM: number, movingS: number, weightKg: number): number {
  const km = distanceM / 1000;
  const h = movingS / 3600;
  switch (type) {
    case 'run':
    case 'treadmill':
      return weightKg * km * 1.036;
    case 'walk':
      return weightKg * km * 0.55;
    case 'hike':
      return weightKg * km * 0.75;
    case 'ride': {
      const kmh = h > 0 ? km / h : 0;
      const met = kmh < 16 ? 4 : kmh < 19 ? 6.8 : kmh < 22 ? 8 : kmh < 25 ? 10 : 12;
      return met * weightKg * h;
    }
    case 'workout':
      return 8 * weightKg * h;
    case 'gym':
      return 5 * weightKg * h; // musculação (MET médio, com os descansos)
  }
}

/** Zonas de FC (Z1..Z5) como frações da FC máx. */
export const HR_ZONES = [
  { name: 'Z1 Recuperação', from: 0.5, to: 0.6 },
  { name: 'Z2 Base', from: 0.6, to: 0.7 },
  { name: 'Z3 Moderado', from: 0.7, to: 0.8 },
  { name: 'Z4 Limiar', from: 0.8, to: 0.9 },
  { name: 'Z5 Máximo', from: 0.9, to: 1.5 },
];

/** Tempo (s) em cada zona, a partir de amostras [ts ms, bpm]. */
export function hrZoneTimes(samples: [number, number][], maxHr: number): number[] {
  const out = [0, 0, 0, 0, 0];
  for (let i = 1; i < samples.length; i++) {
    const dt = Math.min(60, (samples[i][0] - samples[i - 1][0]) / 1000);
    const f = samples[i - 1][1] / maxHr;
    let z = HR_ZONES.findIndex((zz) => f >= zz.from && f < zz.to);
    if (z < 0) z = f < 0.5 ? 0 : 4;
    out[z] += dt;
  }
  return out;
}

// ---------- formatação ----------

export function fmtDuration(totalS: number): string {
  const s = Math.max(0, Math.round(totalS));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return h > 0 ? `${h}:${mm}:${String(sec).padStart(2, '0')}` : `${mm}:${String(sec).padStart(2, '0')}`;
}

export function fmtHuman(totalS: number): string {
  const s = Math.round(totalS);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}min`;
  if (m > 0) return `${m}min ${String(s % 60).padStart(2, '0')}s`;
  return `${s}s`;
}

/** Pace em min/km a partir de s/km. */
export function fmtPace(secPerKm: number | null | undefined): string {
  if (!secPerKm || !isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return '--:--';
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtKm(m: number, digits = 2): string {
  return (m / 1000).toFixed(digits).replace('.', ',');
}

export function fmtSpeed(mps: number): string {
  return (mps * 3.6).toFixed(1).replace('.', ',');
}

export function paceFrom(distanceM: number, timeS: number): number | null {
  return distanceM > 10 ? timeS / (distanceM / 1000) : null;
}

// ---------- inclinação, pace ajustado (GAP), Zonas Lobo e previsão ----------

/** Custo energético da corrida em função da inclinação (Minetti 2002), J/kg/m. i = fração (0,05 = 5%). */
export function runCost(i: number): number {
  const g = Math.max(-0.45, Math.min(0.45, i));
  return 155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6;
}

export type GradeBin = { x: number; grade: number; pace: number | null; gap: number | null };

/** Divide o percurso em trechos (padrão 100 m): inclinação (%), pace real e pace ajustado à inclinação. */
export function gradeSeries(points: TrackPoint[], type: ActivityType, bin = 100): GradeBin[] {
  const c = cumulative(points, type);
  const total = c.dist[c.dist.length - 1] ?? 0;
  if (total < bin * 2) return [];
  // altitude suavizada
  const alt = points.map((p) => p[3]);
  const sm = alt.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let j = Math.max(0, i - 5); j <= Math.min(alt.length - 1, i + 5); j++) {
      const a = alt[j];
      if (a != null) {
        s += a;
        n++;
      }
    }
    return n ? s / n : null;
  });
  const at = (target: number) => {
    let i = 1;
    while (i < c.dist.length && c.dist[i] < target) i++;
    if (i >= c.dist.length) i = c.dist.length - 1;
    const d0 = c.dist[i - 1];
    const d1 = c.dist[i];
    const f = d1 > d0 ? (target - d0) / (d1 - d0) : 0;
    const a0 = sm[i - 1];
    const a1 = sm[i];
    return {
      t: c.time[i - 1] + f * (c.time[i] - c.time[i - 1]),
      alt: a0 != null && a1 != null ? a0 + f * (a1 - a0) : (a1 ?? a0),
    };
  };
  const out: GradeBin[] = [];
  for (let d = 0; d + bin <= total; d += bin) {
    const a = at(d);
    const b = at(d + bin);
    const dt = b.t - a.t;
    const grade = a.alt != null && b.alt != null ? (b.alt - a.alt) / bin : 0;
    const pace = dt > 0 ? dt / (bin / 1000) : null;
    const gap = pace != null ? pace / (runCost(grade) / 3.6) : null;
    out.push({ x: (d + bin / 2) / 1000, grade: Math.max(-30, Math.min(30, grade * 100)), pace, gap });
  }
  return out;
}

/** Pace médio ajustado à inclinação (s/km) da atividade inteira. */
export function gapPace(points: TrackPoint[], type: ActivityType): number | null {
  const bins = gradeSeries(points, type).filter((b) => b.gap != null && b.pace != null && b.pace < 1800);
  if (!bins.length) return null;
  const totalTime = bins.reduce((s, b) => s + (b.pace as number) * 0.1, 0);
  const adjTime = bins.reduce((s, b) => s + (b.gap as number) * 0.1, 0);
  const dist = bins.length * 0.1;
  return totalTime > 0 ? adjTime / dist : null;
}

/** Zonas Lobo (ritmo), relativas ao pace de limiar (s/km). Fator = pace / limiar. */
export const PACE_ZONES = [
  { name: 'Trote', hint: 'recuperação', from: 1.25, to: 99, color: '#4A90E2' },
  { name: 'Base', hint: 'longão leve', from: 1.12, to: 1.25, color: '#00F52A' },
  { name: 'Caça', hint: 'ritmo forte', from: 1.03, to: 1.12, color: '#FFD60A' },
  { name: 'Ataque', hint: 'limiar', from: 0.97, to: 1.03, color: '#FFB020' },
  { name: 'Sprint', hint: 'tiro', from: 0, to: 0.97, color: '#FF375F' },
];

/** Pace (s/km) que a pessoa seguraria por 1 hora, pelo nível desse esforço (Riegel). */
function paceDeUmaHora(b: { meters: number; time: number }): number {
  // distância que se correria em 60 min: resolve T = t*(D/d)^1.06 para T=3600
  return 3600 / ((b.meters * (3600 / b.time) ** (1 / 1.06)) / 1000);
}

/**
 * Esforço que define o limiar: o melhor de 5 km ou mais; sem isso, o de 3 km; sem isso, o mais longo que houver.
 * Trecho curto não compete com prova longa: 1 km com GPS ruim (ou de carro) faria o limiar virar recorde mundial.
 */
export function esforcoDoLimiar<T extends { meters: number; time: number }>(best: T[]): T | null {
  const ok = best.filter((b) => b.meters >= 1000 && b.time > 0);
  for (const min of [5000, 3000]) {
    const longos = ok.filter((b) => b.meters >= min);
    if (longos.length) return longos.reduce((m, b) => (paceDeUmaHora(b) < paceDeUmaHora(m) ? b : m));
  }
  return ok.length ? ok.reduce((m, b) => (b.meters > m.meters ? b : m)) : null;
}

/** Estima o pace de limiar (s/km) a partir do melhor 5 km/10 km (ou do esforço mais longo disponível). */
export function thresholdPace(best: { meters: number; time: number }[]): number | null {
  const e = esforcoDoLimiar(best);
  return e ? paceDeUmaHora(e) : null;
}

/** Tempo (s) em cada Zona Lobo numa atividade. O ritmo é o de uma janela de ~20 s: ponto a ponto o GPS oscila demais. */
export function paceZoneTimes(points: TrackPoint[], type: ActivityType, threshold: number): number[] {
  const out = PACE_ZONES.map(() => 0);
  const vmax = maxPlausibleSpeed(type);
  const c = cumulative(points, type);
  let a = 0;
  let b = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1];
    const q = points[i];
    if (p[5] !== q[5]) continue;
    const dt = (q[0] - p[0]) / 1000;
    if (dt <= 0 || dt > 30) continue;
    const meio = (p[0] + q[0]) / 2;
    while (a < i - 1 && (points[a][5] !== q[5] || meio - points[a][0] > 10000)) a++;
    if (b < i) b = i;
    while (b + 1 < points.length && points[b + 1][5] === q[5] && points[b + 1][0] - meio <= 10000) b++;
    const t = c.time[b] - c.time[a];
    const v = t > 0 ? (c.dist[b] - c.dist[a]) / t : 0;
    if (v < 0.5 || v > vmax) continue;
    const f = 1000 / v / threshold;
    const z = PACE_ZONES.findIndex((zz) => f >= zz.from && f < zz.to);
    if (z >= 0) out[z] += dt;
  }
  return out;
}

/** Previsão de prova (Riegel com expoente 1,06) a partir de um esforço conhecido. */
export function riegel(time: number, fromM: number, toM: number, k = 1.06): number {
  return time * (toM / fromM) ** k;
}

export const RACE_TARGETS = [
  { label: '5 km', meters: 5000 },
  { label: '10 km', meters: 10000 },
  { label: 'Meia maratona', meters: 21097.5 },
  { label: 'Maratona', meters: 42195 },
];

/**
 * Previsão aprimorada: usa os melhores esforços (com data) e dá mais peso aos recentes e às
 * distâncias mais próximas da prova. Retorna o tempo previsto (s) para cada distância.
 */
export function predictRaces(
  efforts: { meters: number; time: number; ts: number }[],
  now = Date.now(),
): { label: string; meters: number; time: number }[] {
  const recentes = efforts.filter((e) => e.meters >= 1000 && e.time > 0 && now - e.ts < 180 * 86400000);
  // esforço muito acima do nível da pessoa é GPS ruim: fica fora da previsão
  const base = thresholdPace(recentes) ?? 0;
  const usable = recentes.filter((e) => paceDeUmaHora(e) >= base * 0.9);
  if (!usable.length) return [];
  return RACE_TARGETS.map((t) => {
    let wsum = 0;
    let acc = 0;
    for (const e of usable) {
      const ageDays = (now - e.ts) / 86400000;
      const recency = Math.exp(-ageDays / 60); // meia-vida ~6 semanas
      const closeness = 1 / (1 + Math.abs(Math.log(t.meters / e.meters)));
      const w = recency * closeness;
      acc += w * Math.log(riegel(e.time, e.meters, t.meters));
      wsum += w;
    }
    return { label: t.label, meters: t.meters, time: Math.exp(acc / wsum) };
  });
}

/** Previsão atual + como estava há 30 dias (para mostrar a evolução). */
export function predictWithTrend(efforts: { meters: number; time: number; ts: number }[]) {
  const now = Date.now();
  const cur = predictRaces(efforts, now);
  const monthAgo = now - 30 * 86400000;
  const prev = predictRaces(
    efforts.filter((e) => e.ts < monthAgo),
    monthAgo,
  );
  return cur.map((r) => ({ ...r, prev: prev.find((x) => x.meters === r.meters)?.time ?? null }));
}

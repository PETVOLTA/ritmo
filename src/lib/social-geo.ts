// Cálculos da parte social (puros, testáveis em Node): zona de privacidade,
// validação de trajeto (Território/Alfa), Caçada 100 m e tempo do X1.
import { cumulative, haversine, simplify } from './geo';
import type { ActivityType, TrackPoint } from './types';

export type LatLon = [number, number];
export type PrivacyZone = { lat: number; lon: number; radius: number };

// ---------- geometria local (metros) ----------
function toXY(origin: LatLon, p: LatLon): [number, number] {
  const k = Math.cos((origin[0] * Math.PI) / 180);
  return [(p[1] - origin[1]) * 111320 * k, (p[0] - origin[0]) * 110574];
}

/** Distância (m) do ponto p ao segmento a-b. */
export function distToSegment(p: LatLon, a: LatLon, b: LatLon): number {
  const [px, py] = toXY(a, p);
  const [bx, by] = toXY(a, b);
  const len2 = bx * bx + by * by;
  let t = len2 ? (px * bx + py * by) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - t * bx, py - t * by);
}

/** Distância (m) do ponto à linha (polilinha). */
export function distToLine(p: LatLon, line: LatLon[]): number {
  if (line.length === 1) return haversine(p[0], p[1], line[0][0], line[0][1]);
  let best = Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, distToSegment(p, line[i - 1], line[i]));
  return best;
}

export function lineLength(line: LatLon[]): number {
  let d = 0;
  for (let i = 1; i < line.length; i++) d += haversine(line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]);
  return d;
}

/** Pontos da linha a cada `step` m (para checar se o caminho inteiro foi percorrido). */
export function resample(line: LatLon[], step = 20): LatLon[] {
  if (line.length < 2) return line;
  const out: LatLon[] = [line[0]];
  let carry = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    const seg = haversine(a[0], a[1], b[0], b[1]);
    let pos = step - carry;
    while (pos <= seg) {
      const t = pos / seg;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      pos += step;
    }
    carry = seg - (pos - step);
  }
  const last = line[line.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

// ---------- zona de privacidade ----------
/**
 * Rota que os outros veem: some tudo que estiver dentro da zona (perto de casa)
 * e também os primeiros/últimos `trimM` metros. Devolve trechos separados.
 */
export function privateRoute(points: TrackPoint[], zone: PrivacyZone | null, trimM = 0): LatLon[][] {
  if (points.length < 2) return [];
  const c = cumulative(points, 'run');
  const total = c.dist[c.dist.length - 1];
  const segs: LatLon[][] = [];
  let cur: LatLon[] = [];
  let lastSeg = points[0][5];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const hidden =
      (zone && haversine(p[1], p[2], zone.lat, zone.lon) <= zone.radius) || c.dist[i] < trimM || total - c.dist[i] < trimM;
    if (hidden || p[5] !== lastSeg) {
      if (cur.length > 1) segs.push(cur);
      cur = [];
    }
    lastSeg = p[5];
    if (!hidden) cur.push([p[1], p[2]]);
  }
  if (cur.length > 1) segs.push(cur);
  // simplifica e arredonda (~1 m) para ficar leve
  return segs.map((s) => simplify(s, 0.00002).map(([a, b]) => [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5] as LatLon));
}

// ---------- trava contra trapaça ----------
const SPEED_LIMIT: Record<ActivityType, number> = {
  run: 6.7, // 24 km/h sustentados por 10 s
  walk: 3.5,
  hike: 3.5,
  ride: 22,
  treadmill: 6.7,
  workout: 6.7,
  gym: 0,
};

/** Maior velocidade sustentada por `windowS` segundos (m/s). Usa as posições, não o "speed" do GPS. */
export function maxSustainedSpeed(points: TrackPoint[], windowS = 10): number {
  let best = 0;
  let j = 0;
  let distAcc = 0;
  const d: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    distAcc += points[i][5] === points[i - 1][5] ? haversine(points[i - 1][1], points[i - 1][2], points[i][1], points[i][2]) : 0;
    d.push(distAcc);
  }
  for (let i = 1; i < points.length; i++) {
    while (j < i && (points[i][0] - points[j][0]) / 1000 > windowS) j++;
    if (j > 0 && (points[i][0] - points[j - 1][0]) / 1000 >= windowS && points[j - 1][5] === points[i][5]) {
      const dt = (points[i][0] - points[j - 1][0]) / 1000;
      best = Math.max(best, (d[i] - d[j - 1]) / dt);
    }
  }
  return best;
}

export function speedCheck(points: TrackPoint[], type: ActivityType): { ok: boolean; max: number } {
  const max = maxSustainedSpeed(points);
  return { ok: max <= SPEED_LIMIT[type], max };
}

// ---------- Território: validar passagem pelo trajeto ----------
export type SegmentResult = { valid: true; time: number; startTs: number } | { valid: false; reason: string };

export const SEGMENT_RULES = { endpointM: 30, corridorM: 35, coverage: 0.9 };

/**
 * Vale se: passou a até 30 m da largada, depois a até 30 m da chegada, ficou a até 35 m
 * da linha em ≥90% do caminho, percorreu ≥90% da linha e sem velocidade impossível.
 */
export function matchSegment(points: TrackPoint[], line: LatLon[], type: ActivityType): SegmentResult {
  if (points.length < 2 || line.length < 2) return { valid: false, reason: 'sem GPS' };
  const start = line[0];
  const end = line[line.length - 1];
  const near = (p: TrackPoint, q: LatLon) => haversine(p[1], p[2], q[0], q[1]) <= SEGMENT_RULES.endpointM;
  const lineLen = lineLength(line);
  let best: { time: number; startTs: number } | null = null;
  let reason = 'não passou pela largada';

  for (let i = 0; i < points.length; i++) {
    if (!near(points[i], start)) continue;
    // ponto mais próximo da largada neste "encontro"
    let si = i;
    while (si + 1 < points.length && near(points[si + 1], start)) {
      const dNext = haversine(points[si + 1][1], points[si + 1][2], start[0], start[1]);
      const dCur = haversine(points[si][1], points[si][2], start[0], start[1]);
      if (dNext < dCur) si++;
      else break;
    }
    // procura a chegada depois de ter andado pelo menos metade do trajeto
    let walked = 0;
    let ei = -1;
    for (let k = si + 1; k < points.length; k++) {
      walked += haversine(points[k - 1][1], points[k - 1][2], points[k][1], points[k][2]);
      if (walked > lineLen * 2.5) break; // se desviou demais, desiste deste começo
      if (walked >= lineLen * 0.5 && near(points[k], end)) {
        ei = k;
        while (ei + 1 < points.length && near(points[ei + 1], end) &&
          haversine(points[ei + 1][1], points[ei + 1][2], end[0], end[1]) < haversine(points[ei][1], points[ei][2], end[0], end[1])) ei++;
        break;
      }
    }
    if (ei < 0) {
      reason = 'não chegou na chegada';
      continue;
    }
    const part = points.slice(si, ei + 1);
    const pts = part.map((p) => [p[1], p[2]] as LatLon);
    const inCorridor = pts.filter((p) => distToLine(p, line) <= SEGMENT_RULES.corridorM).length / pts.length;
    if (inCorridor < SEGMENT_RULES.coverage) {
      reason = 'saiu do trajeto';
      continue;
    }
    const samples = resample(line, 20);
    const covered = samples.filter((s) => distToLine(s, pts) <= SEGMENT_RULES.corridorM).length / samples.length;
    if (covered < SEGMENT_RULES.coverage) {
      reason = 'cortou caminho';
      continue;
    }
    if (part.some((p, k) => k > 0 && p[5] !== part[k - 1][5])) {
      reason = 'pausou no meio do trajeto';
      continue;
    }
    if (!speedCheck(part, type).ok) {
      reason = 'velocidade impossível (carro ou bike?)';
      continue;
    }
    const time = (part[part.length - 1][0] - part[0][0]) / 1000;
    if (!best || time < best.time) best = { time, startTs: part[0][0] };
    i = ei;
  }
  return best ? { valid: true, ...best } : { valid: false, reason };
}

// ---------- Caçada 100 m ----------
/**
 * Melhor 100 m em trecho plano (desnível ≤ 1,5 m), com GPS frequente (pontos a cada ≤ 3 s).
 * É aproximado: o GPS do celular erra alguns metros.
 */
export function sprint100(points: TrackPoint[], type: ActivityType): number | null {
  if (type !== 'run' || points.length < 5) return null;
  if (!speedCheck(points, type).ok) return null;
  const c = cumulative(points, type);
  let best = Infinity;
  let j = 0;
  for (let i = 1; i < points.length; i++) {
    while (j + 1 < i && c.dist[i] - c.dist[j + 1] >= 100) j++;
    const span = c.dist[i] - c.dist[j];
    if (span < 100 || points[i][5] !== points[j][5]) continue;
    let flat = true;
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = j; k <= i; k++) {
      if (k > j && points[k][0] - points[k - 1][0] > 3000) flat = false;
      const alt = points[k][3];
      if (alt != null) {
        lo = Math.min(lo, alt);
        hi = Math.max(hi, alt);
      }
    }
    if (!flat || (isFinite(lo) && hi - lo > 1.5)) continue;
    const t = (c.time[i] - c.time[j]) * (100 / span);
    if (t >= 9.5 && t < best) best = t; // abaixo de 9,5 s é erro de GPS
  }
  return isFinite(best) ? Math.round(best * 10) / 10 : null;
}

// ---------- X1 por distância ----------
/** Melhor tempo (s) para cobrir `meters` dentro da atividade, ou null se não chegou. */
export function bestTimeFor(points: TrackPoint[], type: ActivityType, meters: number): number | null {
  const c = cumulative(points, type);
  let best = Infinity;
  let j = 0;
  for (let i = 1; i < c.dist.length; i++) {
    while (j + 1 < i && c.dist[i] - c.dist[j + 1] >= meters) j++;
    const span = c.dist[i] - c.dist[j];
    if (span >= meters) best = Math.min(best, (c.time[i] - c.time[j]) * (meters / span));
  }
  return isFinite(best) ? Math.round(best) : null;
}

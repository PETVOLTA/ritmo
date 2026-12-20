// Geometria do trajeto para os cards de compartilhar: encaixa o percurso na caixa
// e, se pedido, "deita" o desenho no chão em perspectiva (modelo Chão 3D).

export type P = [number, number];

/** Converte [lat, lon] em pontos planos (x para a direita, y para baixo), mantendo a proporção real. */
export function planar(coords: [number, number][]): P[] {
  if (!coords.length) return [];
  const latMid = coords.reduce((s, c) => s + c[0], 0) / coords.length;
  const k = Math.cos((latMid * Math.PI) / 180);
  return coords.map((c) => [c[1] * k, -c[0]]);
}

/** Encaixa os pontos centralizados numa caixa width × height com margem. */
export function fitBox(pts: P[], width: number, height: number, padding = 0): P[] {
  if (!pts.length) return [];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX || 1e-6;
  const h = Math.max(...ys) - minY || 1e-6;
  const scale = Math.min((width - 2 * padding) / w, (height - 2 * padding) / h);
  const ox = (width - w * scale) / 2;
  const oy = (height - h * scale) / 2;
  return pts.map((p) => [ox + (p[0] - minX) * scale, oy + (p[1] - minY) * scale]);
}

/** Inclina o plano para trás (rotação em X) com perspectiva: o topo fica menor, a base maior. */
export function tiltPlane(pts: P[], deg = 58, depth = 2.2): P[] {
  if (!pts.length) return [];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  const t = (deg * Math.PI) / 180;
  const D = size * depth;
  return pts.map(([x, y]) => {
    const dy = y - cy;
    const z = -dy * Math.sin(t); // parte de cima do mapa vai para longe
    const s = D / (D + z);
    return [cx + (x - cx) * s, cy + dy * Math.cos(t) * s];
  });
}

/** Pontos finais na caixa: plano ou deitado no chão. */
export function routePoints(coords: [number, number][], width: number, height: number, padding = 8, tilt = 0): P[] {
  const flat = planar(coords);
  return fitBox(tilt ? tiltPlane(flat, tilt) : flat, width, height, padding);
}

export const pathD = (pts: P[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

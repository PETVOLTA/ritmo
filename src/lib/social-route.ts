// Limpeza do trajeto que vem da nuvem (puro, testado em tests/social.test.ts).
import type { LatLon } from './social-geo';

/** Trajeto vindo da nuvem sempre como [[ [lat,lon], ... ], ...] com números válidos (aceita também a lista simples). */
export function cleanRoute(route: unknown): LatLon[][] | null {
  if (!Array.isArray(route) || !route.length) return null;
  const ok = (p: unknown): p is LatLon =>
    Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0] as number) <= 90 && Math.abs(p[1] as number) <= 180;
  const segs: unknown[] = ok(route[0]) ? [route] : route;
  const out = segs
    .filter((seg): seg is unknown[] => Array.isArray(seg))
    .map((seg) => seg.filter(ok).map((p) => [p[0], p[1]] as LatLon))
    .filter((seg) => seg.length >= 2);
  return out.length ? out : null;
}

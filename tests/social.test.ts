// Testes da parte social (rodar com: npx tsx tests/social.test.ts)
import assert from 'node:assert/strict';

import { bestTimeFor, lineLength, matchSegment, maxSustainedSpeed, privateRoute, sprint100 } from '../src/lib/social-geo';
import type { LatLon } from '../src/lib/social-geo';
import type { TrackPoint } from '../src/lib/types';

const M = 111195; // metros por grau de latitude
/** Corrida para o norte, 1 ponto/s, altitude constante. */
function north(meters: number, speed: number, lat0 = -15.3, t0 = 1_700_000_000_000, alt = 650, seg = 0): TrackPoint[] {
  const n = Math.round(meters / speed);
  return Array.from({ length: n + 1 }, (_, i) => [t0 + i * 1000, lat0 + (i * speed) / M, -49.1, alt, speed, seg] as TrackPoint);
}

// trajeto de 1 km para o norte, começando 200 m depois da largada da corrida
const line: LatLon[] = [
  [-15.3 + 200 / M, -49.1],
  [-15.3 + 1200 / M, -49.1],
];
assert.ok(Math.abs(lineLength(line) - 1000) < 2);

// corrida de 2 km a 4:00/km passa pelo trajeto inteiro → vale, ~240 s
const r = north(2000, 1000 / 240);
const ok = matchSegment(r, line, 'run');
assert.ok(ok.valid, JSON.stringify(ok));
if (ok.valid) assert.ok(Math.abs(ok.time - 240) <= 3, `tempo ${ok.time}`);

// corrida paralela 100 m ao lado → não vale (fora da linha)
const off = r.map((p) => [p[0], p[1], p[2] + 100 / (M * Math.cos((15.3 * Math.PI) / 180)), p[3], p[4], p[5]] as TrackPoint);
const bad = matchSegment(off, line, 'run');
assert.equal(bad.valid, false);

// mesma corrida a 60 km/h (carro) → não vale
const car = north(2000, 16.7);
const carRes = matchSegment(car, line, 'run');
assert.equal(carRes.valid, false);
if (!carRes.valid) assert.match(carRes.reason, /velocidade/);
assert.ok(maxSustainedSpeed(car) > 16);

// para antes da chegada → não vale
const short = north(900, 4);
assert.equal(matchSegment(short, line, 'run').valid, false);

// zona de privacidade: raio de 300 m na largada some com o começo
const zone = { lat: -15.3, lon: -49.1, radius: 300 };
const segs = privateRoute(r, zone);
assert.equal(segs.length, 1);
const firstVisible = segs[0][0];
assert.ok((firstVisible[0] - -15.3) * M >= 295, `primeiro ponto visível ${((firstVisible[0] + 15.3) * M).toFixed(0)} m`);
// corte das pontas sem zona
const trimmed = privateRoute(r, null, 200);
assert.ok((trimmed[0][0][0] + 15.3) * M >= 195);
assert.ok((trimmed[0][trimmed[0].length - 1][0] + 15.3) * M <= 1805);

// Caçada 100 m: 100 m a 6 m/s em trecho plano ≈ 16,7 s
const sprint = [...north(300, 3), ...north(200, 6, -15.3 + 300 / M, 1_700_000_000_000 + 101_000)];
const s100 = sprint100(sprint, 'run');
assert.ok(s100 != null && Math.abs(s100 - 16.7) < 0.6, `caçada ${s100}`);
// subida forte (altitude variando) → não conta
const hill = north(300, 6).map((p, i) => [p[0], p[1], p[2], 650 + i * 0.5, p[4], p[5]] as TrackPoint);
assert.equal(sprint100(hill, 'run'), null);
// pedal não conta
assert.equal(sprint100(sprint, 'ride'), null);

// X1: melhor 1 km numa corrida de 2 km a 5:00/km
assert.equal(bestTimeFor(north(2000, 1000 / 300), 'run', 1000), 300);
assert.equal(bestTimeFor(north(500, 3), 'run', 1000), null);

console.log('social: todos os testes passaram ✅');

// trajeto da nuvem: aceita lista simples, ignora pontos inválidos e nunca devolve formato que derrube o mapa
import { cleanRoute } from '../src/lib/social-route';
assert.deepEqual(cleanRoute([[-15.3, -49.1], [-15.31, -49.11]]), [[[-15.3, -49.1], [-15.31, -49.11]]]);
assert.deepEqual(cleanRoute([[[-15.3, -49.1], [null, 2], [-15.31, -49.11]]]), [[[-15.3, -49.1], [-15.31, -49.11]]]);
assert.equal(cleanRoute([1, 2, 3]), null);
assert.equal(cleanRoute(null), null);
assert.equal(cleanRoute('x'), null);
console.log('rota limpa ok ✅');

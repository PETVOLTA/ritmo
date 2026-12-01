// Testes da parte de cálculo (rodar com: npx tsx tests/geo.test.ts)
import assert from 'node:assert/strict';

import { bestEfforts, cumulative, elevationGain, fmtDuration, fmtPace, haversine, movingTime, previewCoords, splits } from '../src/lib/geo';
import type { TrackPoint } from '../src/lib/types';

// 1 grau de latitude ≈ 111,2 km
const d1 = haversine(0, 0, 1, 0);
assert.ok(Math.abs(d1 - 111195) < 50, `haversine ${d1}`);

/** Corrida sintética para o norte a velocidade constante (m/s), 1 ponto por segundo. */
function run(meters: number, speed: number, startSeg = 0, t0 = 1_700_000_000_000): TrackPoint[] {
  const pts: TrackPoint[] = [];
  const mPerDeg = 111195;
  const n = Math.round(meters / speed);
  for (let i = 0; i <= n; i++) {
    pts.push([t0 + i * 1000, -15.3 + (i * speed) / mPerDeg, -49.1, 650 + Math.sin(i / 50) * 5, speed, startSeg]);
  }
  return pts;
}

// 5 km a 5:00/km (3,333 m/s)
const p = run(5000, 1000 / 300);
const c = cumulative(p, 'run');
const total = c.dist[c.dist.length - 1];
assert.ok(Math.abs(total - 5000) < 5, `dist ${total}`);
assert.ok(Math.abs(c.time[c.time.length - 1] - 1500) < 2);

const sp = splits(p, 'run');
assert.equal(sp.length, 5, `splits ${sp.length}`);
for (const s of sp) assert.ok(Math.abs(s.time - 300) < 2, `split ${s.time}`);

const be = bestEfforts(p, 'run');
const k5 = be.find((e) => e.label === '5 km');
const k1 = be.find((e) => e.label === '1 km');
assert.ok(k5 && Math.abs(k5.time - 1500) < 3, `5k ${k5?.time}`);
assert.ok(k1 && Math.abs(k1.time - 300) < 2, `1k ${k1?.time}`);
assert.ok(!be.find((e) => e.label === '10 km'));

// Melhor 1 km no meio de uma corrida com ritmos diferentes: 2 km lentos + 1 km rápido + 1 km lento
const t0 = 1_700_000_000_000;
const slow1 = run(2000, 1000 / 360, 0, t0);
const lastA = slow1[slow1.length - 1];
const fast = run(1000, 1000 / 240, 0, lastA[0] + 1000).map((x) => [x[0], x[1] + (lastA[1] - -15.3), x[2], x[3], x[4], 0] as TrackPoint);
const lastB = fast[fast.length - 1];
const slow2 = run(1000, 1000 / 360, 0, lastB[0] + 1000).map((x) => [x[0], x[1] + (lastB[1] - -15.3), x[2], x[3], x[4], 0] as TrackPoint);
const mixed = [...slow1, ...fast, ...slow2];
const mixedK1 = bestEfforts(mixed, 'run').find((e) => e.label === '1 km')!;
assert.ok(Math.abs(mixedK1.time - 240) < 5, `melhor 1k ${mixedK1.time}`);

// Pausa: segmentos diferentes não somam distância nem tempo entre eles
const segA = run(1000, 3, 0, t0);
const lastSegA = segA[segA.length - 1];
const segB = run(1000, 3, 1, lastSegA[0] + 600_000).map((x) => [x[0], x[1] + 0.05, x[2], x[3], x[4], 1] as TrackPoint);
const paused = cumulative([...segA, ...segB], 'run');
assert.ok(Math.abs(paused.dist[paused.dist.length - 1] - 2000) < 5, `pausa dist ${paused.dist[paused.dist.length - 1]}`);
assert.ok(Math.abs(paused.time[paused.time.length - 1] - 666) < 3, `pausa tempo ${paused.time[paused.time.length - 1]}`);

// Salto de GPS (teleporte) é ignorado
const jump = run(500, 3);
jump[100] = [jump[100][0], jump[100][1] + 0.01, jump[100][2], null, null, 0];
const cj = cumulative(jump, 'run');
assert.ok(cj.dist[cj.dist.length - 1] < 520, `salto ${cj.dist[cj.dist.length - 1]}`);

// Parado não conta como tempo em movimento
const stop: TrackPoint[] = Array.from({ length: 120 }, (_, i) => [t0 + i * 1000, -15.3, -49.1, 650, 0, 0]);
assert.equal(movingTime(stop, 'run'), 0);
assert.ok(Math.abs(movingTime(p, 'run') - 1500) < 2);

// Elevação: ruído pequeno não soma; subida real soma
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const noisy = p.map((x) => [x[0], x[1], x[2], 650 + rnd() * 2, x[4], 0] as TrackPoint);
assert.ok(elevationGain(noisy) < 8, `ruído ${elevationGain(noisy)}`);
const climb = run(1000, 3).map((x, i) => [x[0], x[1], x[2], 600 + i * 0.3, x[4], 0] as TrackPoint);
const g = elevationGain(climb);
assert.ok(Math.abs(g - 100) < 6, `subida ${g}`);

// Miniatura limitada
assert.ok(previewCoords(p, 300).length <= 300);

// Formatação
assert.equal(fmtPace(300), '5:00');
assert.equal(fmtPace(null), '--:--');
assert.equal(fmtDuration(3725), '1:02:05');
assert.equal(fmtDuration(65), '1:05');

console.log('✅ todos os testes de cálculo passaram');

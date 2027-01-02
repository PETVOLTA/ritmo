// Testes da parte de cálculo (rodar com: npx tsx tests/geo.test.ts)
import assert from 'node:assert/strict';

import { bestEfforts, cumulative, elevationGain, fmtDuration, fmtPace, haversine, movingTime, previewCoords, splits, tempoSemGps } from '../src/lib/geo';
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

// ---------- novos cálculos ----------
import { gapPace, gradeSeries, paceZoneTimes, predictRaces, riegel, runCost, thresholdPace } from '../src/lib/geo';
assert.ok(Math.abs(runCost(0) - 3.6) < 1e-9);
assert.ok(runCost(0.1) > runCost(0) && runCost(-0.05) < runCost(0));
// plano: GAP ≈ pace real
const flat = run(3000, 1000 / 300).map((x) => [x[0], x[1], x[2], 650, x[4], 0] as TrackPoint);
const gFlat = gapPace(flat, 'run')!;
assert.ok(Math.abs(gFlat - 300) < 3, `gap plano ${gFlat}`);
// subida de 5%: GAP mais rápido que o pace real
const up = run(2000, 1000 / 360).map((x, i) => [x[0], x[1], x[2], 600 + i * (1000 / 360) * 0.05, x[4], 0] as TrackPoint);
const gUp = gapPace(up, 'run')!;
assert.ok(gUp < 340 && gUp > 230, `gap subida ${gUp}`);
const bins = gradeSeries(up, 'run');
assert.ok(bins.length >= 18 && Math.abs(bins[5].grade - 5) < 1.2, `inclinação ${bins[5]?.grade}`);
// limiar a partir de 5 km em 25:00 → um pouco mais lento que 5:00/km
const th = thresholdPace([{ meters: 5000, time: 1500 }])!;
assert.ok(th > 300 && th < 330, `limiar ${th}`);
// 5 km em 22:25 com 1 km, 1 milha e 3 km falsos (GPS): o limiar continua o dos 5 km, perto de 4:43
const reais = [{ meters: 1609, time: 413 }, { meters: 5000, time: 1345 }];
const falsos = [{ meters: 1000, time: 158 }, { meters: 3000, time: 507 }];
const certo = thresholdPace(reais)!;
assert.ok(certo > 278 && certo < 288, `limiar 5 km ${certo}`);
assert.equal(thresholdPace([...falsos, ...reais]), certo);
assert.ok(thresholdPace([falsos[0], reais[0]])! > 270); // só curtos: vale o mais longo
assert.equal(thresholdPace([{ meters: 400, time: 60 }]), null);
// 10 km melhor que os 5 km: usa os 10 km
assert.ok(thresholdPace([{ meters: 5000, time: 1700 }, { meters: 10000, time: 3000 }])! < 306);
// previsão não cai na conversa do GPS ruim
const dia = (l: { meters: number; time: number }[]) => l.map((e) => ({ ...e, ts: Date.now() - 86400000 }));
assert.deepEqual(predictRaces(dia([...falsos, ...reais])).map((x) => Math.round(x.time)), predictRaces(dia(reais)).map((x) => Math.round(x.time)));
// ritmo constante com GPS tremendo: quase tudo na zona certa
let semente = 7;
const acaso = () => ((semente = (semente * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
const tremido = run(5000, 1000 / 270).map((x) => [x[0], x[1] + acaso() * 0.000005, x[2] + acaso() * 0.000005, 650, x[4], 0] as TrackPoint);
const zt = paceZoneTimes(tremido, 'run', 270);
assert.ok(zt[3] > 0.85 * zt.reduce((m, x) => m + x, 0), `zonas com tremor ${zt.map(Math.round)}`);
const zones = paceZoneTimes(flat, 'run', th);
assert.ok(zones[3] + zones[4] > 800, `zonas ${zones}`);
// Riegel 5k 25:00 → 10k ≈ 52:07
assert.ok(Math.abs(riegel(1500, 5000, 10000) - 3127) < 5);
const pr = predictRaces([{ meters: 5000, time: 1500, ts: Date.now() - 86400000 }]);
assert.equal(pr.length, 4);
assert.ok(Math.abs(pr[0].time - 1500) < 1 && pr[3].time > 12000, `previsão ${pr.map((p) => p.time)}`);
console.log('✅ novos cálculos (inclinação, GAP, zonas, previsão) ok');

// ---------- recorte de trecho (compartilhar sem aquecimento/desaquecimento) e 3 km ----------
import { sliceTrack, trackTotals } from '../src/lib/geo';
const long = run(6000, 1000 / 300);
const mid = sliceTrack(long, 'run', 1000, 5000);
const mt = trackTotals(mid, 'run');
assert.ok(Math.abs(mt.distance - 4000) < 30, `trecho ${mt.distance}`);
assert.ok(Math.abs(mt.time - 1200) < 15, `tempo trecho ${mt.time}`);
assert.ok(bestEfforts(long, 'run').some((e) => e.label === '3 km' && Math.abs(e.time - 900) < 5), '3 km');
console.log('✅ recorte de trecho e 3 km ok');

// GPS parou no meio: 3,94 km em 15 min não pode virar 1:40 (142 km/h)
{
  const t0 = 1_700_000_000_000;
  const buraco: TrackPoint[] = [
    [t0, -15.3, -49.1, null, 4, 0],
    [t0 + 5_000, -15.30018, -49.1, null, 4, 0],
    [t0 + 905_000, -15.3354, -49.1, null, 4, 0],
    [t0 + 910_000, -15.33558, -49.1, null, 4, 0],
  ];
  const d = cumulative(buraco, 'ride').dist[3];
  const mt = movingTime(buraco, 'ride');
  assert.ok(Math.abs(mt - 910) < 1);
  assert.ok((d / mt) * 3.6 < 17);
  assert.equal(tempoSemGps(buraco), 900);
  // parado no café no meio do buraco: o tempo não infla além do ritmo mínimo
  const lento: TrackPoint[] = [[t0, -15.3, -49.1, null, 1, 0], [t0 + 3_600_000, -15.309, -49.1, null, 1, 0]];
  assert.ok(movingTime(lento, 'run') < 1200);
}

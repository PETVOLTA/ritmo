// Testes do HYROX (rodar com: npx tsx tests/hyrox.test.ts)
import assert from 'node:assert/strict';

import type { Lap } from '../src/lib/guided';
import { hyroxCalories, hyroxSplit, hyroxWorkout } from '../src/lib/hyrox';
import { flatten, stepSpeech, totals } from '../src/lib/workout-plan';

// prova completa: 8 corridas + 8 estações, alternadas
const w = hyroxWorkout('open-m', 'completo');
const f = flatten(w);
assert.equal(f.length, 16);
assert.equal(f[0].label, 'Corrida 1');
assert.equal(f[0].dist, 1000);
assert.equal(f[1].label, 'SkiErg');
assert.equal(f[1].kind, 'station');
assert.equal(f[1].dist, null);
assert.equal(f[15].label, 'Wall Balls');
assert.equal(f[15].amount, '100 reps · 6 kg');
assert.equal(f[3].amount, '50 m · 152 kg');
assert.equal(Math.round(totals(w).meters), 8000);
assert.ok(stepSpeech(f[15]).startsWith('Wall Balls. 100 reps , 6 kg.'));

// feminino / pro / meio / só estações
assert.equal(flatten(hyroxWorkout('open-f', 'completo'))[15].amount, '100 reps · 4 kg');
assert.equal(flatten(hyroxWorkout('pro-m', 'completo'))[3].amount, '50 m · 202 kg');
const meio = flatten(hyroxWorkout('open-m', 'meio'));
assert.equal(meio[0].dist, 500);
assert.equal(meio[1].amount, '500 m');
const st = flatten(hyroxWorkout('open-m', 'estacoes'));
assert.equal(st.length, 8);
assert.ok(st.every((s) => s.kind === 'station'));

// calorias: 1 km de corrida (80 kg) ≈ 83 kcal; 5 min de SkiErg (MET 9) = 9 × 80 × 5/60 = 60 kcal
const laps: Lap[] = [
  { kind: 'run', label: 'Corrida 1', target: null, startDist: 0, endDist: 1000, time: 300 },
  { kind: 'station', label: 'SkiErg', target: null, startDist: 1000, endDist: 1010, time: 300, st: 'ski' },
];
const k = hyroxCalories(laps, 80);
assert.ok(Math.abs(k.corrida - 82.88) < 0.1, `corrida ${k.corrida}`);
assert.ok(Math.abs(k.estacoes - 60) < 0.01, `estações ${k.estacoes}`);
assert.ok(Math.abs(k.total - 142.88) < 0.1);
assert.deepEqual(hyroxSplit(laps), { run: 300, stations: 300, total: 600 });

console.log('hyrox ok');

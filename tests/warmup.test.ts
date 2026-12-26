import assert from 'node:assert/strict';

import { comAquecimento, etapasAquecimento, livreComAquecimento, metrosAquecimento, minutosAquecimento, origemDoRitmo, paceDoTrecho, paceSemAquecimento, semAquecimento, temAquecimento } from '../src/lib/warmup';
import { thresholdPace } from '../src/lib/geo';
import { exampleWorkout, flatten, stepSpeech } from '../src/lib/workout-plan';

// distâncias fecham
assert.equal(metrosAquecimento(etapasAquecimento('500', 300)), 500);
assert.equal(metrosAquecimento(etapasAquecimento('1k', 300)), 1000);
assert.equal(metrosAquecimento(etapasAquecimento('2k', 300)), 2000);

// 5 km em 23:43 → limiar 5:00 → 7:00 / 6:00 / 5:15
const best = [{ label: '5 km', meters: 5000, time: 1423 }];
const lim = thresholdPace(best)!;
assert.ok(Math.abs(lim - 300) < 1.5);
assert.deepEqual(etapasAquecimento('1k', lim).map((s) => s.pace), [420, 360, 315]);
assert.equal(minutosAquecimento(etapasAquecimento('1k', lim)), 6);
assert.equal(origemDoRitmo(best)?.label, '5 km');
assert.equal(origemDoRitmo([{ label: '400 m', meters: 400, time: 60 }]), null);

// sem histórico ou ritmo impossível: sem pace
assert.equal(paceDoTrecho('leve', null), null);
assert.equal(paceDoTrecho('leve', 90), null);
assert.ok(etapasAquecimento('2k', null).every((s) => s.pace === null && s.kind === 'warmup'));

// a fala não diz "ritmo livre" no aquecimento
const f = flatten(livreComAquecimento(etapasAquecimento('1k', null)));
assert.equal(stepSpeech(f[0]), 'Aquecimento leve. 400 metros.');

// troca o aquecimento do treino pronto sem mexer nos tiros
const w = exampleWorkout();
assert.ok(temAquecimento(w));
const n = comAquecimento(w, etapasAquecimento('1k', lim));
assert.equal(flatten(n).filter((s) => s.kind === 'warmup').length, 3);
assert.equal(flatten(n).filter((s) => s.kind === 'work').length, 7);
assert.equal(temAquecimento(semAquecimento(n)), false);
assert.equal(livreComAquecimento(etapasAquecimento('500', lim)).livreDepois, true);
const L = (kind: string, a: number, b: number, time: number) => ({ kind, startDist: a, endDist: b, time });
assert.equal(paceSemAquecimento({ laps: [L('warmup', 0, 1000, 370), L('run', 1000, 6000, 1500)] }), 300);
assert.equal(paceSemAquecimento({ laps: [L('run', 0, 5000, 1500)] }), null);
assert.equal(paceSemAquecimento(null), null);
console.log('warmup ok');

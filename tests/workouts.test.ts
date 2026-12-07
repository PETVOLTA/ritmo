// Testes dos treinos guiados (rodar com: npx tsx tests/workouts.test.ts)
import assert from 'node:assert/strict';

import { exampleWorkout, flatten, parsePace, paceText, stepSpeech, totals } from '../src/lib/workout-plan';

const w = exampleWorkout();
const f = flatten(w);
// aquecimento + 7 tiros + 6 descansos (sem descanso depois do último) + desaquecimento
assert.equal(f.length, 1 + 7 + 6 + 1);
assert.equal(f[1].label, 'Tiro 1 de 7');
assert.equal(f[2].label, 'Descanso 1 de 7');
assert.equal(f[13].label, 'Tiro 7 de 7');
assert.equal(f[14].kind, 'cooldown');
const t = totals(w);
assert.equal(Math.round(t.meters), 2000 + 7 * 400 + 6 * 1000 + 1000);
// tempo: 2 km a 6:00 + 7×(0,4×230) + 6×420 + 1 km a 6:00
assert.equal(Math.round(t.seconds), 720 + Math.round(7 * 0.4 * 230) + 6 * 420 + 360);

assert.equal(parsePace('3:50'), 230);
assert.equal(parsePace('350'), 230);
assert.equal(parsePace('7.00'), 420);
assert.equal(parsePace('3:75'), null);
assert.equal(parsePace('abc'), null);
assert.equal(paceText(230), '3:50');
assert.equal(stepSpeech(f[1]), 'Tiro 1 de 7. 400 metros, a 3 e 50 por quilômetro.');
assert.equal(stepSpeech(f[2]), 'Descanso 1 de 7. 1 quilômetro, a 7 minutos por quilômetro.');

// com "sem descanso no último" desligado, entra o 7º descanso
const w2 = { ...w, blocks: w.blocks.map((b) => (b.type === 'repeat' ? { ...b, skipLastRest: false } : b)) };
assert.equal(flatten(w2).length, 16);
console.log('workouts ok');

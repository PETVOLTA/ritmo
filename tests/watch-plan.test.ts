// Testes dos treinos montados que vão e voltam do Apple Watch (rodar com: npx tsx tests/watch-plan.test.ts)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

import { encodePlans, planFromWatch, planKey } from '../src/lib/watch-plan';
import { exampleWorkout, type Workout } from '../src/lib/workout-plan';

const st = (kind: 'warmup' | 'work' | 'rest', p: object) => ({ id: kind, kind, dist: null, dur: null, pace: null, ...p });
const curto: Workout = {
  id: 'teste', name: 'Teste curto', tolerance: 5, createdAt: 0,
  blocks: [
    { id: 'a', type: 'step', step: st('warmup', { dur: 60 }) },
    { id: 'b', type: 'repeat', times: 2, skipLastRest: true, steps: [st('work', { dist: 150, pace: 330 }), st('rest', { dur: 45 })] },
  ],
};
const pacote = encodePlans([curto]);
// o exemplo do simulador é exatamente o que o iPhone manda
const url = new URL('../ios-watch/PontePlanos.swift', import.meta.url);
let swift = readFileSync(url, 'utf8');
if (swift.includes('@@EXEMPLO@@')) writeFileSync(url, (swift = swift.replace('@@EXEMPLO@@', pacote)));
assert.equal(swift.match(/exemplo = #"(.*)"#/)![1], pacote);
assert.deepEqual(JSON.parse(pacote).w[0].s[1], ['work', 'Tiro 1 de 2', 150, null, 330, null, null]);

const w = exampleWorkout();
assert.equal(planKey(w), planKey({ ...w, createdAt: 1 }));
assert.notEqual(planKey(w), planKey({ ...w, name: 'outro' }));
assert.equal(encodePlans([{ ...w, blocks: [] }]), '{"v":1,"w":[]}');

const volta = (o: object = {}) => JSON.stringify({ v: 1, k: planKey(curto), n: 'Teste curto', l: [['warmup', 'Aquecimento', null, 20, 61, null], ['work', 'Tiro 1 de 2', 330, 19.5, 60, null], ['station', 'SkiErg', null, 200, 0, 'ski']], ...o });
const r = planFromWatch(volta(), (k) => (k === planKey(curto) ? curto : null))!;
assert.equal(r.blocks, curto.blocks);
assert.equal(r.distance, 121);
assert.deepEqual(r.laps[1], { kind: 'work', label: 'Tiro 1 de 2', target: 330, startDist: 61, endDist: 121, time: 19.5 });
assert.equal(r.laps[2].st, 'ski');
const semOriginal = planFromWatch(volta({ k: 'sumiu' }), () => null)!;
assert.equal(semOriginal.blocks.length, 3);
for (const bad of [undefined, 'x', volta({ v: 2 }), volta({ l: [] }), volta({ l: [['voar', 'x', null, 1, 1, null]] }), volta({ l: [['work', 'x', null, -1, 1, null]] })]) assert.equal(planFromWatch(bad, () => null), null);
console.log('watch-plan: ok');

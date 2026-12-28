// Resultado da página do Amazfit → treino guiado (rodar com: npx tsx tests/amazfit.test.ts)
import assert from 'node:assert/strict';

import { lerResultado, marcaResultado, type ResultadoAmazfit } from '../src/lib/amazfit-resultado';
import { hyroxWorkout } from '../src/lib/hyrox';
import { planKey } from '../src/lib/watch-plan';

const base = { inicio: 1000, fim: 9000, feito: true };
const casa: ResultadoAmazfit = { ...base, r: { v: 1, d: 'open-m', f: 'completo', l: [['run', 300, 1000], ['ski', 260, 0]] } as ResultadoAmazfit['r'] };
const h = lerResultado(casa, () => null)!;
assert.equal(h.laps.length, 2);
assert.equal(h.laps[1].st, 'ski');
assert.equal(h.distance, 1000);

// HYROX montado pelo atleta: corrida de 600 m e só duas estações
const meu = hyroxWorkout('open-m', 'completo');
meu.name = 'Meu HYROX';
const montado: ResultadoAmazfit = { ...base, r: { v: 1, k: planKey(meu), n: 'Meu HYROX', l: [['run', 'Corrida 1', null, 180, 600, null], ['station', 'SkiErg', null, 240, 0, 'ski']] } as ResultadoAmazfit['r'] };
const m = lerResultado(montado, (k) => (k === planKey(meu) ? meu : null))!;
assert.equal(m.name, 'Meu HYROX');
assert.equal(m.blocks, meu.blocks);
assert.equal(m.laps[0].endDist, 600);
assert.equal(marcaResultado('123', montado), '123:2');
for (const ruim of [null, undefined, {}, { ...base, r: null }, { ...montado, fim: 0 }]) assert.equal(lerResultado(ruim as ResultadoAmazfit, () => null), null);
console.log('amazfit: ok');

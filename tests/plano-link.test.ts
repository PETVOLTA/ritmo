import assert from 'node:assert/strict';
import { modeloABC } from '../src/lib/academia-plan';
import { novoMov, novoWod, textoMov } from '../src/lib/cross-plan';
import { acharCodigo, lerPlano, mensagem, planoAcademia, planoCorrida, planoCross } from '../src/lib/plano-link';
import { hyroxWorkout } from '../src/lib/hyrox';
import { exampleWorkout, flatten } from '../src/lib/workout-plan';

const abc = modeloABC();
const p = planoAcademia(' Hipertrofia ', 'Paulo', [{ dia: 1, ficha: abc[0] }, { dia: 3, ficha: abc[1] }, { dia: null, ficha: abc[2] }]);
const r = lerPlano(JSON.parse(JSON.stringify(p)))!;
assert.equal(r.nome, 'Hipertrofia');
assert.deepEqual(r.fichas.map((f) => [f.dia, f.ficha.items.length]), [[1, 6], [3, 6], [null, 6]]);
assert.notEqual(r.fichas[0].ficha.id, abc[0].id);
const sem = (i: { id: string }) => ({ ...i, id: '' });
assert.deepEqual(r.fichas[0].ficha.items.map(sem), abc[0].items.map(sem));

const w = exampleWorkout();
const c = lerPlano(JSON.parse(JSON.stringify(planoCorrida(w, 'Ana'))))!;
assert.deepEqual(flatten(c.corrida!).map(sem), flatten(w).map(sem));
const hx = hyroxWorkout('open-m', 'completo');
assert.deepEqual(flatten(lerPlano(JSON.parse(JSON.stringify(planoCorrida(hx, ''))))!.corrida!).map(sem), flatten(hx).map(sem));

// lixo e maldade de fora não entram
for (const x of [null, 1, 'a', [], {}, { v: 2 }, { v: 1, tipo: 'academia', fichas: 'x' }, { v: 1, tipo: 'academia', fichas: [{ ficha: { items: [] } }] }, { v: 1, tipo: 'corrida', corrida: { blocks: [{ type: 'step', step: { kind: 'x' } }] } }, { v: 1, tipo: 'corrida', corrida: { blocks: [{ type: 'step', step: { kind: 'run' } }] } }]) assert.equal(lerPlano(x), null, JSON.stringify(x));
const mau = lerPlano({ v: 1, tipo: 'academia', nome: 'x'.repeat(999), de: 5, fichas: [{ dia: 9, ficha: { name: 'A\n\u0000B', items: [{ name: 'Supino reto', sets: 1e9, reps: {}, kg: -4, rest: NaN }, { name: '' }, 7] } }, { dia: 2, ficha: { items: [{ name: 'Y' }] } }, { dia: 2, ficha: { items: [{ name: 'Z' }] } }] })!;
assert.equal(mau.nome.length, 60);
assert.equal(mau.de, '');
assert.deepEqual(mau.fichas.map((f) => f.dia), [null, 2, null]);
assert.deepEqual({ ...mau.fichas[0].ficha.items[0], id: '' }, { id: '', name: 'Supino reto', group: 'Peito', sets: 3, reps: '10', kg: null, rest: 60 });
assert.equal(mau.fichas[0].ficha.items.length, 1);

assert.equal(acharCodigo(mensagem(r, 'AB12CD34EF')), 'AB12CD34EF');
assert.equal(acharCodigo('flowritmo://importar?c=ab12cd34ef'), 'AB12CD34EF');
assert.equal(acharCodigo(' ab12c-d34ef '), 'AB12CD34EF');
for (const x of ['', 'oi', 'AB12CD34E', 'https://x.com/t/ZZZZZZZZZZ']) assert.equal(acharCodigo(x), null);
{
  const wod = { ...novoWod('amrap'), nome: 'WOD de segunda', movs: [novoMov('Thruster', '10', '43 kg')] };
  const p = lerPlano(JSON.parse(JSON.stringify(planoCross(wod, 'Paulo'))))!;
  assert.deepEqual([p.tipo, p.nome, p.de, p.wod!.minutos, textoMov(p.wod!.movs[0])], ['cross', 'WOD de segunda', 'Paulo', 12, '10 Thruster (43 kg)']);
  assert.notEqual(p.wod!.id, wod.id);
  assert.match(mensagem(p, 'ABCDEF0123'), /Seu WOD no FLOWRITMO/);
  assert.equal(lerPlano({ v: 1, tipo: 'cross', wod: {} }), null);
}
console.log('plano por link ok');

// Testes da Academia (rodar com: npx tsx tests/academia.test.ts)
import assert from 'node:assert/strict';

import {
  buscarExercicios,
  caloriasAcademia,
  focoDaFicha,
  iniciarSessao,
  modeloABC,
  novaFicha,
  proximaFicha,
  recordes,
  registroDaSessao,
  resumoTexto,
  seriesFeitas,
  ultimaVez,
  volume,
  type Registro,
} from '../src/lib/academia-plan';

// busca sem acento e por grupo
assert.ok(buscarExercicios('triceps', null).some((e) => e.name === 'Tríceps pulley'));
assert.ok(buscarExercicios('', 'Peito').every((e) => e.group === 'Peito'));
assert.ok(buscarExercicios('halter', 'Ombros').some((e) => e.name === 'Elevação lateral'));

// modelo ABC e rodízio
const [a, b, c] = modeloABC();
assert.equal(a.name, 'Ficha A');
assert.equal(focoDaFicha({ ...b, focus: '' }), 'costas, ombros e bíceps');
assert.equal(novaFicha([a, b]).name, 'Ficha C');
assert.equal(proximaFicha([a, b, c], [])?.id, a.id);

// sessão: traz a carga da última vez
const hist: Registro[] = [
  { activityId: 2, ts: 2000, fichaId: a.id, fichaName: 'Ficha A', items: [{ name: 'Supino reto', series: [{ reps: 10, kg: 60 }, { reps: 8, kg: 65 }] }] },
  { activityId: 1, ts: 1000, fichaId: a.id, fichaName: 'Ficha A', items: [{ name: 'Supino reto', series: [{ reps: 10, kg: 70 }] }] },
];
assert.equal(proximaFicha([a, b, c], hist)?.id, b.id);
assert.equal(ultimaVez(hist, 'supino reto')?.series[1].kg, 65);
const s = iniciarSessao(a, (n) => ultimaVez(hist, n)?.series.map((x) => ({ ...x, done: false })) ?? null, 5000);
assert.equal(s.items[0].series.length, 3);
assert.deepEqual(s.items[0].series.map((x) => x.kg), [60, 65, 65]);
assert.equal(s.items[1].series[0].kg, null);

// recordes: maior carga; 70 kg foi há mais tempo mas é o maior
const prs = recordes(hist);
assert.equal(prs[0].name, 'Supino reto');
assert.equal(prs[0].kg, 70);

// registro e resumo
s.items[0].series[0].done = true;
s.items[0].series[1].done = true;
assert.equal(seriesFeitas(s), 2);
assert.equal(volume(s), 10 * 60 + 8 * 65);
const r = registroDaSessao(s, 9, 5000);
assert.equal(r.items.length, 1);
assert.equal(resumoTexto(r), 'Supino reto: 2×10 · até 65 kg');

// calorias: MET 5 × 76 kg × 1 h
assert.equal(caloriasAcademia(3600, 76), 380);

console.log('academia ok');

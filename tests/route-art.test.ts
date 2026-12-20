// Testes do desenho do trajeto nos cards (rodar com: npx tsx tests/route-art.test.ts)
import assert from 'node:assert/strict';

import { pathD, routePoints, tiltPlane } from '../src/lib/route-art';

// quadrado de ~1 km
const sq: [number, number][] = [
  [-15.3, -49.1],
  [-15.3, -49.09],
  [-15.31, -49.09],
  [-15.31, -49.1],
  [-15.3, -49.1],
];

const flat = routePoints(sq, 300, 200, 10);
for (const [x, y] of flat) {
  assert.ok(x >= 9.9 && x <= 290.1 && y >= 9.9 && y <= 190.1, 'cabe na caixa');
}

// deitado no chão: a borda de cima (longe) fica mais estreita que a de baixo (perto)
const t = tiltPlane([
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
]);
const top = t[1][0] - t[0][0];
const bottom = t[2][0] - t[3][0];
assert.ok(top < bottom, 'perspectiva: topo menor');
assert.ok(t[3][1] - t[0][1] < 100, 'achatado na altura');

const tilted = routePoints(sq, 300, 200, 10, 58);
for (const [x, y] of tilted) assert.ok(x >= 9.9 && x <= 290.1 && y >= 9.9 && y <= 190.1, 'inclinado cabe na caixa');
assert.ok(pathD(tilted).startsWith('M'));
assert.deepEqual(routePoints([], 10, 10), []);

console.log('route-art ok');

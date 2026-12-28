// Testes da conversão de treinos do Amazfit/Zepp (rodar com: npx tsx tests/zepp.test.ts)
import assert from 'node:assert/strict';

import { convertZepp, zeppType, type ZeppPoint } from '../src/lib/zepp-convert';

assert.equal(zeppType({ tipo: 'OUTDOOR_RUN' }), 'run');
assert.equal(zeppType({ tipo: 'TRAIL_RUN' }), 'run');
assert.equal(zeppType({ tipo: 'TREADMILL' }), 'treadmill');
assert.equal(zeppType({ tipo: 'WALKING' }), 'walk');
assert.equal(zeppType({ tipo: 'OUTDOOR_CYCLING' }), 'ride');
assert.equal(zeppType({ tipo: 'HIKING' }), 'hike');
assert.equal(zeppType({ tipo: 'STRENGTH_TRAINING' }), 'gym');
assert.equal(zeppType({ tipo: 'HORSE_RIDING' }), 'workout');
assert.equal(zeppType({ esporte: 'running', subesporte: 'treadmill' }), 'treadmill');
assert.equal(zeppType({ esporte: 'training', subesporte: 'strength_training' }), 'gym');
assert.equal(zeppType({ esporte: 'training' }), 'workout');

const inicio = Date.parse('2026-12-26T09:00:00Z');
const pontos: ZeppPoint[] = Array.from({ length: 601 }, (_, i) => [i, -15.31 + i * 0.00003, -49.12, 640 + i / 100, 140 + (i % 10), 3.33, 85]);
const c = convertZepp({ inicio, decorrido: 660, movimento: 600, distancia: 2000, calorias: 150, fc_media: 144.6, fc_max: 149, subida: 6, tipo: 'OUTDOOR_RUN', pontos }, 75)!;
assert.equal(c.type, 'run');
assert.equal(c.title, 'Corrida do Amazfit');
assert.equal(c.start, inicio);
assert.equal(c.end, inicio + 660_000);
assert.equal(c.moving, 600);
assert.equal(c.distance, 2000);
assert.equal(c.track.length, 601);
assert.equal(c.track[1][0], inicio + 1000);
assert.equal(c.hr.length, 601);
assert.equal(c.avgHr, 145);
assert.ok(c.maxSpeed > 2 && c.maxSpeed < 5);
assert.ok(c.preview);

// academia: sem GPS, sem resumo de FC
const g = convertZepp({ inicio, decorrido: 1800, esporte: 'training', subesporte: 'strength_training', pontos: [[0, null, null, null, 100, null, null], [10, null, null, null, 120, null, null]] }, 75)!;
assert.equal(g.type, 'gym');
assert.equal(g.track.length, 0);
assert.equal(g.preview, null);
assert.equal(g.avgHr, 110);
assert.equal(g.maxHr, 120);
assert.equal(g.distance, 0);
assert.ok(g.calories > 0);

// dados quebrados não derrubam o app
assert.equal(convertZepp({}, 75), null);
assert.equal(convertZepp({ inicio }, 75), null);
assert.equal(convertZepp({ inicio, decorrido: 60, nome: '  Volta no lago ' }, 75)!.title, 'Volta no lago');

console.log('zepp ok');

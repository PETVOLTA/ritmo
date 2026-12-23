// Testes dos treinos vindos do app do Apple Watch (rodar com: npx tsx tests/watch-route.test.ts)
import assert from 'node:assert/strict';

import { cumulative } from '../src/lib/geo';
import type { TrackPoint } from '../src/lib/types';
import { applyPauses, isOwnWatchWorkout, parsePauses } from '../src/lib/watch-route';

assert.equal(isOwnWatchWorkout('com.flowritmo.app', {}), false); // salvo pelo iPhone: não reimporta
assert.equal(isOwnWatchWorkout('com.flowritmo.app', { FlowritmoRelogio: '1' }), true);
assert.equal(isOwnWatchWorkout('com.flowritmo.app.watchkitapp'), true);
assert.equal(isOwnWatchWorkout('com.outro.app', { FlowritmoRelogio: '1' }), false); // ninguém se passa por nós

assert.deepEqual(parsePauses(undefined), []);
assert.deepEqual(parsePauses(''), []);
assert.deepEqual(parsePauses('300-400;100-200'), [[100, 200], [300, 400]]);

// 3 m/s para o norte, pausa de 60 s a 120 s (2 pontos escaparam dentro dela)
const t0 = 1_800_000_000_000;
const pt = (s: number, m: number): TrackPoint => [t0 + s * 1000, -15.3 + m / 111_195, -49.1, 600, 3, 0];
const track: TrackPoint[] = [];
for (let s = 0; s <= 60; s++) track.push(pt(s, s * 3));
track.push(pt(80, 190), pt(100, 195));
for (let s = 120; s <= 180; s++) track.push(pt(s, 200 + (s - 120) * 3));
const out = applyPauses(track, parsePauses(`${t0 + 60_000}-${t0 + 120_000}`));
assert.equal(out.length, 122);
assert.equal(out[0][5], 0);
assert.equal(out.at(-1)![5], 1);
const c = cumulative(out, 'run');
assert.equal(Math.round(c.time.at(-1)!), 120);
assert.ok(Math.abs(c.dist.at(-1)! - 360) < 3);
assert.equal(applyPauses(track, []), track);
console.log('watch-route: ok');

// Testes da conversão de treinos da Polar (rodar com: npx tsx tests/polar.test.ts)
import assert from 'node:assert/strict';

import { convertPolar, isoDuration, polarStart, polarType } from '../src/lib/polar-convert';

assert.equal(isoDuration('PT24M20S'), 1460);
assert.equal(isoDuration('PT1H2M3.5S'), 3723.5);
assert.equal(isoDuration('PT0S'), 0);
assert.equal(polarStart('2026-12-20T06:00:00', -180), Date.parse('2026-12-20T09:00:00Z'));
assert.equal(polarType('RUNNING'), 'run');
assert.equal(polarType('OTHER', 'TREADMILL_RUNNING'), 'treadmill');
assert.equal(polarType('CYCLING'), 'ride');

const ex = {
  start_time: '2026-12-20T06:00:00',
  start_time_utc_offset: -180,
  duration: 'PT10M',
  distance: 2000,
  calories: 150,
  heart_rate: { average: 150, maximum: 170 },
  sport: 'RUNNING',
  samples: [
    { recording_rate: 5, sample_type: '0', data: '140,150,160' },
    { recording_rate: 1, sample_type: '3', data: '600,601,602' },
  ],
  route: [
    { latitude: -15.3, longitude: -49.1, time: 'PT0S' },
    { latitude: -15.301, longitude: -49.1, time: 'PT1S' },
    { latitude: -15.302, longitude: -49.1, time: 'PT2S' },
  ],
};
const c = convertPolar(ex, 75)!;
assert.equal(c.type, 'run');
assert.equal(c.start, Date.parse('2026-12-20T09:00:00Z'));
assert.equal(c.elapsed, 600);
assert.equal(c.distance, 2000);
assert.equal(c.track.length, 3);
assert.equal(c.track[1][0], c.start + 1000);
assert.equal(c.track[2][3], 602);
assert.equal(c.hr.length, 3);
assert.equal(c.hr[2][0], c.start + 10_000);
assert.equal(c.avgHr, 150);
assert.ok(c.preview);
assert.equal(convertPolar({}, 75), null);

const noRoute = convertPolar({ start_time: '2026-12-20T06:00:00', duration: 'PT30M', sport: 'STRENGTH_TRAINING' }, 75)!;
assert.equal(noRoute.type, 'gym');
assert.equal(noRoute.track.length, 0);
assert.equal(noRoute.preview, null);

console.log('polar ok');

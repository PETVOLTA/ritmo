// Testes da conversão dos treinos da Garmin (rodar com: npx tsx tests/garmin.test.ts)
import assert from 'node:assert/strict';

import { convertGarmin, garminType } from '../src/lib/garmin-convert';

assert.equal(garminType('RUNNING'), 'run');
assert.equal(garminType('TRAIL_RUNNING'), 'run');
assert.equal(garminType('TREADMILL_RUNNING'), 'treadmill');
assert.equal(garminType('CYCLING'), 'ride');
assert.equal(garminType('ROAD_BIKING'), 'ride');
assert.equal(garminType('WALKING'), 'walk');
assert.equal(garminType('HIKING'), 'hike');
assert.equal(garminType('STRENGTH_TRAINING'), 'gym');
assert.equal(garminType('YOGA'), 'workout');

// formato do push "activityDetails": summary + samples
const t0 = 1_766_000_000;
const samples = Array.from({ length: 61 }, (_, i) => ({
  startTimeInSeconds: t0 + i * 10,
  latitudeInDegree: -15.3 + (i * 30) / 111195,
  longitudeInDegree: -49.1,
  elevationInMeters: 650,
  heartRate: 140 + (i % 10),
  speedMetersPerSecond: 3,
}));
const c = convertGarmin(
  {
    summaryId: 'abc',
    summary: { activityType: 'RUNNING', startTimeInSeconds: t0, durationInSeconds: 600, distanceInMeters: 1800, activeKilocalories: 140, averageHeartRateInBeatsPerMinute: 144.4, maxHeartRateInBeatsPerMinute: 149 },
    samples,
  },
  80,
)!;
assert.equal(c.type, 'run');
assert.equal(c.title, 'Corrida do Garmin');
assert.equal(c.start, t0 * 1000);
assert.equal(c.end, (t0 + 600) * 1000);
assert.equal(c.distance, 1800);
assert.equal(c.calories, 140);
assert.equal(c.avgHr, 144);
assert.equal(c.track.length, 61);
assert.equal(c.track[0][0], t0 * 1000);
assert.equal(c.hr.length, 61);
assert.ok(c.preview);

// resumo sem detalhes: sem mapa, calorias estimadas quando a Garmin não manda
const r = convertGarmin({ activityType: 'STRENGTH_TRAINING', activityName: 'Treino A', startTimeInSeconds: t0, durationInSeconds: 3600 }, 80)!;
assert.equal(r.type, 'gym');
assert.equal(r.title, 'Treino A (Garmin)');
assert.equal(r.track.length, 0);
assert.equal(r.calories, 400); // MET 5 × 80 kg × 1 h
assert.equal(convertGarmin({}, 80), null);

console.log('garmin ok');

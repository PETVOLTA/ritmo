// Testes da leitura de GPX (rodar com: npx tsx tests/gpx.test.ts). Para conferir um arquivo real: GPX=/caminho npx tsx tests/gpx.test.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { bestEfforts, fmtDuration, splits } from '../src/lib/geo';
import { parseGpx, sameWorkout } from '../src/lib/gpx';

const T0 = Date.parse('2026-12-22T00:00:00Z');
const at = (s: number) => new Date(T0 + s * 1000).toISOString();
const pt = (i: number, s: number, extra = '<ele>0.0</ele>') => `<trkpt lat="${-15.3 + i * 0.00005}" lon="-49.1">${extra}<time>${at(s)}</time></trkpt>`;
const gpx = (body: string, ext = '') => `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="HayLou Fun"><trk><name>x</name>${ext}<trkseg>${body}</trkseg></trk></gpx>`;

// ~5,56 m a cada 2 s, com uma parada de 100 s no meio (formato do Haylou: altitude 0, sem FC)
let body = '';
for (let i = 0; i < 200; i++) body += pt(i, i * 2 + (i >= 100 ? 100 : 0));
const g = parseGpx(gpx(body, '<extensions><totalTime>600</totalTime><totalDistance>1150</totalDistance></extensions>'), 75);
assert.equal(g.type, 'run');
assert.equal(g.creator, 'Haylou Fun');
assert.equal(g.start, T0);
assert.equal(g.elapsed, 498);
assert.ok(Math.abs(g.moving - 396) <= 2, 'desconta a parada');
assert.equal(g.distance, 1150, 'usa a distância do relógio');
assert.equal(g.track.at(-1)![5], 1, 'parada vira segmento novo');
assert.ok(g.track.every((p) => p[3] === null), 'altitude zerada = sem altitude');
assert.equal(g.elev, 0);

// distância informada absurda é ignorada
assert.ok(parseGpx(gpx(body, '<totalDistance>99999</totalDistance>'), 75).distance < 1200);

// atributos invertidos, FC da Garmin, modalidade no arquivo, altitude real
let b2 = '';
for (let i = 0; i < 60; i++)
  b2 += `<trkpt lon='-49.1' lat='${-15.3 + i * 0.00005}'><ele>${600 + i}</ele><time>${at(i * 2)}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>150</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`;
const h = parseGpx(gpx(b2, '<type>cycling</type>'), 75);
assert.equal(h.type, 'ride');
assert.equal(h.hr.length, 60);
assert.equal(h.track[0][3], 600);
assert.ok(h.elev > 20);

// arquivos que não servem
assert.throws(() => parseGpx('oi', 75), /válido/);
assert.throws(() => parseGpx(gpx(''), 75), /trajeto/);
assert.throws(() => parseGpx(gpx('<trkpt lat="1" lon="1"/><trkpt lat="1.1" lon="1"/>'), 75), /horários/);

// mesmo treino x treino diferente
assert.ok(sameWorkout({ start_ts: g.start - 60_000, end_ts: g.end + 200_000, type: 'run' }, g));
assert.ok(!sameWorkout({ start_ts: g.end - 30_000, end_ts: g.end + 3_600_000, type: 'run' }, g));
assert.ok(!sameWorkout({ start_ts: g.start, end_ts: g.end, type: 'gym' }, g));

if (process.env.GPX) {
  const r = parseGpx(readFileSync(process.env.GPX, 'utf8'), 75);
  console.log(r.creator, r.type, Math.round(r.distance), 'mov', fmtDuration(r.moving), 'total', fmtDuration(r.elapsed), 'kcal', r.calories, 'segs', r.track.at(-1)![5] + 1, 'pts', r.track.length);
  console.log(splits(r.track, r.type).map((s) => `${Math.round(s.distance)}m ${fmtDuration(s.time)}`).join(' | '));
  console.log(bestEfforts(r.track, r.type).map((e) => `${e.label} ${fmtDuration(e.time)}`).join(' | '));
}
console.log('gpx ok');

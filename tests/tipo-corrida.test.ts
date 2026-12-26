import assert from 'node:assert/strict';
import { analisarCorrida, type EntradaTipo } from '../src/lib/tipo-corrida';
import type { TrackPoint } from '../src/lib/types';

let semente = 7;
const acaso = () => ((semente = (semente * 16807) % 2147483647) / 2147483647) * 2 - 1;
/** trechos [segundos, m/s] → pontos de GPS a cada 1 s (ou `passo`), com ruído de verdade */
function gps(tr: [number, number][], ruido = 1.2, passo = 1): TrackPoint[] {
  const out: TrackPoint[] = [];
  let t = 0;
  let d = 0;
  for (const [s, v] of tr)
    for (let i = 0; i < s; i += passo) {
      out.push([1.7e12 + t * 1000, -15.31 + (d + acaso() * ruido * 0.5) / 111320, -49.11 + (acaso() * ruido * 0.5) / 107000, null, null, 0]);
      t += passo;
      d += v * passo * (1 + acaso() * 0.04);
    }
  return out;
}
const rep = (n: number, a: [number, number], b: [number, number]) => Array.from({ length: n }, () => [a, b]).flat() as [number, number][];
const tipo = (x: Partial<EntradaTipo>) => analisarCorrida({ type: 'run', track: [], limiar: 300, maxHr: 190, ...x });
const fc = (b: number, s = 2400): [number, number][] => Array.from({ length: s / 10 }, (_, i) => [1.7e12 + i * 10000, b + Math.round(acaso() * 4)]);

// tiros clássicos: 400 m, 1 km, 200 m, 30/30, com trote ou parado, com aquecimento solto
for (const [nome, tr, n] of [
  ['6x400 trote', [[600, 2.6], ...rep(6, [95, 4.2], [120, 2.3]), [400, 2.5]], 6],
  ['5x1000 trote', [[600, 2.6], ...rep(5, [250, 4], [120, 2.2]), [300, 2.5]], 5],
  ['10x200 andando', [[500, 2.7], ...rep(10, [42, 4.8], [60, 1.3]), [300, 2.6]], 10],
  ['8x400 parado', [[480, 2.7], ...rep(8, [95, 4.2], [90, 0]), [300, 2.6]], null],
  ['20x30/30', [[480, 2.7], ...rep(20, [30, 4.6], [30, 2.2]), [300, 2.6]], 20],
] as [string, [number, number][], number | null][]) {
  for (const passo of [1, 3]) {
    const r = tipo({ track: gps(tr, 1.2, passo) });
    assert.equal(r?.tipo, 'tiros', `${nome} passo ${passo}`);
    if (n) assert.ok(Math.abs(r!.tiros - n) <= 1, `${nome}: ${r!.tiros}`);
  }
}
// corrida contínua não vira tiro: constante, com subida, progressiva, com semáforos, arrancada no fim, run/walk do iniciante
for (const [nome, tr] of [
  ['constante', [[2400, 3.2]]],
  ['ondulada', rep(8, [200, 3.4], [160, 2.95])],
  ['progressiva', [[600, 2.8], [600, 3.05], [600, 3.3], [400, 3.6]]],
  ['semáforos', [[310, 3.2], [35, 0], [620, 3.2], [50, 0], [140, 3.2], [40, 0], [900, 3.2], [30, 0], [260, 3.2]]],
  ['arrancada', [[2000, 3.1], [90, 4.6]]],
  ['duas subidas andando', [[700, 3.1], [90, 1.5], [800, 3.1], [120, 1.5], [500, 3.1]]],
] as [string, [number, number][]][])
  assert.equal(tipo({ track: gps(tr) })?.tipo, 'linear', nome);

// leve pelo coração; sem coração, pelo ritmo da pessoa
assert.equal(tipo({ track: gps([[2400, 3.2]]), hr: fc(135) })?.tipo, 'leve');
assert.equal(tipo({ track: gps([[2400, 3.2]]), hr: fc(165) })?.tipo, 'linear');
assert.equal(tipo({ track: gps([[2400, 2.6]]) })?.tipo, 'leve');
assert.equal(tipo({ track: gps([[2400, 2.6]]), hr: fc(165) })?.tipo, 'linear');
assert.equal(tipo({ track: gps([[2400, 2.6]]), limiar: null })?.tipo, 'linear');

// guiado: vale o que foi treinado; HYROX e o resto não entram; aquecimento guiado não atrapalha
const lap = (kind: string, a: number, b: number) => ({ kind, startDist: a, endDist: b, time: 100 });
assert.equal(tipo({ track: gps([[900, 3]]), laps: [lap('work', 0, 400), lap('rest', 400, 800), lap('work', 800, 1200)] })?.tiros, 2);
assert.equal(tipo({ track: gps([[1800, 3]]), laps: [lap('run', 0, 1000), lap('station', 1000, 1000)] }), null);
assert.equal(tipo({ track: gps([[400, 2.4], [1800, 3.4]]), laps: [lap('warmup', 0, 960), lap('run', 960, 7080)] })?.tipo, 'linear');
assert.equal(tipo({ type: 'ride', track: gps([[2400, 7]]) }), null);
assert.equal(tipo({ track: gps([[120, 3]]) }), null);
assert.equal(tipo({ track: [] }), null);
const b = tipo({ track: gps([[600, 2.6], ...rep(6, [95, 4.2], [120, 2.3])]) })!;
assert.ok(b.barras.length === 44 && b.barras.some((x) => x.forte) && b.barras.some((x) => !x.forte));
console.log('tipo de corrida ok');

// Testes do HYROX vindo do Apple Watch (rodar com: npx tsx tests/watch-hyrox.test.ts)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { hyroxSplit, STATIONS } from '../src/lib/hyrox';
import { ehHyroxLivre, HYROX_LIVRE } from '../src/lib/types';
import { hyroxFromWatch } from '../src/lib/watch-hyrox';

const l = STATIONS.flatMap((s, i) => [['run', 300 + i, 1000], [s.key, 200 + i, 0]]);
const msg = (o: object) => JSON.stringify({ v: 1, d: 'open-m', f: 'completo', l, ...o });
const r = hyroxFromWatch(msg({}))!;
assert.equal(r.name, 'HYROX · Open masculino');
assert.equal(r.laps.length, 16);
assert.equal(r.distance, 8000);
assert.deepEqual([r.laps[0].label, r.laps[1].label, r.laps[1].st, r.laps[1].kind], ['Corrida 1', 'SkiErg', 'ski', 'station']);
assert.equal(r.laps[2].startDist, 1000);
assert.equal(hyroxSplit(r.laps).total, l.reduce((a, x) => a + (x[1] as number), 0));

assert.equal(hyroxFromWatch(msg({ l: l.slice(0, 3) }))!.laps.length, 3); // parou no meio
assert.equal(hyroxFromWatch(msg({ f: 'estacoes', l: STATIONS.map((s) => [s.key, 100, 0]) }))!.distance, 0);
for (const bad of [undefined, 1, 'x', msg({ v: 2 }), msg({ d: 'x' }), msg({ l: [] }), msg({ l: [['ski', 1, 0]] }), msg({ l: [...l, ['run', 1, 1]] })]) assert.equal(hyroxFromWatch(bad), null);

// a lista do relógio tem que ser igual à do iPhone
const swift = readFileSync(new URL('../ios-watch/Hyrox.swift', import.meta.url), 'utf8');
const esperado = STATIONS.map((s) => {
  const c = s.load ? `, cargas: [${(['open-m', 'open-f', 'pro-m', 'pro-f'] as const).map((d) => `"${s.load![d]}"`).join(', ')}]` : '';
  return `Estacao(chave: "${s.key}", nome: "${s.name}", qtd: ${s.qty}, unidade: "${s.unit}"${c}),`;
});
assert.deepEqual([...swift.matchAll(/^\s+(Estacao\(chave: .*)$/gm)].map((m) => m[1]), esperado);
// HYROX livre: só o tempo, reconhecido pelo nome
const livre = { type: 'workout' as const, title: HYROX_LIVRE, distance: 0 };
assert.equal(ehHyroxLivre(livre), true);
assert.equal(ehHyroxLivre({ ...livre, title: 'Treino de Hyrox no box' }), true);
for (const x of [{ distance: 8000 }, { guided: '{}' }, { title: 'Treino à tarde' }]) assert.equal(ehHyroxLivre({ ...livre, ...x }), false);
assert.equal(ehHyroxLivre({ ...livre, type: 'run' }), false);
// a marca que o relógio grava é a que o iPhone procura
assert.ok(readFileSync(new URL('../ios-watch/Treino.swift', import.meta.url), 'utf8').includes('"FlowritmoHyroxLivre"') && readFileSync(new URL('../src/lib/health.ts', import.meta.url), 'utf8').includes('FlowritmoHyroxLivre'));
console.log('watch-hyrox: ok');

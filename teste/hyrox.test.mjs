import assert from 'node:assert/strict'
import { build } from 'esbuild'
const abrir = async (f) => { const { outputFiles } = await build({ entryPoints: [f], bundle: true, format: 'esm', write: false }); return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64')) }
const H = await abrir('lib/hyrox.js')
assert.deepEqual(['completo', 'meio', 'estacoes'].map((f) => H.etapasHyrox('open-m', f).length), [16, 16, 8])
assert.equal(H.etapasHyrox('pro-f', 'meio')[15].detalhe, '50 reps · 6 kg')
if (process.env.FLOWRITMO) {
  const I = await abrir(process.env.FLOWRITMO + '/src/lib/hyrox.ts')
  for (const [d] of H.DIVISOES) for (const [f] of H.FORMATOS) {
    const a = H.etapasHyrox(d, f), b = I.hyroxWorkout(d, f).blocks.map((x) => x.step)
    assert.equal(a.length, b.length)
    a.forEach((e, i) => { assert.equal(e.nome, b[i].name); if (e.metros) assert.equal(e.metros, b[i].dist); else { assert.equal(e.chave, b[i].st); assert.equal(e.detalhe, b[i].amount.replace('1.000', '1000')) } })
  }
  console.log('igual ao iPhone nas 4 categorias e 3 formatos')
}
// prova começando no meio de um treino, com toque errado desfeito
const p = H.novaProva('open-m', 'completo', 100, 500)
H.avancar(p, 400, 1400) // corrida medida 900 m: vale 1000
H.avancar(p, 402, 1400); H.desfazer(p); H.avancar(p, 660, 1420) // ski
assert.deepEqual(p.trechos, [[300, 1000], [260, 0]])
H.avancar(p, 960, 1430) // sensor sem sinal: vale a oficial
H.avancar(p, 1100, 1430)
H.avancar(p, 1200, 1730) // parou com 300 m: vale o medido
assert.deepEqual(p.trechos.slice(2), [[300, 1000], [140, 0], [100, 300]])
let t = 1200
while (!H.terminou(p)) H.avancar(p, (t += 200), 1730)
H.avancar(p, 9999, 0); assert.equal(p.trechos.length, 16)
const s = H.somas(p); assert.equal(s.total, t - 100); assert.equal(s.corrida + s.estacoes, s.total)
assert.equal(H.cronometro(4365), '1:12:45'); assert.equal(H.cronometro(65.9), '1:05')
console.log('hyrox: ok')

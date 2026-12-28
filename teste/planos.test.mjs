import assert from 'node:assert/strict'
import { build } from 'esbuild'
const { outputFiles } = await build({ entryPoints: ['lib/planos.js'], bundle: true, format: 'esm', write: false })
const P = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const [a, b] = P.lerPlanos([{ k: 'x:1', n: 'Meu', t: 5, s: [['run', 'Corrida 1', 600, null, 250, null, null], ['station', 'SkiErg', null, null, null, '1.000 m', 'ski']] }, null, { k: 1 }, { k: 'y', n: 'Só tempo', s: [['warmup', 'Aquecimento', null, 90, null, null, null]] }])
assert.equal(a.temEstacao, true); assert.equal(a.resumo, '2 etapas · 600 m'); assert.equal(a.etapas[1].detalhe, '1.000 m'); assert.equal(a.etapas[0].pace, 250)
assert.equal(b.temEstacao, false); assert.equal(b.etapas[0].detalhe, '1:30'); assert.equal(b.resumo, '1 etapa')
assert.deepEqual(P.lerPlanos('x'), [])
assert.deepEqual(P.resultadoProva({ divisao: 'open-m', formato: 'meio', trechos: [[100, 500]] }, [{ chave: 'run' }]), { v: 1, d: 'open-m', f: 'meio', l: [['run', 100, 500]] })
assert.deepEqual(P.resultadoGuia({ chave: 't400', nome: 'Tiros', etapas: [{ tipo: 'tiro', nome: 'TIRO 1 DE 6' }] }, { trechos: [[95.5, 400]] }).l, [['work', 'Tiro 1 de 6', null, 95.5, 400, null]])
console.log('planos: ok')
{
  const i = await build({ entryPoints: ['lib/idioma.js'], bundle: true, format: 'esm', write: false })
  const { ingles, ehPortugues } = await import('data:text/javascript;base64,' + Buffer.from(i.outputFiles[0].text).toString('base64'))
  assert.equal(ingles('TIRO 3 DE 6'), 'INTERVAL 3 OF 6'); assert.equal(ingles('Próximo: tiro 2 · 400 m'), 'Next: interval 2 · 400 m'); assert.equal(ingles('1 km · fez 590 m'), '1 km · done 590 m')
  assert.equal(ingles('Sem internet no celular.\nDeixe o app Zepp aberto.').includes('Keep the Zepp'), true); assert.equal(ingles('4:12'), '4:12'); assert.ok(ehPortugues(20) && !ehPortugues(2))
  console.log('idioma: ok')
}

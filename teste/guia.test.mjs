import assert from 'node:assert/strict'
import { build } from 'esbuild'
const { outputFiles } = await build({ entryPoints: ['lib/guia.js'], bundle: true, format: 'esm', write: false })
const G = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

// leitura do que o relógio devolve
assert.equal(G.lerTempo('1:15:15'), 4515)
assert.equal(G.lerTempo('00:09'), 9)
assert.equal(G.lerTempo('--'), null)
assert.equal(G.lerDistancia('9.99'), 9990)
assert.equal(G.lerDistancia('0,40'), 400)
assert.equal(Math.round(G.lerDistancia('1', true)), 1609)
assert.equal(G.lerDistancia('--'), null)
assert.equal(G.lerPace(`4'12"`), '4:12')
assert.equal(G.lerPace(`4' 5"`), '4:05')
assert.equal(G.lerPace('--'), '--')

// corre cada treino inteiro a 4 m/s (4:10/km), com a distância em pulos de 10 m, começando no meio de uma corrida
for (const p of G.PLANOS) {
  const g = G.novoGuia(p, 60, 200)
  const avisos = []
  let t = 60
  for (; t < 20000 && G.etapaAtual(p, g); t += 0.5) {
    const a = G.andar(p, g, Math.floor(t), Math.floor((200 + (t - 60) * 4) / 10) * 10)
    if (a) avisos.push(a)
  }
  assert.equal(avisos.at(-1), 'fim')
  assert.equal(avisos.filter((a) => a === 'etapa').length, p.etapas.length - 1)
  const tempos = p.etapas.filter((e) => e.segundos).length
  assert.equal(avisos.filter((a) => a === 'regressiva').length, tempos * 3, 'três toques por descanso')
  g.trechos.forEach((x, i) => {
    const e = p.etapas[i]
    if (e.metros) { assert.equal(x[1], e.metros); assert.ok(Math.abs(x[0] - e.metros / 4) <= 3.5, `${p.nome} ${i}: ${x[0]}`) }
    else assert.ok(Math.abs(x[0] - e.segundos) < 0.2)
  })
  const r = G.resumo(p, g)
  if (p.chave !== 'teste1') assert.ok(Math.abs(r.pace - 250) < 3, 'pace ' + r.pace)
}
// a página ficou parada (tela apagada) e volta várias etapas depois: avisa uma vez só e acerta a etapa
{
  const p = G.planoDe('teste1'), g = G.novoGuia(p, 0, 0)
  G.andar(p, g, 10, 40)
  assert.equal(G.andar(p, g, 70, 280), 'etapa')
  assert.equal(G.etapaAtual(p, g).nome, 'TIRO 2 DE 3')
}
// pular e distância que recua não quebram
{
  const p = G.planoDe('teste1'), g = G.novoGuia(p, 0, 0)
  G.andar(p, g, 10, 50); G.andar(p, g, 11, 40)
  assert.equal(G.falta(p, g, 11, 50), 50)
  assert.equal(G.pular(p, g, 12, 50), 'etapa')
  assert.equal(G.falta(p, g, 12, 50), 30)
  for (let i = 0; i < 4; i++) G.pular(p, g, 13 + i, 50)
  assert.equal(G.pular(p, g, 20, 50), null)
}
{
  const { compararPace: c } = await import('../lib/guia.js')
  const r = [c('4:16', 250), c('4:15', 250), c('4:05', 250), c('4:04', 250), c('--', 250), c('4:10', 0), c('12:40', 750)]
  if (r.join() !== 'lento,certo,certo,rapido,,,lento') throw Error('compararPace ' + r)
}
{
  const { novaVigia, vigiarPace } = await import('../lib/guia.js')
  const roda = (f, ate = 120, passo = 0.5) => { const v = novaVigia(), r = []; for (let t = 100; t < 100 + ate; t += passo) { const [e, l] = f(t - 100); const a = vigiarPace(v, e, l, t); if (a) r.push(a + (t - 100)) } return r.join() }
  const confere = (a, b) => { if (a !== b) throw Error('ritmo ' + a + ' | ' + b) }
  confere(roda(() => [0, 'lento']), 'lento20,lento50,lento80,lento110')
  confere(roda(() => [0, 'certo']), '')
  confere(roda(() => [0, null]), '')
  confere(roda((s) => [0, s % 9 < 8 ? 'rapido' : 'certo']), '') // oscilando não incomoda
  confere(roda((s) => [0, s < 30 ? 'lento' : 'rapido'], 60), 'lento20,rapido50')
  confere(roda((s) => [s < 15 ? 0 : 1, 'lento'], 40), 'lento35') // etapa nova: 10 s para embalar
  confere(roda(() => [0, 'lento'], 120, 9), '') // sem medição seguida não avisa
}
console.log('guia: ok')

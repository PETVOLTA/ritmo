// HYROX no Amazfit. Só contas. Nomes, cargas e regras iguais aos do iPhone (src/lib/hyrox.ts) e do Apple Watch
// (ios-watch/Hyrox.swift). teste/hyrox.test.mjs confere a lista com a do iPhone quando FLOWRITMO aponta para o projeto.

export const DIVISOES = [
  ['open-m', 'Open masculino'],
  ['open-f', 'Open feminino'],
  ['pro-m', 'Pro masculino'],
  ['pro-f', 'Pro feminino'],
]
export const FORMATOS = [
  ['completo', 'Prova completa', '8 × 1 km + 8 estações'],
  ['meio', 'Meio HYROX', '8 × 500 m + metade'],
  ['estacoes', 'Só as estações', 'as 8, sem corrida'],
]
// chave, nome, quantidade, unidade, cargas (na ordem de DIVISOES)
export const ESTACOES = [
  ['ski', 'SkiErg', 1000, 'm'],
  ['push', 'Sled Push', 50, 'm', ['152 kg', '102 kg', '202 kg', '152 kg']],
  ['pull', 'Sled Pull', 50, 'm', ['103 kg', '78 kg', '153 kg', '103 kg']],
  ['burpee', 'Burpee Broad Jump', 80, 'm'],
  ['row', 'Remo', 1000, 'm'],
  ['farmers', 'Farmers Carry', 200, 'm', ['2 × 24 kg', '2 × 16 kg', '2 × 32 kg', '2 × 24 kg']],
  ['lunges', 'Sandbag Lunges', 100, 'm', ['20 kg', '10 kg', '30 kg', '20 kg']],
  ['wallballs', 'Wall Balls', 100, 'reps', ['6 kg', '4 kg', '9 kg', '6 kg']],
]

export function etapasHyrox(divisao, formato) {
  const meio = formato === 'meio'
  const d = Math.max(0, DIVISOES.map((x) => x[0]).indexOf(divisao))
  const lista = []
  ESTACOES.forEach(([chave, nome, qtd, unidade, cargas], i) => {
    if (formato !== 'estacoes') lista.push({ chave: 'run', nome: 'Corrida ' + (i + 1), detalhe: meio ? '500 m' : '1 km', metros: meio ? 500 : 1000 })
    lista.push({ chave, nome, detalhe: (meio ? qtd / 2 : qtd) + ' ' + unidade + (cargas ? ' · ' + cargas[d] : ''), metros: 0 })
  })
  return lista
}

/** t = segundos de treino, d = metros. trechos: [segundos, metros]; inicios guarda onde cada etapa começou, para desfazer. */
export const novaProva = (divisao, formato, t, d) => ({ divisao, formato, trechos: [], inicios: [], zeroT: t, inicioT: t, inicioD: d })
/** Treino com estações montado no iPhone */
export const provaDoPlano = (plano, t, d) => Object.assign(novaProva('open-m', 'plano', t, d), { plano })
export const etapasDe = (p) => (p.plano ? p.plano.etapas : etapasHyrox(p.divisao, p.formato))
export const terminou = (p) => p.trechos.length >= etapasDe(p).length

export function avancar(p, t, d) {
  const e = etapasDe(p)[p.trechos.length]
  if (!e) return
  const tempo = Math.max(0, t - p.inicioT)
  const medido = Math.max(0, d - p.inicioD)
  // em ginásio o relógio estima pela passada: medida plausível, ou sensor sem sinal, vale a distância oficial
  const semMedida = medido < e.metros * 0.05 && tempo >= e.metros * 0.15
  const m = !e.metros ? 0 : medido >= e.metros * 0.6 || semMedida ? e.metros : medido
  p.inicios.push([p.inicioT, p.inicioD])
  p.trechos.push([tempo, Math.round(m)])
  p.inicioT = Math.max(p.inicioT, t)
  p.inicioD = d
}
export function desfazer(p) {
  if (!p.trechos.length) return
  p.trechos.pop()
  const i = p.inicios.pop()
  p.inicioT = i[0]
  p.inicioD = i[1]
}
export function somas(p) {
  const e = etapasDe(p)
  let corrida = 0
  let estacoes = 0
  p.trechos.forEach((x, i) => {
    if (e[i].chave === 'run' || e[i].chave === 'tempo') corrida += x[0]
    else estacoes += x[0]
  })
  return { corrida, estacoes, total: corrida + estacoes }
}
/** 24:13 ou 1:12:45 */
export function cronometro(s) {
  s = Math.max(0, Math.floor(s))
  const z = (n) => ('0' + n).slice(-2)
  const h = Math.floor(s / 3600)
  return (h ? h + ':' + z(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + z(s % 60)
}

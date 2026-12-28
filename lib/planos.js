// Treinos montados no iPhone ⇄ relógio. Só contas. O pacote vem de src/lib/watch-plan.ts (encodePlans) e
// os resultados voltam no mesmo formato do Apple Watch (planFromWatch e hyroxFromWatch leem os dois).

const TIPO = { warmup: 'aquece', work: 'tiro', run: 'tiro', rest: 'recupera', cooldown: 'solta', station: 'estacao' }

export function distancia(m) {
  return m < 1000 ? Math.round(m) + ' m' : String(Math.round(m / 100) / 10).replace('.', ',') + ' km'
}
export function duracao(s) {
  return s % 60 === 0 ? s / 60 + ' min' : Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2)
}

/** Pacote do iPhone → treinos do relógio. O que vier estranho é ignorado, sem derrubar a página. */
export function lerPlanos(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .map((p) => {
      if (!p || typeof p.k !== 'string' || typeof p.n !== 'string' || !Array.isArray(p.s) || !p.s.length) return null
      const etapas = p.s.map((x) => {
        const [kind, nome, m, s, pace, quanto, st] = x
        const metros = m > 0 ? m : 0
        const segundos = !metros && s > 0 ? s : 0
        return { kind, tipo: TIPO[kind] || 'solta', nome: String(nome), metros, segundos, pace: pace > 0 ? pace : 0, chave: kind === 'station' ? st || 'estacao' : metros ? 'run' : 'tempo', st: st || null, detalhe: quanto || (metros ? distancia(metros) : segundos ? duracao(segundos) : '') }
      })
      const total = etapas.reduce((a, e) => a + e.metros, 0)
      return {
        chave: p.k,
        nome: p.n,
        etapas,
        temEstacao: etapas.some((e) => e.kind === 'station'), // com estação, cada etapa fecha no toque
        resumo: etapas.length + (etapas.length === 1 ? ' etapa' : ' etapas') + (total ? ' · ' + distancia(total) : ''),
      }
    })
    .filter(Boolean)
}

/** l: [tipo, nome, pace alvo, segundos, metros, estação] */
const marca = (k, n, l) => ({ v: 1, k, n, l })
const KIND = { aquece: 'warmup', tiro: 'work', recupera: 'rest', solta: 'cooldown' }

export function resultadoGuia(plano, g) {
  return marca(plano.chave, plano.nome, g.trechos.map((x, i) => {
    const e = plano.etapas[i]
    return [e.kind || KIND[e.tipo], e.kind ? e.nome : e.nome.charAt(0) + e.nome.slice(1).toLowerCase(), e.pace || null, x[0], x[1], e.st || null]
  }))
}
export function resultadoProva(p, etapas) {
  if (p.plano) return marca(p.plano.chave, p.plano.nome, p.trechos.map((x, i) => [etapas[i].kind, etapas[i].nome, etapas[i].pace || null, x[0], x[1], etapas[i].st]))
  return { v: 1, d: p.divisao, f: p.formato, l: p.trechos.map((x, i) => [etapas[i].chave, x[0], x[1]]) }
}

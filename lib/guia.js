// Guia do treino. Só contas, sem nada do relógio (testado em teste/guia.test.mjs).
// Mesma regra do Apple Watch: ios-watch/Planos.swift.

const etapa = (tipo, nome, metros, segundos) => ({ tipo, nome, metros: metros || 0, segundos: segundos || 0 })

function tiros(chave, nome, resumo, n, metros, descanso, aquece, solta) {
  const etapas = []
  if (aquece) etapas.push(etapa('aquece', 'AQUECE', 0, aquece))
  for (let i = 1; i <= n; i++) {
    etapas.push(etapa('tiro', 'TIRO ' + i + ' DE ' + n, metros, 0))
    if (i < n) etapas.push(etapa('recupera', 'RECUPERA', 0, descanso))
  }
  if (solta) etapas.push(etapa('solta', 'SOLTA', 0, solta))
  return { chave, nome, resumo, etapas }
}

export const PLANOS = [
  tiros('teste1', 'Teste rápido', '3 × 100 m, descanso 30 s', 3, 100, 30, 0, 0),
  tiros('t400', 'Tiros 6 × 400 m', 'aquece e solta incluídos', 6, 400, 90, 600, 300),
  tiros('t1000', 'Tiros 5 × 1 km', 'aquece e solta incluídos', 5, 1000, 120, 600, 300),
]
export const planoDe = (chave) => PLANOS.filter((p) => p.chave === chave)[0] || null

/** t = segundos de treino (sem pausas), d = metros */
export function novoGuia(plano, t, d) {
  return { chave: plano.chave, trechos: [], zeroT: t, inicioT: t, inicioD: d, antT: t, antD: d, bip: 0 }
}
export const etapaAtual = (plano, g) => plano.etapas[g.trechos.length] || null
export const proximaEtapa = (plano, g) => plano.etapas[g.trechos.length + 1] || null

export function falta(plano, g, t, d) {
  const e = etapaAtual(plano, g)
  if (!e) return 0
  return Math.max(0, e.metros ? e.metros - (d - g.inicioD) : e.segundos - (t - g.inicioT))
}
export function parte(plano, g, t, d) {
  const e = etapaAtual(plano, g)
  if (!e) return 1
  if (!e.metros && !e.segundos) return 0
  return Math.min(1, Math.max(0, 1 - falta(plano, g, t, d) / (e.metros || e.segundos)))
}

function fechar(g, t, d) {
  g.trechos.push([Math.round((t - g.inicioT) * 10) / 10, Math.round(d - g.inicioD)])
  g.inicioT = t
  g.inicioD = d
  g.bip = 0
}

/** Avança o guia. Devolve 'etapa', 'fim', 'regressiva' ou null. */
export function andar(plano, g, t, d) {
  let aviso = null
  d = Math.max(d, g.antD)
  t = Math.max(t, g.antT)
  let e
  while ((e = etapaAtual(plano, g))) {
    if (!e.metros && !e.segundos) break // etapa livre: só termina no toque
    if (e.metros) {
      const alvo = g.inicioD + e.metros
      if (d < alvo) break
      // a distância chega aos pulos de 10 m: calcula a hora em que ela foi completada
      const f = d > g.antD ? Math.min(1, Math.max(0, (alvo - g.antD) / (d - g.antD))) : 1
      fechar(g, Math.max(g.inicioT, g.antT + f * (t - g.antT)), alvo)
    } else {
      const alvo = g.inicioT + e.segundos
      if (t < alvo) break
      const f = t > g.antT ? Math.min(1, Math.max(0, (alvo - g.antT) / (t - g.antT))) : 1
      fechar(g, alvo, Math.max(g.inicioD, g.antD + f * (d - g.antD)))
    }
    aviso = etapaAtual(plano, g) ? 'etapa' : 'fim'
  }
  if (!aviso && e && e.segundos) {
    const r = Math.ceil(e.segundos - (t - g.inicioT))
    if (r >= 1 && r <= 3 && r !== g.bip) {
      g.bip = r
      aviso = 'regressiva'
    }
  }
  g.antT = t
  g.antD = d
  return aviso
}

export function pular(plano, g, t, d) {
  if (!etapaAtual(plano, g)) return null
  fechar(g, Math.max(g.inicioT, t), Math.max(g.inicioD, d))
  g.antT = Math.max(g.antT, t)
  g.antD = Math.max(g.antD, d)
  return etapaAtual(plano, g) ? 'etapa' : 'fim'
}

export function resumo(plano, g) {
  let tiroT = 0
  let tiroD = 0
  let total = 0
  let tempo = 0
  g.trechos.forEach((x, i) => {
    total += x[1]
    tempo += x[0]
    if (plano.etapas[i].tipo === 'tiro') {
      tiroT += x[0]
      tiroD += x[1]
    }
  })
  return { metros: total, tempo, pace: tiroD >= 50 ? tiroT / (tiroD / 1000) : 0 }
}

/** O relógio devolve texto: "1:15:15", "15:15" */
export function lerTempo(s) {
  const p = String(s).split(':').map(Number)
  if (!p.length || p.some((x) => !(x >= 0))) return null
  return p.reduce((a, x) => a * 60 + x, 0)
}
/** "9.99" ou "9,99" (km ou milhas) para metros */
export function lerDistancia(s, milhas) {
  const n = parseFloat(String(s).replace(',', '.'))
  return n >= 0 ? n * (milhas ? 1609.344 : 1000) : null
}
/** 4'12" vira 4:12 */
export function lerPace(s) {
  const m = /(\d+)\D+(\d{1,2})/.exec(String(s))
  if (!m || Number(m[1]) > 59 || (m[1] === '0' && Number(m[2]) === 0)) return '--'
  return Number(m[1]) + ':' + ('0' + m[2]).slice(-2)
}
export function relogio(s) {
  s = Math.max(0, Math.ceil(s))
  return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2)
}
export const ritmo = (s) => (s ? Math.floor(Math.round(s) / 60) + ':' + ('0' + (Math.round(s) % 60)).slice(-2) : '--')
export const km = (m) => (m / 1000).toFixed(1).replace('.', ',') + ' km'

/** Pace de agora ("4:12") contra o alvo em segundos/km: 'lento', 'rapido', 'certo' (até 5 s de diferença) ou null sem pace. */
export function compararPace(agora, alvo) {
  const m = /^(\d+):(\d\d)$/.exec(agora || '')
  if (!m || !alvo) return null
  const dif = +m[1] * 60 + +m[2] - alvo
  return dif > 5 ? 'lento' : dif < -5 ? 'rapido' : 'certo'
}

export const novaVigia = () => ({ etapa: -1, comeco: 0, lado: null, desde: 0, antes: 0, ultimo: -99 })
/**
 * Aviso de ritmo. Tudo em segundos de treino (na pausa o tempo não anda e nada vibra).
 * Avisa depois de 10 s seguidos do mesmo lado, no máximo a cada 30 s, e dá 10 s para embalar no começo da etapa.
 * Devolve 'lento', 'rapido' ou null.
 */
export function vigiarPace(v, etapa, lado, t) {
  if (etapa !== v.etapa) {
    v.etapa = etapa
    v.comeco = t
    v.lado = null
  }
  const pulou = t - v.antes > 8 || t < v.antes // ficou sem medir: começa a contar de novo
  v.antes = t
  const fora = t - v.comeco >= 10 && (lado === 'lento' || lado === 'rapido') ? lado : null
  if (fora !== v.lado || pulou) {
    v.lado = fora
    v.desde = t
  }
  if (!fora || t - v.desde < 10 || t - v.ultimo < 30) return null
  v.ultimo = t
  return fora
}

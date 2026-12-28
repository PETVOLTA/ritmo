// Página do FLOWRITMO dentro do treino do relógio.
import { createWidget, deleteWidget, widget, prop, align, text_style } from '@zos/ui'
import { px } from '@zos/utils'
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'
import { getSportData } from '@zos/app-access'
import { HeartRate, Vibrator, VIBRATOR_SCENE_SHORT_STRONG, VIBRATOR_SCENE_DURATION, VIBRATOR_SCENE_STRONG_REMINDER } from '@zos/sensor'
import { setPageBrightTime, resetPageBrightTime, pauseDropWristScreenOff, resetDropWristScreenOff } from '@zos/display'
import { getDistanceUnit, DISTANCE_UNIT_IMPERIAL } from '@zos/settings'
import { localStorage } from '@zos/storage'
import { PLANOS, planoDe, novoGuia, etapaAtual, proximaEtapa, falta, parte, andar, pular, resumo, lerTempo, lerDistancia, lerPace, relogio, ritmo, km } from '../lib/guia'
import { DIVISOES, FORMATOS, novaProva, etapasDe, terminou, avancar, desfazer, somas, cronometro } from '../lib/hyrox'

const VERDE = 0x00f52a
const AZUL = 0x4db8ff
const BRANCO = 0xffffff
const CINZA = 0xb9c2bb
const FUNDO = 0x1d2420
const BOTAO = 0x26302a
const NUM = 'fonts/numeros.ttf'
const SORA = 'fonts/sora.ttf'
const LUGAR = 'guia'
const ULTIMA = 'ultimoHyrox'
const CATEGORIA = 'categoria'

const tela = getDeviceInfo()
const REDONDO = tela.screenShape === SCREEN_SHAPE_ROUND
const ALTO = Math.round((tela.height * 480) / tela.width) // altura quando a largura vale 480
const Y = REDONDO ? 0 : Math.round((ALTO - 480) / 2)

const tentar = (f) => {
  try {
    return f()
  } catch (e) {
    console.log('flowritmo', String(e))
    return null
  }
}

let ws = []
let ref = {}
let plano = null
let guia = null
let prova = null // HYROX
let menu = 'inicio'
let pagina = 0
let vendo = null // HYROX cuja lista de tempos está na tela
let mudouEm = 0 // hora do último toque em TERMINEI
let dados = { t: null, d: null, pace: '--', bpm: '--' }
let relogioId = null
let desenhada = ''
let ultimoToque = 0
let teste = { ultimo: 0, buraco: 0, saidas: 0 } // só pra descobrir o que o relógio faz com a tela apagada
let coracao = null
let vibrador = null

function limpar() {
  ws.forEach((w) => deleteWidget(w))
  ws = []
  ref = {}
}
function texto(y, h, tam, txt, cor, extra) {
  const w = createWidget(
    widget.TEXT,
    Object.assign(
      { x: px(30), y: px(y + Y), w: px(420), h: px(h), text: txt, text_size: px(tam), color: cor === undefined ? BRANCO : cor, font: SORA, align_h: align.CENTER_H, align_v: align.CENTER_V, text_style: text_style.ELLIPSIS },
      extra || {},
    ),
  )
  ws.push(w)
  return w
}
function botao(y, larg, alt, txt, fundo, cor, acao, x, tam) {
  const w = createWidget(widget.BUTTON, {
    x: px(x === undefined ? (480 - larg) / 2 : x), y: px(y + Y), w: px(larg), h: px(alt), radius: px(alt / 2),
    text: txt, text_size: px(tam || 24), color: cor, font: SORA, normal_color: fundo, press_color: 0x4a514d,
    click_func: () => {
      const agora = Date.now()
      if (agora - ultimoToque < 1200) return // toque repetido
      ultimoToque = agora
      acao()
    },
  })
  ws.push(w)
}
function trilho(cor) {
  if (REDONDO) {
    const a = { x: px(6), y: px(6), w: px(468), h: px(468), radius: px(234), start_angle: -90, line_width: px(14) }
    ws.push(createWidget(widget.ARC, Object.assign({}, a, { end_angle: 270, color: FUNDO })))
    ref.arco = createWidget(widget.ARC, Object.assign({}, a, { end_angle: -89, color: cor }))
    ws.push(ref.arco)
  } else {
    ws.push(createWidget(widget.FILL_RECT, { x: px(50), y: px(24), w: px(380), h: px(14), radius: px(7), color: FUNDO }))
    ref.barra = createWidget(widget.FILL_RECT, { x: px(50), y: px(24), w: px(14), h: px(14), radius: px(7), color: cor })
    ws.push(ref.barra)
  }
}
function encher(p) {
  if (ref.arco) ref.arco.setProperty(prop.MORE, { end_angle: -90 + Math.max(1, Math.round(360 * p)) })
  if (ref.barra) ref.barra.setProperty(prop.MORE, { x: px(50), y: px(24), w: px(Math.max(14, Math.round(380 * p))), h: px(14) })
}
function dois(y, a, la, b, lb) {
  const p = (x, dy, h, tam, txt, cor) => texto(y + dy, h, tam, txt, cor, { x: px(x), w: px(150) })
  ref.a = p(85, 0, 46, 38, a)
  p(85, 44, 28, 20, la, CINZA)
  ref.b = p(245, 0, 46, 38, b)
  p(245, 44, 28, 20, lb, CINZA)
}

function vibrar(modo) {
  tentar(() => {
    if (!vibrador) vibrador = new Vibrator()
    vibrador.stop()
    vibrador.setMode(modo)
    vibrador.start()
  })
}
function avisar(a) {
  if (!a) return
  if (a === 'regressiva') return vibrar(VIBRATOR_SCENE_SHORT_STRONG)
  const e = etapaAtual(plano, guia)
  vibrar(a === 'fim' || (e && e.tipo === 'tiro') ? VIBRATOR_SCENE_STRONG_REMINDER : VIBRATOR_SCENE_DURATION)
  guardar()
}
function guardar() {
  tentar(() => localStorage.setItem(LUGAR, JSON.stringify({ quando: Date.now(), g: guia, p: prova })))
}
function esquecer() {
  tentar(() => localStorage.removeItem(LUGAR))
}
/** Se o relógio fechou a página no meio do treino, volta de onde estava. */
function recuperar() {
  tentar(() => {
    const s = localStorage.getItem(LUGAR)
    if (!s) return
    const j = JSON.parse(s)
    const recente = Date.now() - j.quando < 3 * 3600e3
    if (j.p) {
      if (recente && dados.t >= j.p.inicioT && !terminou(j.p)) prova = j.p
      else esquecer()
      return
    }
    const p = planoDe(j.g.chave)
    if (p && recente && dados.t >= j.g.antT && dados.d >= j.g.antD - 20) {
      plano = p
      guia = j.g
    } else esquecer()
  })
}

function acender(sim) {
  tentar(() => {
    if (sim) {
      setPageBrightTime({ brightTime: 2147483000 })
      pauseDropWristScreenOff({ duration: 0 })
    } else {
      resetPageBrightTime()
      resetDropWristScreenOff()
    }
  })
}

function pedir(tipo, usar) {
  tentar(() =>
    getSportData({ type: tipo }, (r) =>
      tentar(() => {
        if (r.code !== 0) return
        const v = JSON.parse(r.data)[0]
        if (v && v[tipo] !== undefined) usar(v[tipo])
      }),
    ),
  )
}
function medir() {
  pedir('duration', (v) => {
    const t = lerTempo(v)
    if (t !== null) dados.t = t
  })
  pedir('distance', (v) => {
    const milhas = tentar(() => getDistanceUnit() === DISTANCE_UNIT_IMPERIAL)
    const d = lerDistancia(v, milhas)
    if (d !== null) dados.d = d
  })
  pedir('pace', (v) => {
    dados.pace = lerPace(v)
  })
}

function comecar(p) {
  if (dados.t === null) return
  plano = p
  guia = novoGuia(p, dados.t, dados.d || 0)
  teste = { ultimo: Date.now(), buraco: 0, saidas: 0 }
  acender(true)
  avisar('etapa')
  mostrar()
}
function sair() {
  plano = null
  guia = null
  prova = null
  vendo = null
  menu = 'inicio'
  esquecer()
  acender(false)
  mostrar()
}

const ler = (k) => tentar(() => localStorage.getItem(k)) || null
const categoria = () => ler(CATEGORIA) || DIVISOES[0][0]
const ultima = () => tentar(() => JSON.parse(ler(ULTIMA)))
const ir = (m) => () => {
  menu = m
  pagina = 0
  mostrar()
}

function linha(y, nome, resumoTxt, forte, acao) {
  botao(y, 360, 84, '', forte ? VERDE : FUNDO, BRANCO, acao)
  // o texto fica por cima do botão e deixa o toque passar
  texto(y + 9, 36, 26, nome, forte ? 0x000000 : BRANCO).setEnable(false)
  texto(y + 43, 28, 18, resumoTxt, forte ? 0x000000 : CINZA).setEnable(false)
}
function telaInicio() {
  texto(58, 40, 28, 'FLOWRITMO', VERDE)
  const f = [['Tiros', '6 × 400 m ou 5 × 1 km', ir('tiros')], ['HYROX', 'completo, meio ou estações', ir('hyrox')], [PLANOS[0].nome, PLANOS[0].resumo, () => comecar(PLANOS[0])]]
  // sem distância (treino de academia, por exemplo) não tem como contar os metros dos tiros
  f.filter((x, i) => i === 1 || dados.d !== null).forEach((x, i) => linha(112 + i * 94, x[0], x[1], x[0] === 'HYROX', x[2]))
}
function telaTiros() {
  texto(58, 40, 28, 'TIROS', VERDE)
  PLANOS.slice(1).forEach((p, i) => linha(122 + i * 98, p.nome, p.resumo, i === 0, () => comecar(p)))
  botao(338, 150, 52, 'VOLTAR', BOTAO, BRANCO, ir('inicio'))
}
function telaHyrox() {
  const cat = categoria()
  const i = Math.max(0, DIVISOES.map((x) => x[0]).indexOf(cat))
  botao(42, 250, 56, DIVISOES[i][1] + ' ›', BOTAO, VERDE, () => {
    tentar(() => localStorage.setItem(CATEGORIA, DIVISOES[(i + 1) % DIVISOES.length][0]))
    desenhada = ''
    mostrar()
  }, undefined, 21)
  FORMATOS.forEach((f, n) => linha(108 + n * 90, f[1], f[2], n === 0, () => comecarProva(f[0])))
  if (ultima()) {
    botao(384, 120, 48, 'VOLTAR', BOTAO, BRANCO, ir('inicio'), 114, 20)
    botao(384, 120, 48, 'ÚLTIMO', BOTAO, BRANCO, ir('ultima'), 246, 20)
  } else botao(384, 140, 48, 'VOLTAR', BOTAO, BRANCO, ir('inicio'), undefined, 20)
}

function comecarProva(formato) {
  if (dados.t === null) return
  prova = novaProva(categoria(), formato, dados.t, dados.d || 0)
  mudouEm = 0
  pagina = 0
  acender(true)
  vibrar(VIBRATOR_SCENE_STRONG_REMINDER)
  guardar()
  mostrar()
}
function mudarProva(f) {
  f()
  const fim = terminou(prova)
  vibrar(fim ? VIBRATOR_SCENE_STRONG_REMINDER : VIBRATOR_SCENE_DURATION)
  if (fim) tentar(() => localStorage.setItem(ULTIMA, JSON.stringify(prova)))
  acender(!fim)
  guardar()
  mostrar()
}
const seguir = () => mudarProva(() => {
  avancar(prova, dados.t, dados.d || 0)
  mudouEm = Date.now()
})
const voltarEtapa = () => mudarProva(() => {
  desfazer(prova)
  mudouEm = 0
})
const podeDesfazer = () => prova.trechos.length > 0 && Date.now() - mudouEm < 12000

function telaProva() {
  const es = etapasDe(prova)
  const n = prova.trechos.length
  trilho(VERDE)
  encher(n / es.length)
  ref.topo = texto(44, 32, 22, '', BRANCO, { x: px(100), w: px(280) })
  texto(78, 46, es[n].nome.length > 14 ? 29 : 38, es[n].nome, VERDE)
  ref.detalhe = texto(124, 32, 23, es[n].detalhe, CINZA)
  ref.grande = texto(152, 136, 138, '', BRANCO, { font: NUM })
  botao(296, 280, 84, n + 1 < es.length ? 'TERMINEI' : 'FIM DA PROVA', VERDE, 0x000000, seguir, undefined, 28)
  if (podeDesfazer()) botao(392, 160, 46, 'DESFAZER', BOTAO, BRANCO, voltarEtapa, undefined, 19)
  else {
    if (n + 1 < es.length) texto(384, 30, 20, 'depois: ' + es[n + 1].nome.replace('Burpee Broad Jump', 'Burpee'), CINZA, { x: px(90), w: px(300) })
    ref.bpm = texto(412, 34, 24, '', BRANCO, { x: px(140), w: px(200) })
  }
}
function atualizarProva() {
  const e = etapasDe(prova)[prova.trechos.length]
  ref.topo.setProperty(prop.TEXT, prova.trechos.length + 1 + '/' + etapasDe(prova).length + ' · ' + cronometro(dados.t - prova.zeroT))
  if (ref.bpm) ref.bpm.setProperty(prop.TEXT, dados.bpm + ' bpm')
  ref.grande.setProperty(prop.TEXT, cronometro(dados.t - prova.inicioT))
  if (e.metros && dados.d !== null) ref.detalhe.setProperty(prop.TEXT, e.detalhe + ' · fez ' + Math.max(0, Math.round((dados.d - prova.inicioD) / 10) * 10) + ' m')
}
function telaProvaFim() {
  const r = somas(prova)
  trilho(VERDE)
  encher(1)
  texto(56, 40, 30, 'Mandou bem!', VERDE)
  texto(92, 124, 124, cronometro(r.total), BRANCO, { font: NUM })
  if (prova.formato === 'estacoes') texto(226, 40, 24, 'nas 8 estações', CINZA)
  else dois(218, cronometro(r.corrida), 'corrida', cronometro(r.estacoes), 'estações')
  botao(302, 260, 60, 'VER TEMPOS', VERDE, 0x000000, () => {
    vendo = prova
    pagina = 0
    mostrar()
  })
  if (podeDesfazer()) botao(374, 170, 50, 'DESFAZER', BOTAO, BRANCO, voltarEtapa, undefined, 20)
  else botao(374, 210, 50, 'OUTRO TREINO', BOTAO, BRANCO, sair, undefined, 20)
}
function telaTempos(p, fechar) {
  const es = etapasDe(p)
  const paginas = Math.ceil(p.trechos.length / 6)
  texto(48, 34, 24, cronometro(somas(p).total) + (paginas > 1 ? '  ·  ' + (pagina + 1) + '/' + paginas : ''), VERDE, { x: px(110), w: px(260) })
  p.trechos.slice(pagina * 6, pagina * 6 + 6).forEach((x, i) => {
    const e = es[pagina * 6 + i]
    const y = 92 + i * 46
    texto(y, 40, 22, e.nome, e.chave === 'run' ? CINZA : BRANCO, { x: px(66), w: px(240), align_h: align.LEFT })
    texto(y, 40, 24, cronometro(x[0]), BRANCO, { x: px(306), w: px(108), align_h: align.RIGHT })
  })
  const mais = pagina + 1 < paginas
  botao(376, 160, 50, mais ? 'MAIS' : 'FECHAR', BOTAO, BRANCO, () => {
    if (mais) pagina++
    else {
      pagina = 0
      fechar()
    }
    mostrar()
  }, undefined, 20)
}
function telaEtapa(e) {
  const tiro = e.tipo === 'tiro'
  const cor = tiro ? VERDE : AZUL
  trilho(cor)
  texto(56, 36, 27, e.nome, cor)
  ref.grande = texto(92, 154, 156, '', BRANCO, { font: NUM })
  const pr = proximaEtapa(plano, guia)
  const seg = !pr ? 'Último trecho' : pr.tipo === 'tiro' ? 'Próximo: ' + pr.nome.toLowerCase().replace(/ de.*/, '') + ' · ' + (pr.metros >= 1000 ? pr.metros / 1000 + ' km' : pr.metros + ' m') : 'Depois: solta'
  texto(248, 36, 24, tiro ? 'metros faltando' : seg, CINZA)
  dois(294, dados.pace, 'pace', dados.bpm, 'bpm')
  botao(382, 150, 52, 'PULAR', BOTAO, BRANCO, () => {
    avisar(pular(plano, guia, dados.t, dados.d))
    mostrar()
  })
}
function telaFim() {
  const r = resumo(plano, guia)
  acender(false)
  trilho(VERDE)
  encher(1)
  texto(78, 50, 36, 'Treino feito!')
  dois(150, km(r.metros), 'distância', ritmo(r.pace), 'pace dos tiros')
  texto(244, 70, 21, 'Encerre a corrida no relógio.\nEla vai pro app sozinha.', CINZA, { text_style: text_style.WRAP })
  if (plano.chave === 'teste1') texto(318, 28, 17, 'teste: parou ' + teste.buraco + ' s · saiu ' + teste.saidas + '×', AZUL)
  botao(360, 250, 56, 'OUTRO TREINO', BOTAO, BRANCO, sair)
}

/** O que tem que estar na tela agora: [nome, função que desenha] */
function qualTela(e) {
  if (prova) {
    if (vendo) return ['tempos' + pagina, () => telaTempos(vendo, () => (vendo = null))]
    const d = podeDesfazer() ? 'd' : ''
    return terminou(prova) ? ['provaFim' + d, telaProvaFim] : ['prova' + prova.trechos.length + d, telaProva]
  }
  if (guia) return e ? ['etapa' + guia.trechos.length, () => telaEtapa(e)] : ['fim', telaFim]
  if (dados.t === null) return ['espera', telaEspera]
  if (menu === 'tiros') return ['tiros', telaTiros]
  if (menu === 'hyrox') return ['hyrox', telaHyrox]
  if (menu === 'ultima') return ['ultima' + pagina, () => telaTempos(ultima(), () => (menu = 'hyrox'))]
  return ['inicio' + (dados.d === null), telaInicio]
}
function telaEspera() {
  texto(64, 40, 28, 'FLOWRITMO', VERDE)
  texto(190, 90, 26, 'Comece o treino\npara usar o guia', BRANCO, { text_style: text_style.WRAP })
}
function mostrar() {
  const e = guia ? etapaAtual(plano, guia) : null
  const [nome, desenhar] = qualTela(e)
  if (nome !== desenhada) {
    desenhada = nome
    limpar()
    desenhar()
  }
  if (prova && !vendo && !terminou(prova)) atualizarProva()
  if (!e) return
  const f = falta(plano, guia, dados.t, dados.d)
  ref.grande.setProperty(prop.TEXT, e.metros ? String(Math.ceil(f / 10 - 0.001) * 10) : relogio(f))
  ref.a.setProperty(prop.TEXT, dados.pace)
  ref.b.setProperty(prop.TEXT, String(dados.bpm))
  encher(parte(plano, guia, dados.t, dados.d))
}

const emAndamento = () => (guia && !!etapaAtual(plano, guia)) || (prova && !terminou(prova))
let primeira = true
let espera = 0
function volta() {
  medir()
  // a distância pode chegar um pouco depois do tempo (ou não existir, em treino de academia)
  if (primeira && dados.t !== null && (dados.d !== null || ++espera > 6)) {
    primeira = false
    recuperar()
    if (emAndamento()) acender(true)
  }
  // novo treino no relógio: o cronômetro voltou para trás
  if (prova && dados.t < prova.inicioT - 5) sair()
  if (guia && etapaAtual(plano, guia)) {
    const agora = Date.now()
    if (teste.ultimo) teste.buraco = Math.max(teste.buraco, Math.round((agora - teste.ultimo) / 1000))
    teste.ultimo = agora
    // novo treino no relógio: o cronômetro voltou para trás
    if (dados.t < guia.antT - 5) sair()
    else avisar(andar(plano, guia, dados.t, dados.d))
  }
  mostrar()
}

function ligar() {
  if (relogioId === null) relogioId = setInterval(() => tentar(volta), 500)
}
function desligar() {
  if (relogioId !== null) clearInterval(relogioId)
  relogioId = null
}
const bater = () => {
  const b = coracao.getCurrent()
  dados.bpm = b > 0 ? b : '--'
}

DataWidget({
  build() {
    tentar(() => {
      coracao = new HeartRate()
      const u = coracao.getLast()
      if (u > 0) dados.bpm = u
      coracao.onCurrentChange(bater)
    })
    tentar(volta)
    ligar()
  },
  onResume() {
    if (emAndamento()) acender(true)
    tentar(volta)
    ligar()
  },
  onPause() {
    teste.saidas++
    if (guia || prova) guardar()
  },
  onDestroy() {
    desligar()
    if (emAndamento()) guardar()
    else esquecer()
    tentar(() => coracao.offCurrentChange(bater))
    acender(false)
  },
})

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

const VERDE = 0x00f52a
const AZUL = 0x4db8ff
const BRANCO = 0xffffff
const CINZA = 0xb9c2bb
const FUNDO = 0x1d2420
const BOTAO = 0x26302a
const NUM = 'fonts/numeros.ttf'
const SORA = 'fonts/sora.ttf'
const LUGAR = 'guia'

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
function botao(y, larg, alt, txt, fundo, cor, acao) {
  const w = createWidget(widget.BUTTON, {
    x: px((480 - larg) / 2), y: px(y + Y), w: px(larg), h: px(alt), radius: px(alt / 2),
    text: txt, text_size: px(24), color: cor, font: SORA, normal_color: fundo, press_color: 0x4a514d,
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
  tentar(() => localStorage.setItem(LUGAR, JSON.stringify({ quando: Date.now(), g: guia })))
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
    const p = planoDe(j.g.chave)
    if (p && Date.now() - j.quando < 3 * 3600e3 && dados.t >= j.g.antT && dados.d >= j.g.antD - 20) {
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
  esquecer()
  acender(false)
  mostrar()
}

function telaEscolher() {
  texto(64, 40, 28, 'FLOWRITMO', VERDE)
  if (dados.t === null) {
    texto(190, 90, 26, 'Comece a corrida\npara usar o guia', BRANCO, { text_style: text_style.WRAP })
    return
  }
  PLANOS.forEach((p, i) => {
    const y = 116 + i * 94
    botao(y, 360, 84, '', i === 1 ? VERDE : FUNDO, BRANCO, () => comecar(p))
    const cor = i === 1 ? 0x000000 : BRANCO
    // o texto fica por cima do botão e deixa o toque passar
    const a = texto(y + 9, 36, 26, p.nome, cor)
    const b = texto(y + 43, 28, 18, p.resumo, i === 1 ? 0x000000 : CINZA)
    a.setEnable(false)
    b.setEnable(false)
  })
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

function mostrar() {
  const e = guia ? etapaAtual(plano, guia) : null
  const nova = !guia ? (dados.t === null ? 'espera' : 'escolher') : e ? 'etapa' + guia.trechos.length : 'fim'
  if (nova !== desenhada) {
    desenhada = nova
    limpar()
    if (!guia) telaEscolher()
    else if (e) telaEtapa(e)
    else telaFim()
  }
  if (!e) return
  const f = falta(plano, guia, dados.t, dados.d)
  ref.grande.setProperty(prop.TEXT, e.metros ? String(Math.ceil(f / 10 - 0.001) * 10) : relogio(f))
  ref.a.setProperty(prop.TEXT, dados.pace)
  ref.b.setProperty(prop.TEXT, String(dados.bpm))
  encher(parte(plano, guia, dados.t, dados.d))
}

let primeira = true
function volta() {
  medir()
  if (primeira && dados.t !== null && dados.d !== null) {
    primeira = false
    recuperar()
    if (guia && etapaAtual(plano, guia)) acender(true)
  }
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
    if (guia && etapaAtual(plano, guia)) acender(true)
    tentar(volta)
    ligar()
  },
  onPause() {
    teste.saidas++
    if (guia) guardar()
  },
  onDestroy() {
    desligar()
    if (guia && etapaAtual(plano, guia)) guardar()
    else esquecer()
    tentar(() => coracao.offCurrentChange(bater))
    acender(false)
  },
})

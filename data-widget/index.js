// Página do FLOWRITMO dentro do treino do relógio.
import { createWidget, deleteWidget, widget, prop, align, text_style, event } from '@zos/ui'
import { px as pxDoRelogio } from '@zos/utils'
import { getDeviceInfo, SCREEN_SHAPE_ROUND } from '@zos/device'
import { getSportData } from '@zos/app-access'
import { HeartRate, Vibrator, VIBRATOR_SCENE_SHORT_STRONG, VIBRATOR_SCENE_DURATION, VIBRATOR_SCENE_DURATION_LONG } from '@zos/sensor'
import { setPageBrightTime, resetPageBrightTime, pauseDropWristScreenOff, resetDropWristScreenOff } from '@zos/display'
import { getDistanceUnit, getLanguage, DISTANCE_UNIT_IMPERIAL } from '@zos/settings'
import { localStorage } from '@zos/storage'
import { PLANOS, planoDe, novoGuia, etapaAtual, proximaEtapa, falta, parte, andar, pular, resumo, lerTempo, lerDistancia, lerPace, compararPace, novaVigia, vigiarPace, relogio, ritmo, km } from '../lib/guia'
import { BasePage } from '@zeppos/zml/base-page'
import { LOJA } from '../lib/variante'
import { ehPortugues, ingles } from '../lib/idioma'
import { lerPlanos, distancia, resultadoGuia, resultadoProva } from '../lib/planos'
import { SITE, MAIOR, codigoCamera } from '../lib/camera'
import { DIVISOES, FORMATOS, novaProva, provaDoPlano, etapasDe, terminou, avancar, desfazer, somas, cronometro } from '../lib/hyrox'

const VERDE = 0x00f52a
const AZUL = 0x4db8ff
const LARANJA = 0xff8a1f
const BRANCO = 0xffffff
const CINZA = 0xb9c2bb
const FUNDO = 0x1d2420
const BOTAO = 0x26302a
const NUM = 'fonts/numeros.ttf'
const SORA = 'fonts/sora.ttf'
const LUGAR = 'guia'
const PROVA = LOJA ? 'Prova híbrida' : 'HYROX'
const ULTIMA = 'ultimoHyrox'
const CATEGORIA = 'categoria'
const NUVEM = 'nuvem' // { chave, codigo, ate, ligado, planos }
const FILA = 'fila' // resultados que ainda não chegaram ao servidor
const SERVIDOR = 'https://easytime-henna.vercel.app/api/amazfit'

const tentar = (f) => {
  try {
    return f()
  } catch (e) {
    console.log('flowritmo', String(e))
    return null
  }
}

// se o relógio negar a informação da tela, segue com a do Bip Max em vez de travar
const tela = tentar(() => getDeviceInfo()) || { width: 432, height: 514, screenShape: null }
const informada = tela.width + 'x' + tela.height
const BIP_MAX = 11206915
if (tela.deviceSource === BIP_MAX) {
  tela.width = 432
  tela.height = 514
}
// o px() do Bip Max encolhe tudo uns 12% e a tela fica encostada à esquerda: a conta é feita aqui
const px = (v) => Math.round((v * tela.width) / 480)
const REDONDO = tela.screenShape === SCREEN_SHAPE_ROUND
const ALTO = Math.round((tela.height * 480) / tela.width) // altura quando a largura vale 480
const Y = REDONDO ? 0 : Math.round((ALTO - 480) / 2)

// tela quadrada (Bip): letras e botões bem maiores, usando também o que sobra em cima e embaixo
const Q = !REDONDO
/** Maior letra, até max, em que o texto cabe na largura. */
const letra = (txt, max, larg) => Math.min(max, Math.floor(larg / (Math.max(1, String(txt).length) * 0.6)))

const PT = tentar(() => ehPortugues(getLanguage())) !== false
const tr = (t) => (PT ? t : ingles(String(t)))
let ws = []
let ref = {}
let plano = null
let guia = null
let prova = null // HYROX
let contagem = null // { fim, nome, acao, bip }: contagem regressiva antes de começar
let menu = 'inicio'
let pagina = 0
let vendo = null // HYROX cuja lista de tempos está na tela
let eu = null // a página, para usar a internet do celular
let nuvem = {}
let aviso = ''
let pedindo = false
let versao = 0
let proximoPedido = 0
let inicioEpoca = 0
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
      { x: px(30), y: px(y + Y), w: px(420), h: px(h), text: tr(txt), text_size: px(tam), color: cor === undefined ? BRANCO : cor, font: SORA, align_h: align.CENTER_H, align_v: align.CENTER_V, text_style: text_style.ELLIPSIS },
      extra || {},
    ),
  )
  ws.push(w)
  return w
}
function botao(y, larg, alt, txt, fundo, cor, acao, x, tam) {
  const w = createWidget(widget.BUTTON, {
    x: px(x === undefined ? (480 - larg) / 2 : x), y: px(y + Y), w: px(larg), h: px(alt), radius: px(alt / 2),
    text: tr(txt), text_size: px(tam || 24), color: cor, font: SORA, normal_color: fundo, press_color: 0x4a514d,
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
  if (Q) {
    const c = (x, dy, h, max, txt, cor) => texto(y + dy, h, letra(tr(txt), max, 212), txt, cor, { x: px(x), w: px(212) })
    ref.a = c(26, 0, 60, 52, a)
    c(26, 58, 36, 28, la, CINZA)
    ref.b = c(242, 0, 60, 52, b)
    c(242, 58, 36, 28, lb, CINZA)
    return
  }
  const p = (x, dy, h, tam, txt, cor) => texto(y + dy, h, tam, txt, cor, { x: px(x), w: px(150) })
  ref.a = p(85, 0, 46, 38, a)
  p(85, 44, 28, 20, la, CINZA)
  ref.b = p(245, 0, 46, 38, b)
  p(245, 44, 28, 20, lb, CINZA)
}

// No Bip Max o "lembrete forte" ficava repetindo até a próxima vibração. Agora é uma vibração longa só,
// e o motor é sempre desligado logo depois.
let calar = null
let segundo = null // segundo toque do aviso de ritmo lento
function parar() {
  if (segundo !== null) clearTimeout(segundo)
  segundo = null
  if (calar !== null) clearTimeout(calar)
  calar = null
  tentar(() => vibrador && vibrador.stop())
}
function vibrar(modo) {
  parar()
  tentar(() => {
    if (!vibrador) vibrador = new Vibrator()
    vibrador.setMode(modo)
    vibrador.start()
    calar = setTimeout(parar, 1300)
  })
}
let vigia = novaVigia()
/** Fora do pace alvo: 2 toques curtos = lento, 1 longo = rápido. Descanso não cobra ritmo. */
function avisarRitmo() {
  const e = etapaAtual(plano, guia)
  if (!e || !e.pace || e.tipo === 'recupera') return
  if (falta(plano, guia, dados.t, dados.d) <= (e.metros ? 20 : 5)) return // não mistura com a contagem do fim
  const lado = vigiarPace(vigia, guia.zeroT + ':' + guia.trechos.length, compararPace(dados.pace, e.pace), dados.t)
  if (lado === 'rapido') vibrar(VIBRATOR_SCENE_DURATION)
  if (lado === 'lento') {
    vibrar(VIBRATOR_SCENE_SHORT_STRONG)
    segundo = setTimeout(() => vibrar(VIBRATOR_SCENE_SHORT_STRONG), 500)
  }
}
function avisar(a) {
  if (!a) return
  if (a === 'regressiva') return vibrar(VIBRATOR_SCENE_SHORT_STRONG)
  const e = etapaAtual(plano, guia)
  vibrar(a === 'fim' || (e && e.tipo === 'tiro') ? VIBRATOR_SCENE_DURATION_LONG : VIBRATOR_SCENE_DURATION)
  guardar()
  if (a === 'etapa' || a === 'fim') mandarResultado(a === 'fim')
}
function guardar() {
  tentar(() => localStorage.setItem(LUGAR, JSON.stringify({ quando: Date.now(), g: guia, p: prova, plano: guia && !planoDe(guia.chave) ? plano : null, e: inicioEpoca })))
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
      if (recente && dados.t >= j.p.inicioT && !terminou(j.p)) {
        prova = j.p
        inicioEpoca = j.e || Date.now()
      } else esquecer()
      return
    }
    const p = planoDe(j.g.chave) || j.plano
    if (p && recente && dados.t >= j.g.antT && dados.d >= j.g.antD - 20) {
      plano = p
      guia = j.g
      inicioEpoca = j.e || Date.now()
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

/** 5 segundos para se posicionar; os 3 últimos vibram e o começo vibra forte. */
function contar(nome, acao) {
  if (dados.t === null) return
  contagem = { fim: Date.now() + 5000, nome, acao, bip: 4 }
  acender(true)
  mostrar()
}
function largar() {
  const c = contagem
  contagem = null
  c.acao()
}
function telaContagem() {
  const desistir = () => {
    contagem = null
    acender(false)
    mostrar()
  }
  if (Q) {
    texto(-22, 56, 44, 'PREPARE-SE', VERDE)
    texto(34, 44, letra(cabe(contagem.nome, 26), 32, 420), cabe(contagem.nome, 26), CINZA)
    ref.conta = texto(78, 240, 280, '', BRANCO, { font: NUM })
    botao(326, 430, 96, 'COMEÇAR JÁ', VERDE, 0x000000, largar, undefined, 44)
    return botao(432, 260, 62, 'CANCELAR', BOTAO, BRANCO, desistir, undefined, 30)
  }
  texto(54, 36, 27, 'PREPARE-SE', VERDE)
  texto(92, 34, 23, cabe(contagem.nome, 24), CINZA)
  ref.conta = texto(126, 180, 190, '', BRANCO, { font: NUM })
  botao(316, 260, 64, 'COMEÇAR JÁ', VERDE, 0x000000, largar, undefined, 26)
  botao(392, 150, 46, 'CANCELAR', BOTAO, BRANCO, desistir, undefined, 19)
}
/** true enquanto ainda está contando */
function contando() {
  if (!contagem) return false
  const s = Math.ceil((contagem.fim - Date.now()) / 1000)
  if (s <= 0) {
    largar()
    return false
  }
  if (s < contagem.bip) {
    contagem.bip = s
    vibrar(VIBRATOR_SCENE_SHORT_STRONG)
  }
  return true
}

function comecar(p) {
  if (dados.t === null) return
  plano = p
  guia = novoGuia(p, dados.t, dados.d || 0)
  teste = { ultimo: Date.now(), buraco: 0, saidas: 0 }
  inicioEpoca = Date.now()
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

const cabe = (t, n) => (t.length > n ? t.slice(0, n - 2).trim() + '...' : t)
function linha(y, nome, resumoTxt, forte, acao, alt) {
  if (Q) {
    const h = alt || 118
    const n = cabe(tr(nome), 24)
    botao(y, 464, h, '', forte === true ? VERDE : forte || FUNDO, BRANCO, acao)
    texto(y + h / 2 - 48, 54, letra(n, 42, 420), n, forte ? 0x000000 : BRANCO).setEnable(false)
    texto(y + h / 2 + 8, 36, letra(tr(resumoTxt), 27, 420), resumoTxt, forte ? 0x000000 : CINZA).setEnable(false)
    return
  }
  const h = alt || 84
  botao(y, 360, h, '', forte === true ? VERDE : forte || FUNDO, BRANCO, acao)
  // o texto fica por cima do botão e deixa o toque passar
  texto(y + h / 2 - 33, 36, h < 84 ? 24 : 26, cabe(nome, 22), forte ? 0x000000 : BRANCO).setEnable(false)
  texto(y + h / 2 + 1, 28, 18, resumoTxt, forte ? 0x000000 : CINZA).setEnable(false)
}
const titulo = (txt) => (Q ? texto(-24, 56, 40, txt, VERDE) : txt === 'MEUS TREINOS' ? texto(50, 38, 26, txt, VERDE, { x: px(100), w: px(280) }) : texto(58, 40, 28, txt, VERDE))
/** Botões de baixo: só VOLTAR, ou VOLTAR e mais um. */
function rodape(y, txt, acao) {
  const voltar = ir('inicio')
  if (Q) {
    if (!txt) return botao(424, 280, 70, 'VOLTAR', BOTAO, BRANCO, voltar, undefined, 32)
    botao(424, 208, 70, 'VOLTAR', BOTAO, BRANCO, voltar, 26, 30)
    return botao(424, 208, 70, txt, BOTAO, BRANCO, acao, 246, 30)
  }
  if (!txt) return botao(y, 140, 48, 'VOLTAR', BOTAO, BRANCO, voltar, undefined, 20)
  botao(y, 120, 48, 'VOLTAR', BOTAO, BRANCO, voltar, 114, 20)
  botao(y, 120, 48, txt, BOTAO, BRANCO, acao, 246, 20)
}
const linhaY = (i, y0, passo) => (Q ? 42 + i * 125 : y0 + i * passo)
function telaInicio() {
  titulo('FLOWRITMO')
  const tres = dados.d !== null
  const falta = envio() === 'falta'
  const quantas = 2 + (tres ? 1 : 0) + (falta ? 1 : 0)
  const alt = Q ? { 2: 210, 3: 142, 4: 104 }[quantas] : quantas === 4 ? 70 : 84
  let vez = 0
  const onde = () => (Q ? 40 + vez++ * (alt + (quantas === 4 ? 8 : 10)) : quantas === 4 ? 104 + vez++ * 75 : 112 + vez++ * 94)
  const n = nuvem.planos ? nuvem.planos.length : 0
  // treino que ficou só no relógio
  if (falta) linha(onde(), 'Enviar treino feito', 'aponte a câmera do iPhone', LARANJA, abrirCamera, alt)
  linha(onde(), 'Meus treinos', !nuvem.ligado ? 'montados no iPhone' : n ? n + (n === 1 ? ' treino' : ' treinos') + ' do iPhone' : 'monte no iPhone', !falta, abrirMeus, alt)
  // sem distância (treino de academia, por exemplo) não tem como contar os metros dos tiros
  if (tres) linha(onde(), 'Tiros', '6 × 400 m ou 5 × 1 km', false, ir('tiros'), alt)
  linha(onde(), PROVA, LOJA ? 'completa, meia ou estações' : 'completo, meio ou estações', false, ir('hyrox'), alt)
  // só no teste: o que o relógio diz da própria tela
  if (Q && !LOJA) texto(494, 26, 18, 'tela ' + informada + ' · ' + pxDoRelogio(480), CINZA)
}
function telaTiros() {
  titulo('TIROS')
  const lista = LOJA ? [PLANOS[1], PLANOS[2]] : [PLANOS[1], PLANOS[2], PLANOS[0]]
  lista.forEach((p, i) => linha(linhaY(i, 106, 90), p.nome, p.resumo, i === 0, () => contar(p.nome, () => comecar(p))))
  rodape(382)
}

// ---- Meus treinos: ligar o relógio à conta e baixar o que foi montado no iPhone

const guardarNuvem = () => tentar(() => localStorage.setItem(NUVEM, JSON.stringify(nuvem)))
const fila = () => tentar(() => JSON.parse(ler(FILA))) || []
// Os tempos saem pelo app Zepp; quando ele não responde, a tela final oferece a câmera do iPhone (QR Code).
let naFila = 0 // ainda não confirmados pelo servidor
let aLer = [] // desses, os que ainda não foram mostrados para a câmera
let falhou = false // a última conversa com o servidor não deu certo
let pedidoEm = 0
let camera = null // resultado que está no QR Code
function contarFila() {
  const f = nuvem.ligado ? fila() : []
  naFila = f.length
  aLer = f.filter((x) => !x.cam)
  // chegou pelo Zepp enquanto o QR Code estava na tela
  if (camera && !aLer.some((x) => x.id === camera.id)) {
    camera = null
    acender(false)
  }
}
/** null (relógio não ligado à conta), 'ok', 'indo' ou 'falta' */
const envio = () => (!nuvem.ligado ? null : !aLer.length ? 'ok' : falhou || Date.now() - pedidoEm > 8000 ? 'falta' : 'indo')
const COR_ENVIO = { ok: VERDE, indo: CINZA, falta: LARANJA }
function abrirCamera() {
  camera = aLer[aLer.length - 1] || null
  if (camera) acender(true)
  mostrar()
}
function fecharCamera(leu) {
  if (leu) {
    // continua na fila: se o Zepp voltar, chega de novo pelo mesmo número e não duplica
    tentar(() => localStorage.setItem(FILA, JSON.stringify(fila().map((x) => (x.id === camera.id ? Object.assign({}, x, { cam: 1 }) : x)))))
    contarFila()
    if (aLer.length) return abrirCamera()
  }
  camera = null
  acender(false)
  mostrar()
}
function telaCamera() {
  const nome = cabe(camera.r.n || PROVA, 24)
  const cabeca = aLer.length > 1 ? nome : 'Aponte a câmera'
  const codigo = SITE + codigoCamera(nuvem.chave, camera)
  const [x, y, lado, margem] = Q ? [32, 4, 416, 14] : [80, 72, 320, 12]
  if (Q) texto(-38, 40, letra(tr(cabeca), 30, 440), cabeca, VERDE)
  else texto(38, 32, letra(tr(cabeca), 20, 244), cabeca, VERDE, { x: px(90), w: px(300) })
  const deu = codigo.length <= MAIOR && tentar(() => {
    const w = createWidget(widget.QRCODE, { content: codigo, x: px(x + margem), y: px(y + Y + margem), w: px(lado - 2 * margem), h: px(lado - 2 * margem), bg_x: px(x), bg_y: px(y + Y), bg_w: px(lado), bg_h: px(lado), bg_radius: px(16) })
    if (w) ws.push(w)
    return !!w
  })
  if (!deu) texto(150, 160, Q ? 30 : 22, 'Não consegui montar\no código da câmera.\nAbra o app Zepp.', BRANCO, { text_style: text_style.WRAP })
  const voltar = () => fecharCamera(false)
  if (!deu) return botao(Q ? 428 : 392, Q ? 280 : 150, Q ? 62 : 46, 'VOLTAR', BOTAO, BRANCO, voltar, undefined, Q ? 28 : 19)
  botao(Q ? 428 : 398, Q ? 208 : 122, Q ? 62 : 44, 'VOLTAR', BOTAO, BRANCO, voltar, Q ? 26 : 112, Q ? 28 : 18)
  botao(Q ? 428 : 398, Q ? 208 : 122, Q ? 62 : 44, 'JÁ ENVIEI', VERDE, 0x000000, () => fecharCamera(true), 246, Q ? 28 : 18)
}
function abrirMeus() {
  menu = 'meus'
  pagina = 0
  aviso = ''
  proximoPedido = 0
  mostrar()
  falar()
}
function pedirServidor(corpo) {
  const headers = { 'Content-Type': 'application/json' }
  if (nuvem.chave) headers.Authorization = 'Bearer ' + nuvem.chave
  return eu.httpRequest({ method: 'POST', url: SERVIDOR, headers, body: JSON.stringify(corpo), timeout: 15000 }).then((r) => ({ status: r.status, j: typeof r.body === 'string' ? JSON.parse(r.body) : r.body || {} }))
}
/** Uma conversa por vez com o servidor: pega o código, espera ligar, baixa os treinos e entrega os resultados. */
function falar() {
  // conversa que ficou sem resposta (celular saiu de perto) não pode travar as próximas
  if ((pedindo && Date.now() - pedidoEm < 90000) || !eu) return
  const parear = !nuvem.chave
  if (parear && menu !== 'meus') return // só pede código quando a pessoa abre a tela
  pedindo = true
  pedidoEm = Date.now()
  const mandados = parear ? [] : fila()
  const acabou = (erro) => {
    pedindo = false
    falhou = !!erro
    contarFila()
    proximoPedido = Date.now() + (erro || nuvem.ligado ? 15000 : 5000)
    if (menu === 'meus') aviso = erro || ''
    if (!guia && !prova) tentar(mostrar)
  }
  const ok = tentar(() => {
    pedirServidor(parear ? { acao: 'parear' } : { acao: 'sincronizar', resultados: mandados, semPlanos: !!(guia || prova) }).then(
      ({ status, j }) => {
        tentar(() => {
          if (parear && j.chave) nuvem = { chave: j.chave, codigo: j.codigo, ligado: false, planos: [] }
          else if (status === 401) nuvem = {} // código venceu ou a conta foi desligada no iPhone
          else if (j.ligado) {
            nuvem.ligado = true
            nuvem.codigo = null
            if (!(guia || prova)) {
              const novos = lerPlanos(j.planos)
              if (JSON.stringify(novos) !== JSON.stringify(nuvem.planos)) versao++ // redesenha a lista
              nuvem.planos = novos
            }
            const foram = j.salvos || []
            // o que mudou enquanto a resposta vinha continua na fila
            const antes = {}
            mandados.forEach((x) => (antes[x.id] = JSON.stringify(x)))
            localStorage.setItem(FILA, JSON.stringify(fila().filter((x) => foram.indexOf(x.id) < 0 || antes[x.id] !== JSON.stringify(x))))
          }
          guardarNuvem()
        })
        acabou(status >= 400 && status !== 401 ? 'Servidor fora do ar' : '')
      },
      () => acabou('Sem internet no celular'),
    )
    return true
  })
  if (!ok) acabou('Sem internet no celular')
}
function mandarResultado(feito) {
  tentar(() => {
    if (!nuvem.ligado) return
    const r = prova ? resultadoProva(prova, etapasDe(prova)) : resultadoGuia(plano, guia)
    const id = String(inicioEpoca)
    const outros = fila().filter((x) => x.id !== id)
    if (r.l.length) outros.push({ id, inicio: inicioEpoca, fim: Date.now(), feito, r })
    localStorage.setItem(FILA, JSON.stringify(outros.slice(-8)))
    contarFila()
    falar()
  })
}
function telaMeus() {
  // lista antiga na tela e sem conseguir atualizar: avisa no lugar do título
  titulo(nuvem.ligado && aviso ? 'SEM ATUALIZAR' : 'MEUS TREINOS')
  const voltar = () => rodape(388)
  if (!nuvem.ligado) {
    if (nuvem.codigo) {
      texto(Q ? 40 : 92, Q ? 80 : 60, Q ? 27 : 21, 'No iPhone, abra Perfil e\nTreinos no Amazfit', CINZA, { text_style: text_style.WRAP })
      // dois blocos: a fonte dos números não tem espaço, e numa linha só o relógio cortava os últimos números
      const bloco = (x, n) => texto(Q ? 132 : 164, Q ? 170 : 130, Q ? 136 : 110, n, BRANCO, { x: px(x), w: px(Q ? 220 : 180), font: NUM })
      bloco(Q ? 14 : 54, nuvem.codigo.slice(0, 3))
      bloco(246, nuvem.codigo.slice(3))
      texto(Q ? 312 : 304, Q ? 90 : 60, Q ? 30 : 20, aviso || 'Digite este código lá.\nEsta tela muda sozinha.', aviso ? AZUL : CINZA, { text_style: text_style.WRAP })
    } else texto(Q ? 130 : 190, Q ? 180 : 90, Q ? 32 : 24, aviso ? aviso + '.\nDeixe o app Zepp aberto.' : 'Buscando o código…', aviso ? BRANCO : CINZA, { text_style: text_style.WRAP })
    return voltar()
  }
  const ps = nuvem.planos || []
  if (!ps.length && !aviso) {
    texto(Q ? 110 : 170, Q ? 220 : 120, Q ? 30 : 24, 'Relógio ligado!\nMonte um treino no iPhone,\nem Treinos, e volte aqui.', BRANCO, { text_style: text_style.WRAP })
    return voltar()
  }
  if (!ps.length) {
    texto(Q ? 130 : 190, Q ? 180 : 90, Q ? 32 : 24, aviso + '.\nDeixe o app Zepp aberto.', BRANCO, { text_style: text_style.WRAP })
    return voltar()
  }
  const paginas = Math.ceil(ps.length / 3)
  if (pagina >= paginas) pagina = 0
  ps.slice(pagina * 3, pagina * 3 + 3).forEach((p, i) => {
    // "Meio HYROX · Open masculino": a categoria desce para a segunda linha em vez de ser cortada
    const corte = Q && p.nome.length > 18 ? p.nome.indexOf(' · ') : -1
    linha(linhaY(i, 100, 92), corte > 0 ? p.nome.slice(0, corte) : p.nome, corte > 0 ? cabe(p.nome.slice(corte + 3), 20) + ' · ' + p.resumo.split(' · ').pop() : p.resumo, i === 0 && !pagina, () => comecarMeu(p))
  })
  if (paginas > 1) {
    rodape(388, 'MAIS ' + (pagina + 1) + '/' + paginas, () => {
      pagina = (pagina + 1) % paginas
      mostrar()
    })
  } else voltar()
}
function comecarMeu(p) {
  contar(p.nome, () => (p.temEstacao ? iniciarProva(provaDoPlano(p, dados.t, dados.d || 0)) : comecar(p)))
}
function telaHyrox() {
  const cat = categoria()
  const i = Math.max(0, DIVISOES.map((x) => x[0]).indexOf(cat))
  botao(Q ? -30 : 42, Q ? 350 : 250, Q ? 64 : 56, DIVISOES[i][1] + ' ›', BOTAO, VERDE, () => {
    tentar(() => localStorage.setItem(CATEGORIA, DIVISOES[(i + 1) % DIVISOES.length][0]))
    desenhada = ''
    mostrar()
  }, undefined, Q ? 30 : 21)
  FORMATOS.forEach((f, n) => linha(linhaY(n, 108, 90), LOJA ? f[1].replace('Meio HYROX', 'Meia prova') : f[1], f[2], n === 0, () => comecarProva(f[0])))
  if (ultima()) rodape(384, 'ÚLTIMO', ir('ultima'))
  else rodape(384)
}

function comecarProva(formato) {
  if (dados.t === null) return
  const f = FORMATOS.find((x) => x[0] === formato)
  contar(LOJA ? f[1].replace('Meio HYROX', 'Meia prova') : f[1], () => iniciarProva(novaProva(categoria(), formato, dados.t, dados.d || 0)))
}
function iniciarProva(p) {
  prova = p
  inicioEpoca = Date.now()
  mudouEm = 0
  pagina = 0
  acender(true)
  vibrar(VIBRATOR_SCENE_DURATION_LONG)
  guardar()
  mostrar()
}
function mudarProva(f) {
  f()
  const fim = terminou(prova)
  vibrar(fim ? VIBRATOR_SCENE_DURATION_LONG : VIBRATOR_SCENE_DURATION)
  if (fim) tentar(() => localStorage.setItem(ULTIMA, JSON.stringify(prova)))
  acender(!fim)
  guardar()
  mandarResultado(fim)
  mostrar()
}
// vale o tempo de quando o dedo encostou, não o de quando terminou de segurar
const seguir = (q) => mudarProva(() => {
  avancar(prova, q.t, q.d)
  mudouEm = Date.now()
})
const voltarEtapa = () => mudarProva(() => {
  desfazer(prova)
  mudouEm = 0
})
const podeDesfazer = () => prova.trechos.length > 0 && Date.now() - mudouEm < 12000

// ---- TERMINEI: só vale segurando 0,5 s, para um esbarrão não pular a etapa
const SEGURAR = 500
const TRAVA = 10000 // depois de trocar, o botão descansa: ninguém termina a próxima etapa sem querer
const travado = () => TRAVA - (Date.now() - mudouEm)
let dedo = null // { em, t, d, x, y, timer }: quando e com quanto tempo de prova o dedo encostou
let sente = false // o relógio avisa quando o dedo encosta e solta?
let primeiroToque = 0
function soltar() {
  if (!dedo) return
  clearInterval(dedo.timer)
  dedo = null
  tentar(() => ref.encherBotao(0))
}
function confirmar(q) {
  soltar()
  primeiroToque = 0
  seguir(q)
}
function botaoSegurar(y, larg, alt, txt, cor, escuro) {
  const x = (480 - larg) / 2
  if (travado() > 0) {
    botao(y, larg, alt, '', BOTAO, CINZA, () => {})
    texto(y + alt * 0.12, alt * 0.5, REDONDO ? 36 : letra(txt, 54, 430), txt, CINZA).setEnable(false)
    ref.trava = texto(y + alt * 0.6, Q ? 36 : 28, Q ? 28 : 21, '', CINZA)
    ref.trava.setEnable(false)
    return
  }
  const daqui = () => ({ em: Date.now(), t: dados.t, d: dados.d || 0 })
  const b = createWidget(widget.BUTTON, {
    x: px(x), y: px(y + Y), w: px(larg), h: px(alt), radius: px(alt / 2), text: '', text_size: px(24), color: cor, normal_color: cor, press_color: escuro,
    click_func: () => {
      // relógio que não avisa o dedo encostando: valem dois toques
      if (sente || dedo) return
      const agora = Date.now()
      if (agora - primeiroToque < 2500 && agora - primeiroToque > 150) return confirmar(daqui())
      primeiroToque = agora
      vibrar(VIBRATOR_SCENE_SHORT_STRONG)
      dica.setProperty(prop.TEXT, tr('toque de novo'))
    },
    longpress_func: () => {
      if (!sente && !dedo) confirmar(daqui())
    },
  })
  ws.push(b)
  const barra = createWidget(widget.FILL_RECT, { x: px(x), y: px(y + Y), w: px(alt), h: px(alt), radius: px(alt / 2), color: cor })
  barra.setEnable(false)
  ws.push(barra)
  const nome = texto(y + alt * 0.12, alt * 0.5, REDONDO ? 36 : letra(txt, 54, 430), txt, 0x000000)
  nome.setEnable(false)
  const dica = texto(y + alt * 0.6, Q ? 36 : 28, Q ? 28 : 21, 'segure para trocar', 0x000000)
  dica.setEnable(false)
  ref.encherBotao = (p) => {
    barra.setProperty(prop.MORE, { x: px(x), y: px(y + Y), w: px(alt + (larg - alt) * p), h: px(alt) })
    dica.setProperty(prop.TEXT, tr(p ? 'segure...' : 'segure para trocar'))
  }
  tentar(() => {
    b.addEventListener(event.CLICK_DOWN, (i) => {
      sente = true
      soltar()
      dedo = Object.assign(daqui(), { x: i && i.x, y: i && i.y })
      const q = dedo
      tentar(() => ref.encherBotao(0.02))
      q.timer = setInterval(() => {
        if (dedo !== q) return clearInterval(q.timer)
        const p = (Date.now() - q.em) / SEGURAR
        if (p >= 1) confirmar(q)
        else tentar(() => ref.encherBotao(p))
      }, 50)
    })
    b.addEventListener(event.CLICK_UP, soltar)
    b.addEventListener(event.MOVE_OUT, soltar)
    // dedo arrastando é troca de página, não é TERMINEI
    b.addEventListener(event.MOVE, (i) => {
      if (dedo && i && Math.max(Math.abs(i.x - dedo.x), Math.abs(i.y - dedo.y)) > px(50)) soltar()
    })
  })
}

function telaProva() {
  const es = etapasDe(prova)
  const n = prova.trechos.length
  const e = es[n]
  const corrida = e.chave === 'run'
  const cor = corrida ? VERDE : LARANJA
  trilho(cor)
  encher(n / es.length)
  texto(Q ? 4 : 38, 28, Q ? 25 : 21, n + 1 + '/' + es.length, CINZA, { x: px(150), w: px(180) })
  texto(Q ? 28 : 64, Q ? 58 : 46, Q ? letra(cabe(e.nome, 20), 52, 400) : e.nome.length > 14 ? 25 : 40, cabe(e.nome, 20), cor, Q ? {} : { x: px(70), w: px(340) })
  ref.detalhe = texto(Q ? 82 : 108, Q ? 42 : 32, Q ? letra(e.detalhe, 36, 420) : 26, e.detalhe, BRANCO, { x: px(30), w: px(420) })
  ref.grande = texto(Q ? 118 : 136, Q ? 138 : 98, Q ? 158 : 108, '', BRANCO, { font: NUM })
  // embaixo do tempo da etapa: total, metros (só na corrida) e batimento
  const comMetros = corrida && dados.d !== null
  const cols = comMetros ? ['total', 'metros', 'bpm'] : ['total', 'bpm']
  const y = Q ? 252 : 232
  const larg = Q ? (comMetros ? 150 : 215) : comMetros ? 130 : 170
  const hora = dados.t - prova.zeroT >= 3600
  const x0 = 240 - (larg * cols.length) / 2
  cols.forEach((c, i) => {
    ref[c] = texto(y, Q ? 50 : 42, hora && c === 'total' ? (Q ? (comMetros ? 35 : 48) : 32) : Q ? 48 : 38, '', BRANCO, { x: px(x0 + i * larg), w: px(larg) })
    texto(y + (Q ? 47 : 40), Q ? 30 : 24, Q ? 25 : 19, c === 'total' && !(Q && comMetros) ? 'tempo total' : c, CINZA, { x: px(x0 + i * larg), w: px(larg) })
  })
  const topo = Q ? 334 : 302
  const fundo = Q ? 448 : 398
  botaoSegurar(topo, REDONDO ? 336 : 460, fundo - topo, n + 1 < es.length ? 'TERMINEI' : 'FIM DA PROVA', cor, corrida ? 0x005214 : 0x5c2f05)
  if (podeDesfazer()) botao(fundo + 6, REDONDO ? 138 : 260, REDONDO ? 40 : 50, 'DESFAZER', BOTAO, BRANCO, voltarEtapa, undefined, REDONDO ? 17 : 29)
  else if (n + 1 < es.length) texto(fundo + 8, Q ? 40 : 30, Q ? 29 : 21, 'depois: ' + cabe(es[n + 1].nome.replace('Burpee Broad Jump', 'Burpee'), 16), CINZA, Q ? {} : { x: px(100), w: px(280) })
}
function atualizarProva() {
  if (ref.trava) ref.trava.setProperty(prop.TEXT, tr('libera em') + ' ' + Math.max(1, Math.ceil(travado() / 1000)) + ' s')
  ref.total.setProperty(prop.TEXT, cronometro(dados.t - prova.zeroT))
  ref.bpm.setProperty(prop.TEXT, String(dados.bpm))
  ref.grande.setProperty(prop.TEXT, cronometro(dados.t - prova.inicioT))
  if (ref.metros) ref.metros.setProperty(prop.TEXT, String(Math.max(0, Math.round(((dados.d || 0) - prova.inicioD) / 10) * 10)))
}
function telaProvaFim() {
  const r = somas(prova)
  trilho(VERDE)
  encher(1)
  const como = envio()
  const pedir = como === 'falta'
  if (Q && como) {
    const recado = { ok: 'Enviado! Encerre a corrida', indo: 'Enviando pro iPhone...', falta: 'Falta enviar os tempos' }[como]
    texto(0, 46, 38, 'Mandou bem!', VERDE)
    texto(44, 38, letra(recado, 29, 450), recado, COR_ENVIO[como], { x: px(10), w: px(460) })
  } else if (como) texto(56, 40, 26, { ok: 'Enviado!', indo: 'Enviando...', falta: 'Falta enviar' }[como], COR_ENVIO[como])
  else texto(Q ? 6 : 56, Q ? 54 : 40, Q ? 44 : 30, 'Mandou bem!', VERDE)
  texto(Q ? (como ? 80 : 58) : 92, Q ? (como ? 128 : 150) : 124, Q ? (como ? 144 : 158) : 124, cronometro(r.total), BRANCO, Q ? { font: NUM, x: px(4), w: px(472) } : { font: NUM })
  if (!r.corrida) texto(226, 40, Q ? 34 : 24, 'só nas estações', CINZA)
  else dois(Q ? 208 : 218, cronometro(r.corrida), 'corrida', cronometro(r.estacoes), 'estações')
  const verTempos = () => {
    vendo = prova
    pagina = 0
    mostrar()
  }
  const desfaz = podeDesfazer()
  if (pedir) {
    botao(Q ? 316 : 300, Q ? 440 : 284, Q ? 90 : 56, 'ENVIAR PRO IPHONE', LARANJA, 0x000000, abrirCamera, undefined, Q ? 38 : 22)
    botao(Q ? 416 : 364, Q ? 214 : 132, Q ? 70 : 44, 'VER TEMPOS', BOTAO, BRANCO, verTempos, Q ? 20 : 104, Q ? 27 : 16)
    return botao(Q ? 416 : 364, Q ? 214 : 132, Q ? 70 : 44, desfaz ? 'DESFAZER' : 'INÍCIO', BOTAO, BRANCO, desfaz ? voltarEtapa : sair, Q ? 246 : 244, Q ? 27 : 16)
  }
  botao(Q ? 316 : 302, Q ? 440 : 260, Q ? 92 : 60, 'VER TEMPOS', VERDE, 0x000000, verTempos, undefined, Q ? 42 : 24)
  if (desfaz) botao(Q ? 418 : 374, Q ? 300 : 170, Q ? 74 : 50, 'DESFAZER', BOTAO, BRANCO, voltarEtapa, undefined, Q ? 32 : 20)
  else botao(Q ? 418 : 374, Q ? 370 : 210, Q ? 74 : 50, 'OUTRO TREINO', BOTAO, BRANCO, sair, undefined, Q ? 32 : 20)
}
function telaTempos(p, fechar) {
  const es = etapasDe(p)
  const paginas = Math.ceil(p.trechos.length / 6)
  texto(Q ? -24 : 48, Q ? 54 : 34, Q ? 36 : 24, cronometro(somas(p).total) + (paginas > 1 ? '  ·  ' + (pagina + 1) + '/' + paginas : ''), VERDE, { x: px(60), w: px(360) })
  p.trechos.slice(pagina * 6, pagina * 6 + 6).forEach((x, i) => {
    const e = es[pagina * 6 + i]
    const y = Q ? 36 + i * 62 : 92 + i * 46
    const nome = cabe(e.nome, 18)
    const tempo = cronometro(x[0])
    texto(y, Q ? 54 : 40, Q ? letra(nome, 34, 325) : 22, nome, e.chave === 'run' ? CINZA : BRANCO, { x: px(Q ? 22 : 66), w: px(Q ? 325 : 240), align_h: align.LEFT })
    texto(y, Q ? 54 : 40, Q ? letra(tempo, 38, 126) : 24, tempo, BRANCO, { x: px(Q ? 334 : 306), w: px(Q ? 126 : 108), align_h: align.RIGHT })
  })
  const mais = pagina + 1 < paginas
  botao(Q ? 418 : 376, Q ? 340 : 160, Q ? 76 : 50, mais ? 'MAIS' : 'FECHAR', BOTAO, BRANCO, () => {
    if (mais) pagina++
    else {
      pagina = 0
      fechar()
    }
    mostrar()
  }, undefined, Q ? 34 : 20)
}
const curto = (e) => e.nome.toLowerCase().replace(/ de .*/, '')
// tempo desde que o treino do FLOWRITMO começou (não o da corrida do relógio)
const total = () => dados.t - (guia.zeroT === undefined ? guia.inicioT : guia.zeroT)
const totalLongo = () => total() >= 3600
function telaEtapa(e) {
  const tiro = e.tipo === 'tiro'
  const cor = tiro ? VERDE : AZUL
  trilho(cor)
  const nome = cabe(e.nome.toUpperCase(), 18)
  texto(Q ? 2 : 56, Q ? 48 : 36, Q ? letra(nome, 38, 420) : 27, nome, cor, Q ? {} : { x: px(90), w: px(300) })
  const botaoPular = () => botao(Q ? 404 : 382, Q ? 400 : 150, Q ? 88 : 52, e.metros || e.segundos ? 'PULAR' : 'TERMINEI', BOTAO, BRANCO, () => {
    avisar(pular(plano, guia, dados.t, dados.d || 0))
    mostrar()
  }, undefined, Q ? 42 : e.metros || e.segundos ? 24 : 21)
  if (e.pace) {
    // com pace alvo: ele é o maior número da tela, com o pace de agora do lado
    // em cima, o que falta da etapa e o tempo total do treino
    const em = Q ? [22, 212, 240, 212] : [62, 176, 242, 176]
    const esq = { x: px(em[0]), w: px(em[1]) }
    const dir = { x: px(em[2]), w: px(em[3]) }
    const [y1, h1, t1, th, y2, t2] = Q ? [44, 92, 98, 80, 134, 28] : [90, 74, 74, 54, 160, 21]
    ref.grande = texto(y1, h1, t1, '', BRANCO, Object.assign({ font: NUM }, esq))
    texto(y2, Q ? 36 : 28, t2, e.metros ? 'faltam (m)' : e.segundos ? 'faltam' : 'nesta etapa', CINZA, esq)
    ref.total = texto(y1, h1, totalLongo() ? th : t1, '', BRANCO, Object.assign({ font: NUM }, dir))
    texto(y2, Q ? 36 : 28, t2, 'tempo total', CINZA, dir)
    const alvo = ritmo(e.pace)
    const longo = alvo.length > 4 // 10:00 ou mais lento
    const [y3, h3, ta, tl, aa, al] = Q ? [170, 156, 150, 128, 110, 96] : [184, 130, 132, 104, 92, 76]
    texto(y3, h3, longo ? tl : ta, alvo, BRANCO, { x: px(Q ? 8 : 32), w: px(Q ? 262 : 236), font: NUM })
    const y4 = Q ? 322 : 308
    texto(y4, Q ? 38 : 32, Q ? 32 : 25, 'ALVO', BRANCO, { x: px(Q ? 39 : 50), w: px(200) })
    const tam = longo ? al : aa
    const caixa = { x: px(Q ? 266 : 272), y: px(y3 + Y), w: px(Q ? 212 : 176), h: px(h3), text_size: px(tam), font: NUM }
    ref.a = texto(y3, h3, tam, '', BRANCO, { x: caixa.x, w: caixa.w, font: NUM })
    ref.pintar = (c) => {
      if (c === ref.cor) return
      ref.cor = c
      ref.a.setProperty(prop.MORE, Object.assign({ text: dados.pace, color: c }, caixa))
    }
    texto(y4, Q ? 38 : 32, Q ? 32 : 25, 'AGORA', CINZA, { x: px(272), w: px(Q ? 200 : 158) })
    ref.b = texto(Q ? 360 : 344, Q ? 42 : 32, Q ? 34 : 24, '', BRANCO, { x: px(140), w: px(200) })
    return botaoPular()
  }
  // etapa livre pode passar de uma hora: número menor
  ref.grande = texto(Q ? 46 : 92, Q ? 184 : 154, Q && (e.metros || e.segundos) ? 216 : 156, '', BRANCO, { font: NUM })
  const pr = proximaEtapa(plano, guia)
  const seg = !pr ? 'Último trecho' : 'Próximo: ' + curto(pr) + (pr.metros ? ' · ' + distancia(pr.metros) : '')
  const legenda = tr(e.metros ? 'metros faltando' : seg)
  texto(Q ? 230 : 248, Q ? 42 : 36, Q ? letra(legenda, 32, 430) : 24, legenda, CINZA)
  const [cx, cl, cy, ch, ct, ctl, cd, cr] = Q ? [[12, 164, 316], 152, 282, 58, 48, 34, 54, 28] : [[48, 178, 308], 124, 294, 46, 36, 28, 44, 20]
  const col = (i, tam) => texto(cy, ch, tam, '', BRANCO, { x: px(cx[i]), w: px(cl) })
  const leg = (i, txt) => texto(cy + cd, Q ? 36 : 28, cr, txt, CINZA, { x: px(cx[i]), w: px(cl) })
  ref.a = col(0, ct)
  leg(0, 'pace')
  ref.total = col(1, totalLongo() ? ctl : ct)
  leg(1, 'total')
  ref.b = col(2, ct)
  leg(2, 'bpm')
  botaoPular()
}
function telaFim() {
  const r = resumo(plano, guia)
  acender(false)
  trilho(VERDE)
  encher(1)
  texto(Q ? 18 : 78, Q ? 64 : 50, Q ? 50 : 36, 'Treino feito!')
  dois(Q ? 100 : 150, km(r.metros), 'distância', r.pace ? ritmo(r.pace) : cronometro(r.tempo), r.pace ? 'pace dos tiros' : 'tempo')
  const como = envio()
  const recado = { ok: 'Enviado pro iPhone!\nPode encerrar a corrida.', indo: 'Enviando pro iPhone...\nEspere um instante.', falta: 'Os seus tempos ainda\nestão só no relógio.' }[como]
  const pedir = como === 'falta'
  texto(Q ? (pedir ? 200 : 214) : pedir ? 232 : 244, Q ? (pedir ? 84 : 96) : pedir ? 60 : 70, Q ? 28 : 21, recado || 'Encerre a corrida no relógio.\nEla vai pro app sozinha.', recado ? COR_ENVIO[como] : CINZA, { text_style: text_style.WRAP })
  if (pedir) {
    botao(Q ? 296 : 300, Q ? 440 : 284, Q ? 90 : 56, 'ENVIAR PRO IPHONE', LARANJA, 0x000000, abrirCamera, undefined, Q ? 38 : 22)
    return botao(Q ? 398 : 364, Q ? 370 : 210, Q ? 78 : 46, 'OUTRO TREINO', BOTAO, BRANCO, sair, undefined, Q ? 32 : 19)
  }
  if (plano.chave === 'teste1') texto(Q ? 322 : 318, Q ? 34 : 28, Q ? 24 : 17, 'teste: parou ' + teste.buraco + ' s · saiu ' + teste.saidas + '×', AZUL)
  botao(Q ? 384 : 360, Q ? 430 : 250, Q ? 96 : 56, 'OUTRO TREINO', BOTAO, BRANCO, sair, undefined, Q ? 38 : 24)
}

/** O que tem que estar na tela agora: [nome, função que desenha] */
function qualTela(e) {
  if (contagem) return ['contagem' + contagem.fim, telaContagem]
  if (camera) return ['camera' + camera.id + camera.r.l.length, telaCamera]
  if (prova) {
    if (vendo) return ['tempos' + pagina, () => telaTempos(vendo, () => (vendo = null))]
    const d = podeDesfazer() ? 'd' : ''
    return terminou(prova) ? ['provaFim' + d + envio(), telaProvaFim] : ['prova' + prova.trechos.length + d + (dados.t - prova.zeroT >= 3600) + (travado() > 0), telaProva]
  }
  if (guia) return e ? ['etapa' + guia.trechos.length + totalLongo(), () => telaEtapa(e)] : ['fim' + envio(), telaFim]
  if (dados.t === null) return ['espera', telaEspera]
  if (menu === 'tiros') return ['tiros', telaTiros]
  if (menu === 'meus') return ['meus' + pagina + aviso + (nuvem.codigo || '') + !!nuvem.ligado + versao, telaMeus]
  if (menu === 'hyrox') return ['hyrox', telaHyrox]
  if (menu === 'ultima') return ['ultima' + pagina, () => telaTempos(ultima(), () => (menu = 'hyrox'))]
  return ['inicio' + (dados.d === null) + versao + (envio() === 'falta'), telaInicio]
}
function telaEspera() {
  titulo('FLOWRITMO')
  texto(Q ? 150 : 190, Q ? 140 : 90, Q ? 40 : 26, 'Comece o treino\npara usar o guia', BRANCO, { text_style: text_style.WRAP })
}
function mostrar() {
  const e = guia ? etapaAtual(plano, guia) : null
  const [nome, desenhar] = qualTela(e)
  // não redesenha o botão embaixo do dedo
  if (nome !== desenhada && !dedo) {
    desenhada = nome
    limpar()
    desenhar()
  }
  if (contagem) return ref.conta.setProperty(prop.TEXT, String(Math.max(1, Math.ceil((contagem.fim - Date.now()) / 1000))))
  if (prova && !vendo && !terminou(prova)) atualizarProva()
  if (!e) return
  const f = falta(plano, guia, dados.t, dados.d)
  ref.grande.setProperty(prop.TEXT, e.metros ? String(Math.ceil(f / 10 - 0.001) * 10) : e.segundos ? relogio(f) : cronometro(dados.t - guia.inicioT))
  ref.total.setProperty(prop.TEXT, cronometro(total()))
  ref.a.setProperty(prop.TEXT, dados.pace)
  if (ref.pintar) ref.pintar({ lento: LARANJA, rapido: AZUL, certo: VERDE }[compararPace(dados.pace, e.pace)] || BRANCO)
  ref.b.setProperty(prop.TEXT, dados.bpm + (e.pace ? ' bpm' : ''))
  encher(parte(plano, guia, dados.t, dados.d))
}

const emAndamento = () => !!contagem || (guia && !!etapaAtual(plano, guia)) || (prova && !terminou(prova))
let primeira = true
let espera = 0
function volta() {
  medir()
  // com a tela aberta: confere se já ligou e se chegou treino novo; em treino, só entrega o que ficou na fila
  if (Date.now() > proximoPedido && ((menu === 'meus' && !guia && !prova && !contagem) || naFila)) falar()
  // a distância pode chegar um pouco depois do tempo (ou não existir, em treino de academia)
  if (primeira && dados.t !== null && (dados.d !== null || ++espera > 6)) {
    primeira = false
    recuperar()
    if (emAndamento()) acender(true)
  }
  contando()
  // novo treino no relógio: o cronômetro voltou para trás
  if (prova && dados.t < prova.inicioT - 5) sair()
  if (guia && etapaAtual(plano, guia)) {
    const agora = Date.now()
    if (teste.ultimo) teste.buraco = Math.max(teste.buraco, Math.round((agora - teste.ultimo) / 1000))
    teste.ultimo = agora
    // novo treino no relógio: o cronômetro voltou para trás
    if (dados.t < guia.antT - 5) sair()
    else {
      const a = andar(plano, guia, dados.t, dados.d)
      if (a) avisar(a)
      else avisarRitmo()
    }
  }
  mostrar()
}

function ligar() {
  if (relogioId === null) relogioId = setInterval(voltaSegura, 500)
}
function desligar() {
  if (relogioId !== null) clearInterval(relogioId)
  relogioId = null
}
function voltaSegura() {
  try {
    volta()
  } catch (e) {
    telaErro('tela', e)
  }
}
const bater = () => {
  const b = coracao.getCurrent()
  dados.bpm = b > 0 ? b : '--'
}

const opcoes = {
  build() {
    eu = this
    nuvem = tentar(() => JSON.parse(ler(NUVEM))) || {}
    contarFila()
    if (nuvem.ligado) falar() // já deixa os treinos do iPhone prontos
    tentar(() => {
      coracao = new HeartRate()
      const u = coracao.getLast()
      if (u > 0) dados.bpm = u
      coracao.onCurrentChange(bater)
    })
    voltaSegura()
    ligar()
  },
  onResume() {
    if (emAndamento()) acender(true)
    voltaSegura()
    ligar()
  },
  onPause() {
    soltar()
    teste.saidas++
    if (guia || prova) guardar()
  },
  onDestroy() {
    soltar()
    parar()
    desligar()
    if (!contagem && emAndamento()) guardar()
    else esquecer()
    tentar(() => coracao.offCurrentChange(bater))
    acender(false)
  },
}

/** Escreve o erro na tela (letra do próprio relógio), para nunca ficar só uma página preta. */
function telaErro(onde, e) {
  console.log('flowritmo', onde, String(e))
  tentar(() => {
    limpar()
    desenhada = ''
    ws.push(createWidget(widget.TEXT, { x: 30, y: 130, w: tela.width - 60, h: 250, text: 'FLOWRITMO\n' + onde + ': ' + String((e && e.message) || e).slice(0, 140), text_size: 24, color: BRANCO, align_h: align.CENTER_H, align_v: align.CENTER_V, text_style: text_style.WRAP }))
  })
}
/** Usa a página com internet; se ela não abrir neste relógio, segue sem internet (Tiros e prova continuam funcionando). */
function protegida() {
  let base = null
  let original = null
  let semRede = null
  try {
    base = BasePage(Object.assign({}, opcoes))
    original = Object.assign({}, base)
  } catch (e) {
    semRede = e
  }
  const chamar = (nome) =>
    function (...a) {
      if (!semRede) {
        try {
          return original[nome] && original[nome].apply(this, a)
        } catch (e) {
          semRede = e
          console.log('flowritmo rede', nome, String(e))
          if (nome === 'onInit') return
        }
      }
      try {
        return opcoes[nome] && opcoes[nome].apply(this, a)
      } catch (e) {
        telaErro(nome, e)
      }
    }
  const saida = base || Object.assign({}, opcoes)
  ;['onInit', 'build', 'onResume', 'onPause', 'onDestroy'].forEach((n) => (saida[n] = chamar(n)))
  return saida
}
DataWidget(protegida())

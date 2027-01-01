// O app é escrito em português. Em relógio de outro idioma, cada texto passa por aqui e sai em inglês.
const EN = {
  'Comece o treino\npara usar o guia': 'Start the workout\nto use the guide',
  Tiros: 'Intervals', TIROS: 'INTERVALS', '6 × 400 m ou 5 × 1 km': '6 × 400 m or 5 × 1 km', 'aquece e solta incluídos': 'warm-up + cool-down',
  'Tiros 6 × 400 m': 'Intervals 6 × 400 m', 'Tiros 5 × 1 km': 'Intervals 5 × 1 km', 'Teste rápido': 'Quick test', '3 × 100 m, descanso 30 s': '3 × 100 m, rest 30 s',
  'Prova híbrida': 'Hybrid race', 'completa, meia ou estações': 'full, half or stations', 'completo, meio ou estações': 'full, half or stations',
  'Open masculino ›': "Men's Open ›", 'Open feminino ›': "Women's Open ›", 'Pro masculino ›': "Men's Pro ›", 'Pro feminino ›': "Women's Pro ›",
  'Prova completa': 'Full race', '8 × 1 km + 8 estações': '8 × 1 km + 8 stations', 'Meia prova': 'Half race', 'Meio HYROX': 'Half HYROX', '8 × 500 m + metade': '8 × 500 m + half', 'Só as estações': 'Stations only', 'as 8, sem corrida': 'all 8, no running',
  VOLTAR: 'BACK', ÚLTIMO: 'LAST', TERMINEI: 'DONE', 'libera em': 'unlocks in', 'segure para trocar': 'hold to switch', 'segure...': 'hold...', 'toque de novo': 'tap again', metros: 'meters', 'FIM DA PROVA': 'FINISH', DESFAZER: 'UNDO', PULAR: 'SKIP', FECHAR: 'CLOSE', MAIS: 'MORE', 'VER TEMPOS': 'SEE SPLITS', 'OUTRO TREINO': 'NEW WORKOUT',
  'Mandou bem!': 'Well done!', corrida: 'running', estações: 'stations', 'só nas estações': 'stations only', Remo: 'Row',
  AQUECE: 'WARM UP', RECUPERA: 'RECOVER', SOLTA: 'COOL DOWN', 'metros faltando': 'meters left', 'faltam (m)': 'meters left', faltam: 'left', 'nesta etapa': 'this step', 'tempo total': 'total time', ALVO: 'TARGET', AGORA: 'NOW', 'PREPARE-SE': 'GET READY', 'COMEÇAR JÁ': 'START NOW', CANCELAR: 'CANCEL', 'Último trecho': 'Last step',
  'Treino feito!': 'Workout done!', distância: 'distance', tempo: 'time', 'pace dos tiros': 'interval pace', 'Encerre a corrida no relógio.\nEla vai pro app sozinha.': 'Now finish the run\non your watch.',
  'Meus treinos': 'My workouts', 'MEUS TREINOS': 'MY WORKOUTS', 'montados no iPhone': 'built on iPhone', 'monte no iPhone': 'build on iPhone', 'Buscando o código…': 'Getting the code…',
  'No iPhone, abra Perfil e\nTreinos no Amazfit': 'On iPhone, open Perfil and\nTreinos no Amazfit', 'SEM ATUALIZAR': 'NOT UPDATED',
  'Enviado! Encerre a corrida': 'Sent! Now finish the run', 'Enviando pro iPhone...': 'Sending to iPhone...', 'Falta enviar os tempos': 'Splits not sent yet', 'Falta enviar': 'Not sent yet', 'Enviado!': 'Sent!', 'Enviando...': 'Sending...', 'ENVIAR PRO IPHONE': 'SEND TO IPHONE', 'JÁ ENVIEI': 'DONE',
  'Aponte a câmera': 'Point the camera', 'Enviar treino feito': 'Send workout', 'aponte a câmera do iPhone': 'with the iPhone camera', 'Não consegui montar\no código da câmera.\nAbra o app Zepp.': 'Could not make the\ncamera code.\nOpen the Zepp app.', INÍCIO: 'HOME',
  'Enviado pro iPhone!\nPode encerrar a corrida.': 'Sent to iPhone!\nNow finish the run.', 'Enviando pro iPhone...\nEspere um instante.': 'Sending to iPhone...\nHold on a moment.', 'Os seus tempos ainda\nestão só no relógio.': 'Your splits are\nstill on the watch.',
  'Digite este código lá.\nEsta tela muda sozinha.': 'Enter this code there.\nThis screen updates itself.',
  'Relógio ligado!\nMonte um treino no iPhone,\nem Treinos, e volte aqui.': 'Watch linked!\nBuild a workout on iPhone\nand come back.', 'Sem internet no celular': 'No internet on phone', 'Servidor fora do ar': 'Server unavailable',
}
const REGRAS = [
  [/^TIRO (\d+) DE (\d+)$/, 'INTERVAL $1 OF $2'],
  [/^Corrida (\d+)$/, 'Run $1'],
  [/^depois: Corrida (\d+)$/, 'next: Run $1'],
  [/^depois: Remo$/, 'next: Row'],
  [/^depois: /, 'next: '],
  [/^Próximo: tiro (\d+)/, 'Next: interval $1'],
  [/^Próximo: recupera/, 'Next: recover'],
  [/^Próximo: solta/, 'Next: cool down'],
  [/^Próximo: /, 'Next: '],
  [/^alvo /, 'target '],
  [/ · fez /, ' · done '],
  [/^MAIS (\d)/, 'MORE $1'],
  [/^(\d+) treinos? do iPhone$/, '$1 from iPhone'],
  [/^(\d+) etapas?/, '$1 steps'],
  [/\.\nDeixe o app Zepp aberto\.$/, '.\nKeep the Zepp app open.'],
  [/^(\d+),(\d) km$/, '$1.$2 km'],
]
// códigos do Zepp OS: 15 = português de Portugal, 20 = português do Brasil
export const ehPortugues = (codigo) => codigo === 15 || codigo === 20
export function ingles(t) {
  if (EN[t] !== undefined) return EN[t]
  return REGRAS.reduce((s, [de, para]) => s.replace(de, para), t)
}

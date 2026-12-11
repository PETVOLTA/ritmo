// Voz do FLOWRITMO (avisos por km, treino guiado, contagem 3-2-1).
// Para falar com a TELA BLOQUEADA o iOS exige uma sessão de áudio de reprodução ("playback").
// Sem ela, a voz fica muda em segundo plano — foi o que a Apple apontou na revisão (2.5.4).
// A música do usuário (Spotify etc.) só abaixa enquanto a voz fala e volta ao normal depois.
import { setAudioModeAsync, setIsAudioActiveAsync } from 'expo-audio';
import * as Speech from 'expo-speech';

let modeSet = false;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;

/** Prepara o áudio para tocar em segundo plano (chamar ao iniciar a gravação). */
export async function prepareVoice() {
  try {
    await setAudioModeAsync({
      playsInSilentMode: true, // fala mesmo com a chave de silencioso
      shouldPlayInBackground: true, // fala com a tela bloqueada / app em segundo plano
      interruptionMode: 'duckOthers', // abaixa a música só enquanto fala
      allowsRecording: false,
    });
    modeSet = true;
  } catch {
    // sem áudio configurado: a voz ainda funciona com o app aberto
  }
}

function release() {
  if (releaseTimer) clearTimeout(releaseTimer);
  // pequena folga para não cortar o fim da frase; depois devolve o volume da música
  releaseTimer = setTimeout(() => {
    releaseTimer = null;
    Speech.isSpeakingAsync()
      .then((busy) => (busy ? undefined : setIsAudioActiveAsync(false)))
      .catch(() => {});
  }, 400);
}

/** Fala um texto em português, também com a tela bloqueada. */
export async function say(text: string, rate = 1.0) {
  if (!modeSet) await prepareVoice();
  if (releaseTimer) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  try {
    await setIsAudioActiveAsync(true);
  } catch {
    // segue mesmo assim
  }
  Speech.stop();
  Speech.speak(text, { language: 'pt-BR', rate, onDone: release, onStopped: release, onError: release });
}

export function stopVoice() {
  Speech.stop();
  release();
}

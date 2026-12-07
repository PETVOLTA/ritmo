// Treino na tela bloqueada e na ilha do iPhone (Live Activity).
// O widget nativo (ios-widget/*.swift) lê: title = etapa, subtitle = "v1|l1|v2|l2|v3|l3|rodapé",
// progress = barra de evolução, e a data = início do cronômetro (conta sozinho na tela bloqueada).
type Mod = {
  startActivity: (s: object, c?: object) => string | void;
  updateActivity: (id: string, s: object) => void;
  stopActivity: (id: string, s: object) => void;
};
let mod: Mod | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mod = require('expo-live-activity') as Mod;
} catch {
  mod = null; // Expo Go / build sem o widget
}

export type LiveData = {
  title: string;
  metrics: [string, string][]; // até 3 pares [valor, legenda]
  footer: string;
  progress: number | null;
  timerFrom: number | null; // ms: o relógio da tela bloqueada conta a partir daqui (null = pausado)
};

let id: string | null = null;
let lastSent = 0;
let lastTitle = '';

function toState(d: LiveData) {
  const m = [...d.metrics, ['', ''], ['', ''], ['', '']].slice(0, 3);
  return {
    title: d.title,
    subtitle: [...m.flat(), d.footer].map((x) => x.replace(/\|/g, '/')).join('|'),
    // o módulo nativo aceita os dois juntos: barra (progress) e relógio (date)
    progressBar: {
      ...(d.progress != null ? { progress: Math.max(0, Math.min(1, d.progress)) } : {}),
      ...(d.timerFrom ? { date: d.timerFrom } : {}),
    },
  };
}

export function liveStart(d: LiveData) {
  if (!mod) return;
  try {
    liveStop();
    const res = mod.startActivity(toState(d), {
      backgroundColor: '#080808',
      titleColor: '#FFFFFF',
      subtitleColor: '#A6A8AD',
      progressViewTint: '#00F52A',
      progressViewLabelColor: '#FFFFFF',
      deepLinkUrl: '/record',
      timerType: 'digital',
    });
    id = typeof res === 'string' ? res : null;
    lastSent = Date.now();
    lastTitle = d.title;
  } catch {
    id = null;
  }
}

/** Atualiza no máximo a cada 4 s (ou na hora, quando muda a etapa). */
export function liveUpdate(d: LiveData, force = false) {
  if (!mod || !id) return;
  const now = Date.now();
  if (!force && d.title === lastTitle && now - lastSent < 4000) return;
  try {
    mod.updateActivity(id, toState(d));
    lastSent = now;
    lastTitle = d.title;
  } catch {
    // ignora: o iOS pode ter encerrado a atividade
  }
}

export function liveStop(d?: LiveData) {
  if (!mod || !id) return;
  try {
    mod.stopActivity(id, toState(d ?? { title: 'Treino salvo', metrics: [], footer: 'FLOWRITMO', progress: 1, timerFrom: null }));
  } catch {
    // ignora
  }
  id = null;
}

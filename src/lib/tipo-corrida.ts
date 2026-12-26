// Que corrida foi essa? Linear (ritmo constante), zona leve ou tiros. Funções puras (tests/tipo-corrida.test.ts).
import { haversine, maxPlausibleSpeed } from './geo';
import type { ActivityType, TrackPoint } from './types';

export type TipoCorrida = 'linear' | 'leve' | 'tiros';
export const TIPOS: Record<TipoCorrida, { nome: string; curto: string; dica: string; cor: string }> = {
  linear: { nome: 'Corrida linear', curto: 'Linear', dica: 'Ritmo parecido do começo ao fim', cor: '#FFB020' },
  leve: { nome: 'Zona leve', curto: 'Zona leve', dica: 'Esforço baixo, dá para conversar', cor: '#5C9DFF' },
  tiros: { nome: 'Treino de tiros', curto: 'Tiros', dica: 'Trechos fortes com descanso no meio', cor: '#FF6B81' },
};

type Lap = { kind: string; startDist: number; endDist: number; time: number };
export type EntradaTipo = {
  type: ActivityType;
  track: TrackPoint[];
  hr?: [number, number][];
  maxHr?: number;
  /** ritmo de limiar da pessoa (s/km), dos melhores tempos dela */
  limiar?: number | null;
  laps?: Lap[] | null;
};
export type Analise = {
  tipo: TipoCorrida;
  /** por que o app achou isso, em uma frase */
  motivo: string;
  tiros: number;
  /** velocidade em pedaços iguais de tempo, para o desenho (forte = tiro) */
  barras: { v: number; forte: boolean }[];
};

const BIN = 5; // s
/** Velocidade (m/s) a cada 5 s de treino, sem os trechos em pausa, suavizada em ~15 s. */
export function velocidades(track: TrackPoint[], type: ActivityType, de = 0, ate = Infinity): number[] {
  const soma: number[] = [];
  const vmax = maxPlausibleSpeed(type);
  let t = 0;
  let d = 0;
  for (let i = 1; i < track.length; i++) {
    const p = track[i - 1];
    const q = track[i];
    if (p[5] !== q[5]) continue;
    const dt = (q[0] - p[0]) / 1000;
    if (dt <= 0 || dt > 60) continue;
    let m = haversine(p[1], p[2], q[1], q[2]);
    if (m / dt > vmax) m = 0;
    d += m;
    if (d < de || d > ate) continue;
    // espalha o trecho pelos pedaços de 5 s que ele atravessa
    let resta = dt;
    while (resta > 1e-6) {
      const b = Math.floor(t / BIN + 1e-9);
      const cabe = Math.min(resta, (b + 1) * BIN - t);
      soma[b] = (soma[b] ?? 0) + (m * cabe) / dt;
      t += cabe;
      resta -= cabe;
    }
  }
  const v = Array.from({ length: Math.floor(t / BIN) }, (_, i) => (soma[i] ?? 0) / BIN);
  return v.map((_, i) => {
    const j = v.slice(Math.max(0, i - 1), i + 2);
    return j.reduce((a, b) => a + b, 0) / j.length;
  });
}

const media = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
const variacao = (l: number[]) => {
  const m = media(l);
  return m ? Math.sqrt(media(l.map((x) => (x - m) ** 2))) / m : 0;
};

/** Separa forte de leve pela velocidade que melhor divide os dois grupos. null = não há dois grupos claros. */
function corteForteLeve(v: number[]): number | null {
  const l = [...v].sort((a, b) => a - b);
  let melhor = 0;
  let corte: number | null = null;
  for (let i = Math.floor(l.length * 0.08); i < l.length * 0.92; i++) {
    const a = media(l.slice(0, i));
    const b = media(l.slice(i));
    const s = i * (l.length - i) * (b - a) ** 2;
    if (s > melhor) {
      melhor = s;
      corte = (l[i - 1] + l[i]) / 2;
    }
  }
  return corte;
}

/** Procura tiros: pelo menos 3 trechos fortes, bem mais rápidos que o intervalo, com duração parecida. */
export function acharTiros(v: number[]): { n: number; forte: boolean[] } {
  const nada = { n: 0, forte: v.map(() => false) };
  if (v.length < 40) return nada;
  const corte = corteForteLeve(v);
  if (corte == null) return nada;
  const forte = v.map((x) => x >= corte);
  // buraquinhos e piscadas de até 10 s não contam
  const limpar = (alvo: boolean, max: number) => {
    let i = 0;
    while (i < forte.length) {
      let j = i;
      while (j < forte.length && forte[j] === forte[i]) j++;
      if (forte[i] === alvo && j - i <= max && i > 0 && j < forte.length) for (let k = i; k < j; k++) forte[k] = !alvo;
      i = j;
    }
  };
  limpar(false, 2);
  limpar(true, 2);
  const blocos: { a: number; b: number; f: boolean }[] = [];
  forte.forEach((f, i) => {
    const u = blocos[blocos.length - 1];
    if (u && u.f === f) u.b = i + 1;
    else blocos.push({ a: i, b: i + 1, f });
  });
  let fortes = blocos.filter((b) => b.f);
  if (fortes.length < 3) return nada;
  const metros = (b: { a: number; b: number }) => v.slice(b.a, b.b).reduce((s, x) => s + x * BIN, 0);
  const meio = [...fortes].map(metros).sort((a, b) => a - b)[Math.floor(fortes.length / 2)];
  // aquecimento ou volta para casa colados na ponta (quando o descanso é parado) não são tiro
  const ponta = (b: { a: number; b: number } | undefined) => !!b && metros(b) > meio * 1.5;
  if (ponta(fortes[0])) fortes = fortes.slice(1);
  if (ponta(fortes[fortes.length - 1])) fortes = fortes.slice(0, -1);
  if (fortes.length < 3) return nada;
  const marca = v.map((_, i) => fortes.some((b) => i >= b.a && i < b.b));
  const a0 = fortes[0].a;
  const b0 = fortes[fortes.length - 1].b;
  const dentro = v.slice(a0, b0);
  const vf = media(dentro.filter((_, i) => marca[a0 + i]));
  const vl = media(dentro.filter((_, i) => !marca[a0 + i]));
  // semáforo também alterna rápido e parado, mas cada trecho sai de um tamanho; tiro se repete igual
  const parado = vl < 0.8;
  const folga = parado ? 0.15 : 0.25;
  const iguais = fortes.filter((b) => Math.abs(metros(b) - meio) <= meio * folga).length;
  // o descanso também se repete (quase) igual
  const vaos = fortes.slice(1).map((b, i) => b.a - fortes[i].b);
  const vaoMeio = [...vaos].sort((a, b) => a - b)[Math.floor(vaos.length / 2)];
  const pausas = vaos.filter((x) => Math.abs(x - vaoMeio) <= Math.max(3, vaoMeio * 0.35)).length >= vaos.length * 0.7;
  const maior = Math.max(...fortes.map((b) => (b.b - b.a) * BIN));
  const tempoForte = marca.filter(Boolean).length / v.length;
  const ok = maior <= 12 * 60 && tempoForte >= 0.08 && vf / Math.max(vl, 0.3) >= 1.28 && iguais >= (parado ? 4 : 3) && iguais >= fortes.length * 0.7 && pausas;
  return ok ? { n: fortes.length, forte: marca } : nada;
}

const kmTxt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** null = não dá para dizer (sem GPS, curta demais, HYROX ou não é corrida). */
export function analisarCorrida(e: EntradaTipo): Analise | null {
  if (e.type !== 'run' && e.type !== 'treadmill') return null;
  const laps = e.laps ?? [];
  if (laps.some((l) => l.kind === 'station')) return null;
  const guiados = laps.filter((l) => l.kind === 'work').length;
  // esteira não tem GPS: só dá para saber se foi um treino guiado
  if (e.type === 'treadmill') return guiados >= 2 ? { tipo: 'tiros', tiros: guiados, motivo: `${guiados} tiros guiados na esteira`, barras: [] } : null;
  // aquecimento e desaquecimento guiados ficam de fora da análise
  const meio = laps.filter((l) => l.kind !== 'warmup' && l.kind !== 'cooldown');
  const recorta = meio.length > 0 && meio.length < laps.length;
  const v = velocidades(e.track, e.type, recorta ? meio[0].startDist : 0, recorta ? meio[meio.length - 1].endDist : Infinity);
  const dist = v.reduce((s, x) => s + x * BIN, 0);
  if (guiados < 2 && (v.length * BIN < 300 || dist < 800)) return null;

  const t = acharTiros(v);
  const barras = (forte: boolean[]) => {
    const n = Math.min(44, v.length);
    return Array.from({ length: n }, (_, i) => {
      const a = Math.floor((i * v.length) / n);
      const b = Math.max(a + 1, Math.floor(((i + 1) * v.length) / n));
      return { v: media(v.slice(a, b)), forte: forte.slice(a, b).filter(Boolean).length * 2 > b - a };
    });
  };
  if (guiados >= 2 || t.n >= 3) {
    const n = guiados >= 2 ? guiados : t.n;
    return { tipo: 'tiros', tiros: n, motivo: `${n} tiros fortes com trechos leves no meio`, barras: barras(t.forte) };
  }

  const semForte = v.map(() => false);
  const andando = v.filter((x) => x > 0.8);
  const pace = andando.length ? 1000 / media(andando) : 0;
  const hr = (e.hr ?? []).filter(([, b]) => b > 40);
  if (hr.length >= 20 && e.maxHr) {
    const m = media(hr.map(([, b]) => b));
    const pct = m / e.maxHr;
    if (pct <= 0.76) return { tipo: 'leve', tiros: 0, motivo: `Esforço baixo: FC média de ${Math.round(m)}, ${Math.round(pct * 100)}% da sua máxima`, barras: barras(semForte) };
  } else if (e.limiar && pace >= e.limiar * 1.2) {
    return { tipo: 'leve', tiros: 0, motivo: `Ritmo leve para você: ${kmTxt(pace)} /km`, barras: barras(semForte) };
  }
  const vr = variacao(andando);
  return { tipo: 'linear', tiros: 0, motivo: vr < 0.12 ? 'Ritmo constante do começo ao fim' : 'Ritmo contínuo, sem tiros', barras: barras(semForte) };
}

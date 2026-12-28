// Cross (For Time, AMRAP, EMOM, Tabata) e o treino inteiro do box com tempo total.
// Funções puras, testadas em tests/cross.test.ts. O relógio faz as mesmas contas em ios-watch/Cross.swift.

export type FormatoCross = 'fortime' | 'amrap' | 'emom' | 'tabata';
export const FORMATOS_CROSS: { key: FormatoCross; label: string; desc: string }[] = [
  { key: 'fortime', label: 'For Time', desc: 'termine no menor tempo' },
  { key: 'amrap', label: 'AMRAP', desc: 'o máximo de rounds no tempo' },
  { key: 'emom', label: 'EMOM', desc: 'um bloco a cada minuto' },
  { key: 'tabata', label: 'Tabata', desc: '20 s forte, 10 s leve' },
];
export const nomeFormato = (f: FormatoCross) => FORMATOS_CROSS.find((x) => x.key === f)!.label;

export type Mov = { id: string; nome: string; /** "10", "200 m", "21-15-9" */ qtd: string; carga: string };
export type Nivel = 'Rx' | 'Scaled';
export type Wod = {
  id: string;
  nome: string;
  formato: FormatoCross;
  /** AMRAP e EMOM: duração. For Time: limite (0 = sem limite). */
  minutos: number;
  /** For Time: quantas voltas na lista. Tabata: quantas vezes cada movimento. */
  rounds: number;
  /** EMOM: segundos de cada bloco */
  cada: number;
  forte: number;
  leve: number;
  nivel: Nivel;
  movs: Mov[];
};

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const novoMov = (nome = '', qtd = '10', carga = ''): Mov => ({ id: uid(), nome, qtd, carga });

export function novoWod(formato: FormatoCross): Wod {
  const minutos = { fortime: 0, amrap: 12, emom: 12, tabata: 0 }[formato];
  return { id: uid(), nome: '', formato, minutos, rounds: formato === 'tabata' ? 8 : 1, cada: 60, forte: 20, leve: 10, nivel: 'Rx', movs: [] };
}

/** Movimentos do box, para escolher rápido. */
export const MOVIMENTOS = [
  'Air Squat', 'Back Squat', 'Bar Muscle-up', 'Box Jump', 'Box Jump Over', 'Burpee', 'Burpee Box Jump', 'Chest to Bar', 'Clean', 'Clean and Jerk', 'Corrida', 'Deadlift',
  'Double Under', 'Dumbbell Snatch', 'Front Squat', 'Goblet Squat', 'Handstand Push-up', 'Handstand Walk', 'Hang Clean', 'Kettlebell Swing', 'Knees to Elbows', 'Lunge',
  'Overhead Squat', 'Pistol', 'Power Clean', 'Power Snatch', 'Prancha', 'Pull-up', 'Push Jerk', 'Push Press', 'Push-up', 'Remo', 'Ring Dip', 'Ring Muscle-up', 'Rope Climb',
  'Shoulder to Overhead', 'Single Under', 'Sit-up', 'SkiErg', 'Snatch', 'Strict Press', 'Thruster', 'Toes to Bar', 'Wall Ball', 'Wall Walk', 'Bike Erg', 'Assault Bike',
].sort((a, b) => a.localeCompare(b, 'pt-BR'));
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const buscarMov = (q: string) => MOVIMENTOS.filter((m) => semAcento(m).includes(semAcento(q.trim())));

/** WODs clássicos, com a carga oficial masculina ou feminina. */
export function classicos(feminino: boolean): Wod[] {
  const kg = (m: number, f: number) => `${feminino ? f : m} kg`;
  const w = (id: string, nome: string, formato: FormatoCross, minutos: number, rounds: number, movs: [string, string, string?][]): Wod => ({
    ...novoWod(formato), id, nome, minutos, rounds, movs: movs.map(([qtd, n, carga], i) => ({ id: `${id}${i}`, nome: n, qtd, carga: carga ?? '' })),
  });
  return [
    w('fran', 'Fran', 'fortime', 0, 1, [['21-15-9', 'Thruster', kg(43, 29)], ['21-15-9', 'Pull-up']]),
    w('cindy', 'Cindy', 'amrap', 20, 1, [['5', 'Pull-up'], ['10', 'Push-up'], ['15', 'Air Squat']]),
    w('grace', 'Grace', 'fortime', 0, 1, [['30', 'Clean and Jerk', kg(61, 43)]]),
    w('helen', 'Helen', 'fortime', 0, 3, [['400 m', 'Corrida'], ['21', 'Kettlebell Swing', kg(24, 16)], ['12', 'Pull-up']]),
    w('annie', 'Annie', 'fortime', 0, 1, [['50-40-30-20-10', 'Double Under'], ['50-40-30-20-10', 'Sit-up']]),
  ];
}

export const mmss = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

/** "AMRAP 12 min", "For Time · 3 rounds", "EMOM 12 min", "Tabata · 8 rounds" */
export function tituloFormato(w: Wod): string {
  const n = nomeFormato(w.formato);
  if (w.formato === 'fortime') return [n, w.rounds > 1 ? `${w.rounds} rounds` : '', w.minutos ? `limite ${w.minutos} min` : ''].filter(Boolean).join(' · ');
  if (w.formato === 'tabata') return `${n} · ${w.rounds} rounds`;
  return `${n} ${w.minutos} min${w.formato === 'emom' && w.cada !== 60 ? ` · a cada ${mmss(w.cada)}` : ''}`;
}
export const nomeWod = (w: Wod) => w.nome.trim() || tituloFormato(w);
export const textoMov = (m: Mov) => [m.qtd, m.nome, m.carga && `(${m.carga})`].filter(Boolean).join(' ');

// ---------- cronômetro do WOD ----------
/** Duração total em segundos; null = só acaba no toque. */
export function duracaoWod(w: Wod): number | null {
  if (w.formato === 'tabata') return Math.max(1, w.rounds) * Math.max(1, w.movs.length) * (w.forte + w.leve) - w.leve; // o último descanso não conta
  return w.minutos > 0 ? w.minutos * 60 : null;
}
export type EstadoWod = {
  acabou: boolean;
  /** número grande na tela */
  grande: number;
  /** true = contando para baixo */
  desce: boolean;
  /** bloco atual (EMOM/Tabata), começando em 1 */
  bloco: number;
  blocos: number;
  descanso: boolean;
  mov: Mov | null;
  prox: Mov | null;
};
/** `e` = segundos desde o começo do WOD (sem a contagem de 10 s). */
export function estadoWod(w: Wod, e: number): EstadoWod {
  const total = duracaoWod(w);
  const acabou = total != null && e >= total;
  const base = { acabou, bloco: 1, blocos: 1, descanso: false, mov: null, prox: null };
  const t = Math.max(0, total != null ? Math.min(e, total) : e);
  const n = w.movs.length;
  if (w.formato === 'fortime') return { ...base, grande: Math.floor(t), desce: false };
  if (w.formato === 'amrap') return { ...base, grande: Math.ceil((total ?? 0) - t), desce: true };
  const ciclo = w.formato === 'emom' ? Math.max(5, w.cada) : w.forte + w.leve;
  const blocos = w.formato === 'emom' ? Math.max(1, Math.ceil((total ?? 0) / ciclo)) : Math.max(1, w.rounds) * Math.max(1, n);
  const i = Math.min(blocos - 1, Math.floor(t / ciclo));
  const dentro = t - i * ciclo;
  const descanso = w.formato === 'tabata' && dentro >= w.forte && !acabou;
  const fimBloco = w.formato === 'emom' ? Math.min(ciclo, (total ?? 0) - i * ciclo) : descanso ? ciclo : w.forte;
  // no Tabata, faz todas as voltas de um movimento e passa para o seguinte
  const qual = (k: number) => (!n || k >= blocos ? null : w.movs[w.formato === 'emom' ? k % n : Math.floor(k / Math.max(1, w.rounds))]);
  return { ...base, grande: acabou ? 0 : Math.ceil(fimBloco - dentro), desce: true, bloco: i + 1, blocos, descanso, mov: qual(i), prox: qual(i + 1) };
}

export type AvisoWod = '3' | '2' | '1' | 'bloco' | 'descanso' | 'minuto' | 'fim';
/** O que aconteceu entre dois instantes do WOD (para voz e vibração). Pulo grande (tela apagada) avisa só o mais novo. */
export function avisosWod(w: Wod, antes: number, agora: number): AvisoWod[] {
  if (agora <= antes) return [];
  const a = estadoWod(w, antes);
  const b = estadoWod(w, agora);
  if (a.acabou) return [];
  if (b.acabou) return ['fim'];
  const total = duracaoWod(w);
  if (w.formato === 'emom' || w.formato === 'tabata') {
    if (b.bloco !== a.bloco) return ['bloco'];
    if (b.descanso && !a.descanso) return ['descanso'];
    return b.grande !== a.grande && b.grande <= 3 && b.grande >= 1 ? [String(b.grande) as AvisoWod] : [];
  }
  if (total == null) return [];
  const falta = Math.ceil(total - agora);
  if (Math.ceil(total - antes) === falta) return [];
  if (falta <= 60 && Math.ceil(total - antes) > 60 && total > 120) return ['minuto'];
  return falta >= 1 && falta <= 3 ? [String(falta) as AvisoWod] : [];
}

// ---------- treino inteiro ----------
export type TipoParte = 'aquecimento' | 'forca' | 'wod' | 'alongamento' | 'livre';
export const PARTES: { key: Exclude<TipoParte, 'wod'>; label: string }[] = [
  { key: 'aquecimento', label: 'Aquecimento' },
  { key: 'forca', label: 'Força' },
  { key: 'livre', label: 'Técnica' },
  { key: 'alongamento', label: 'Alongamento' },
];
/** Contagem antes do WOD, em segundos */
export const PREPARO = 10;
/** Tempos em segundos do treino (já sem as pausas). `rounds` guarda a hora de cada volta, contada do começo do WOD. */
export type Parte = { tipo: TipoParte; nome: string; ini: number; fim: number | null; wod?: Wod; rounds?: number[]; reps?: number; /** segundos do WOD quando terminou no toque */ parou?: number | null };
export type SessaoCross = { inicio: number; /** ms pausados até agora */ pausado: number; pausadoEm: number | null; soWod: boolean; partes: Parte[] };

export const novaSessao = (now: number, soWod: boolean): SessaoCross => ({ inicio: now, pausado: 0, pausadoEm: null, soWod, partes: [] });
export const tempoTotal = (s: SessaoCross, now: number) => Math.max(0, ((s.pausadoEm ?? now) - s.inicio - s.pausado) / 1000);
export const pausar = (s: SessaoCross, now: number): SessaoCross => (s.pausadoEm != null ? s : { ...s, pausadoEm: now });
export const continuar = (s: SessaoCross, now: number): SessaoCross => (s.pausadoEm == null ? s : { ...s, pausado: s.pausado + (now - s.pausadoEm), pausadoEm: null });

export const parteAtual = (s: SessaoCross): Parte | null => {
  const u = s.partes.at(-1);
  return u && u.fim == null ? u : null;
};
const fechar = (p: Parte, t: number): Parte => {
  if (p.fim != null) return p;
  if (p.wod && p.parou == null) return { ...p, fim: Math.max(p.ini, t), parou: Math.max(0, tempoWod(p, t)) };
  return { ...p, fim: Math.max(p.ini, t) };
};
const trocarUltima = (s: SessaoCross, p: Parte): SessaoCross => ({ ...s, partes: [...s.partes.slice(0, -1), p] });
export const fecharParte = (s: SessaoCross, t: number): SessaoCross => {
  const p = parteAtual(s);
  return p ? trocarUltima(s, fechar(p, t)) : s;
};
export const novaParte = (s: SessaoCross, t: number, tipo: Exclude<TipoParte, 'wod'>, nome: string): SessaoCross => {
  const f = fecharParte(s, t);
  return { ...f, partes: [...f.partes, { tipo, nome: nome.trim() || PARTES.find((x) => x.key === tipo)!.label, ini: t, fim: null }] };
};
export const comecarWod = (s: SessaoCross, t: number, wod: Wod): SessaoCross => {
  const f = fecharParte(s, t);
  return { ...f, partes: [...f.partes, { tipo: 'wod', nome: nomeWod(wod), ini: t, fim: null, wod, rounds: [], reps: 0, parou: null }] };
};

/** Segundos de WOD; negativo durante a contagem de 10 s. Nunca passa do fim. */
export function tempoWod(p: Parte, t: number): number {
  if (p.parou != null) return p.parou;
  const e = t - p.ini - PREPARO;
  const total = p.wod ? duracaoWod(p.wod) : null;
  return total != null ? Math.min(e, total) : e;
}
export function wodAcabou(p: Parte, t: number): boolean {
  if (!p.wod) return false;
  return p.parou != null || estadoWod(p.wod, tempoWod(p, t)).acabou;
}
export const contaRounds = (w: Wod) => w.formato === 'amrap' || (w.formato === 'fortime' && w.rounds > 1);

/** +1 round. No For Time com voltas, a última já encerra o WOD. */
export function maisRound(s: SessaoCross, t: number): SessaoCross {
  const p = parteAtual(s);
  if (!p?.wod || !contaRounds(p.wod) || wodAcabou(p, t)) return s;
  const e = tempoWod(p, t);
  if (e <= 0) return s;
  const rounds = [...(p.rounds ?? []), Math.round(e * 10) / 10];
  const fim = p.wod.formato === 'fortime' && rounds.length >= p.wod.rounds;
  return trocarUltima(s, { ...p, rounds, parou: fim ? e : null });
}
/** Desfaz o último round (toque sem querer). */
export function menosRound(s: SessaoCross): SessaoCross {
  const p = parteAtual(s);
  if (!p?.wod || !p.rounds?.length) return s;
  return trocarUltima(s, { ...p, rounds: p.rounds.slice(0, -1), parou: p.wod.formato === 'fortime' ? null : p.parou });
}
export function terminarWod(s: SessaoCross, t: number): SessaoCross {
  const p = parteAtual(s);
  if (!p?.wod || wodAcabou(p, t) || tempoWod(p, t) <= 0) return s;
  return trocarUltima(s, { ...p, parou: tempoWod(p, t) });
}
/** Repetições a mais, além dos rounds completos. */
export function mudarReps(s: SessaoCross, reps: number): SessaoCross {
  const p = parteAtual(s);
  return p?.wod ? trocarUltima(s, { ...p, reps: Math.max(0, Math.min(9999, Math.round(reps))) }) : s;
}

/** Quando o treino termina: só o WOD acaba junto com ele, não na hora em que a pessoa tocou em salvar. */
export function fimDoTreino(s: SessaoCross, now: number): { t: number; end: number } {
  const p = parteAtual(s);
  const t = tempoTotal(s, now);
  if (!s.soWod || !p?.wod || !wodAcabou(p, t)) return { t, end: s.pausadoEm ?? now };
  const fim = Math.min(t, p.ini + PREPARO + tempoWod(p, t));
  return { t: fim, end: Math.round(s.inicio + s.pausado + fim * 1000) };
}

// ---------- placar e histórico ----------
export type Placar = { tempo: number; rounds: number; reps: number; /** For Time: terminou antes do limite */ completo: boolean };
export function placar(p: Parte): Placar | null {
  if (!p.wod) return null;
  const tempo = Math.max(0, p.parou ?? 0);
  const total = duracaoWod(p.wod);
  return { tempo, rounds: p.rounds?.length ?? 0, reps: p.reps ?? 0, completo: total == null ? true : p.wod.formato === 'fortime' ? tempo < total : tempo >= total };
}
export function textoPlacar(w: Pick<Wod, 'formato' | 'rounds'>, r: Placar): string {
  const extra = r.reps ? ` + ${r.reps}` : '';
  const rounds = `${r.rounds} round${r.rounds === 1 ? '' : 's'}${extra}`;
  if (w.formato === 'amrap') return rounds;
  if (w.formato === 'fortime') return r.completo ? mmss(r.tempo) : `limite · ${r.rounds || w.rounds > 1 ? rounds : `${r.reps} reps`}`;
  return r.completo ? 'completo' : mmss(r.tempo);
}

export type ParteFeita = { tipo: TipoParte; nome: string; seg: number; wod?: Wod; placar?: Placar };
export type RegistroCross = { activityId: number | null; ts: number; total: number; soWod: boolean; partes: ParteFeita[] };
/** Menos de 5 s numa parte é toque sem querer: não entra. */
export function registro(s: SessaoCross, t: number, ts = s.inicio): RegistroCross {
  const f = fecharParte(s, t);
  return {
    activityId: null,
    ts,
    total: Math.round(t),
    soWod: s.soWod,
    partes: f.partes.flatMap((p): ParteFeita[] => {
      const seg = Math.round((p.fim ?? t) - p.ini);
      if (p.wod) {
        const r = placar(p)!;
        return r.tempo > 0 ? [{ tipo: 'wod', nome: p.nome, seg: Math.round(r.tempo), wod: p.wod, placar: r }] : [];
      }
      return seg >= 5 ? [{ tipo: p.tipo, nome: p.nome, seg }] : [];
    }),
  };
}

/** true se `a` é melhor que `b` no mesmo WOD. */
export function melhorQue(w: Pick<Wod, 'formato'>, a: Placar, b: Placar): boolean {
  if (w.formato === 'fortime') {
    if (a.completo !== b.completo) return a.completo;
    if (a.completo) return a.tempo < b.tempo;
  }
  return a.rounds !== b.rounds ? a.rounds > b.rounds : a.reps !== b.reps ? a.reps > b.reps : false;
}
/** Melhor resultado de um WOD. Só compara quem tem o mesmo formato e tempo (editou o WOD, começa de novo). */
export function melhorResultado(hist: RegistroCross[], w: Wod): { placar: Placar; ts: number } | null {
  let best: { placar: Placar; ts: number } | null = null;
  for (const r of hist)
    for (const p of r.partes)
      if (p.wod && p.placar && p.wod.id === w.id && p.wod.formato === w.formato && p.wod.minutos === w.minutos && p.wod.rounds === w.rounds && (!best || melhorQue(w, p.placar, best.placar)))
        best = { placar: p.placar, ts: r.ts };
  return best;
}

const MET: Record<TipoParte, number> = { aquecimento: 4, forca: 5, wod: 9, alongamento: 2.5, livre: 4 };
/** Calorias estimadas: cada parte com o esforço dela; o tempo sem parte marcada conta leve. */
export function caloriasCross(r: RegistroCross, kg: number): number {
  const w = kg > 0 ? kg : 70;
  const marcado = r.partes.reduce((a, p) => a + p.seg, 0);
  const c = r.partes.reduce((a, p) => a + MET[p.tipo] * p.seg, 0) + 3 * Math.max(0, r.total - marcado);
  return Math.round((c * w) / 3600);
}

export function tituloTreino(r: RegistroCross): string {
  const wods = r.partes.filter((p) => p.tipo === 'wod');
  return wods.length ? `Cross · ${wods.map((p) => p.nome).slice(0, 2).join(' + ')}` : 'Treino de Cross';
}
/** Texto da atividade (descrição e Matilha). */
export function resumoCross(r: RegistroCross): string {
  return r.partes
    .map((p) =>
      p.wod && p.placar
        ? `${p.nome}: ${textoPlacar(p.wod, p.placar)}${p.wod.nivel === 'Scaled' ? ' (Scaled)' : ''}${p.nome === tituloFormato(p.wod) ? '' : `\n${tituloFormato(p.wod)}`}${p.wod.movs.length ? `\n${p.wod.movs.map(textoMov).join(', ')}` : ''}`
        : `${p.nome}: ${mmss(p.seg)}`,
    )
    .join('\n');
}

// ---------- iPhone ⇄ relógio ----------
/** Formato curto que o relógio entende (ios-watch/Cross.swift). */
export const wodParaRelogio = (w: Wod) => ({ k: w.id, n: nomeWod(w), f: w.formato, m: w.minutos, r: w.rounds, c: w.cada, t: w.forte, d: w.leve, v: w.nivel, x: w.movs.map((m) => [m.qtd, m.nome, m.carga]) });

const num = (x: unknown, min: number, max: number, padrao: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : padrao);
const txt = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
/** Confere um WOD que veio de fora (link ou relógio). */
export function lerWod(x: unknown): Wod | null {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const formato = FORMATOS_CROSS.find((f) => f.key === (o.formato ?? o.f))?.key;
  if (!formato) return null;
  const movs = (Array.isArray(o.movs) ? o.movs : Array.isArray(o.x) ? o.x : []).slice(0, 30).flatMap((m): Mov[] => {
    const [qtd, nome, carga] = Array.isArray(m) ? m : [m?.qtd, m?.nome, m?.carga];
    return txt(nome, 40) ? [{ id: uid(), nome: txt(nome, 40), qtd: txt(qtd, 20), carga: txt(carga, 20) }] : [];
  });
  const b = novoWod(formato);
  const nome = txt(o.nome ?? o.n, 60);
  const w: Wod = {
    ...b,
    id: txt(o.k, 40) || b.id,
    nome,
    minutos: Math.round(num(o.minutos ?? o.m, formato === 'amrap' || formato === 'emom' ? 1 : 0, 180, b.minutos)),
    rounds: Math.round(num(o.rounds ?? o.r, 1, 100, b.rounds)),
    cada: Math.round(num(o.cada ?? o.c, 10, 1800, 60)),
    forte: Math.round(num(o.forte ?? o.t, 5, 600, 20)),
    leve: Math.round(num(o.leve ?? o.d, 0, 600, 10)),
    nivel: (o.nivel ?? o.v) === 'Scaled' ? 'Scaled' : 'Rx',
    movs,
  };
  return w;
}

/** Treino feito no Apple Watch, guardado junto do treino no app Saúde. */
export function crossDoRelogio(v: unknown, ts: number): RegistroCross | null {
  if (typeof v !== 'string') return null;
  try {
    const j = JSON.parse(v) as { v: number; t: number; s: boolean; p: [TipoParte, string, number, unknown, [number, number, number, boolean] | null][] };
    if (j.v !== 1 || !(j.t >= 0) || !Array.isArray(j.p)) return null;
    const partes = j.p.map(([tipo, nome, seg, wod, r]): ParteFeita => {
      if (!(tipo in MET) || typeof nome !== 'string' || !(seg >= 0)) throw new Error('parte');
      if (tipo !== 'wod') return { tipo, nome: txt(nome, 60), seg };
      const w = lerWod(wod);
      if (!w || !r) throw new Error('wod');
      return { tipo, nome: txt(nome, 60), seg, wod: w, placar: { rounds: num(r[0], 0, 999, 0), reps: num(r[1], 0, 9999, 0), tempo: num(r[2], 0, 86400, 0), completo: r[3] === true } };
    });
    return { activityId: null, ts, total: Math.round(j.t), soWod: j.s === true, partes };
  } catch {
    return null;
  }
}

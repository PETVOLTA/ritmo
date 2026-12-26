// Academia: fichas (A, B, C…), biblioteca de exercícios e cálculos (recordes, calorias, próxima ficha).
// Funções puras — o que fica guardado no iPhone está em academia.ts.

export type Grupo = 'Peito' | 'Costas' | 'Pernas' | 'Glúteos' | 'Ombros' | 'Bíceps' | 'Tríceps' | 'Abdômen' | 'Panturrilha' | 'Cardio';
export type Aparelho = 'Máquina' | 'Halter' | 'Barra' | 'Polia' | 'Peso do corpo' | 'Kettlebell' | 'Smith';

export const GRUPOS: Grupo[] = ['Peito', 'Costas', 'Pernas', 'Glúteos', 'Ombros', 'Bíceps', 'Tríceps', 'Abdômen', 'Panturrilha', 'Cardio'];
export const APARELHOS: Aparelho[] = ['Máquina', 'Halter', 'Barra', 'Polia', 'Peso do corpo', 'Kettlebell', 'Smith'];

export type Exercicio = { name: string; group: Grupo; equip: Aparelho };

const E = (group: Grupo, equip: Aparelho, ...names: string[]): Exercicio[] => names.map((name) => ({ name, group, equip }));

export const EXERCICIOS: Exercicio[] = [
  ...E('Peito', 'Barra', 'Supino reto', 'Supino inclinado', 'Supino declinado'),
  ...E('Peito', 'Halter', 'Supino reto com halter', 'Supino inclinado com halter', 'Crucifixo', 'Pullover'),
  ...E('Peito', 'Máquina', 'Supino máquina', 'Peck deck (voador)'),
  ...E('Peito', 'Polia', 'Crossover'),
  ...E('Peito', 'Peso do corpo', 'Flexão de braço', 'Paralelas'),
  ...E('Costas', 'Polia', 'Puxada frontal', 'Puxada com triângulo', 'Remada baixa', 'Pulldown'),
  ...E('Costas', 'Barra', 'Remada curvada', 'Levantamento terra', 'Barra fixa'),
  ...E('Costas', 'Halter', 'Remada unilateral (serrote)'),
  ...E('Costas', 'Máquina', 'Remada máquina', 'Hiperextensão lombar'),
  ...E('Pernas', 'Barra', 'Agachamento livre', 'Agachamento frontal', 'Stiff'),
  ...E('Pernas', 'Máquina', 'Leg press 45°', 'Cadeira extensora', 'Mesa flexora', 'Cadeira flexora', 'Hack', 'Cadeira adutora', 'Cadeira abdutora'),
  ...E('Pernas', 'Halter', 'Afundo', 'Agachamento búlgaro', 'Agachamento sumô'),
  ...E('Pernas', 'Smith', 'Agachamento no Smith'),
  ...E('Glúteos', 'Barra', 'Elevação pélvica'),
  ...E('Glúteos', 'Polia', 'Glúteo na polia (coice)'),
  ...E('Glúteos', 'Máquina', 'Glúteo máquina'),
  ...E('Ombros', 'Halter', 'Desenvolvimento com halter', 'Elevação lateral', 'Elevação frontal', 'Crucifixo inverso'),
  ...E('Ombros', 'Barra', 'Desenvolvimento com barra', 'Remada alta', 'Encolhimento'),
  ...E('Ombros', 'Máquina', 'Desenvolvimento máquina'),
  ...E('Ombros', 'Polia', 'Face pull', 'Elevação lateral na polia'),
  ...E('Bíceps', 'Barra', 'Rosca direta', 'Rosca Scott'),
  ...E('Bíceps', 'Halter', 'Rosca alternada', 'Rosca martelo', 'Rosca concentrada'),
  ...E('Bíceps', 'Polia', 'Rosca na polia'),
  ...E('Tríceps', 'Polia', 'Tríceps pulley', 'Tríceps corda'),
  ...E('Tríceps', 'Barra', 'Tríceps testa', 'Supino fechado'),
  ...E('Tríceps', 'Halter', 'Tríceps francês', 'Tríceps coice'),
  ...E('Tríceps', 'Peso do corpo', 'Mergulho no banco'),
  ...E('Abdômen', 'Peso do corpo', 'Abdominal supra', 'Abdominal infra', 'Prancha', 'Abdominal bicicleta'),
  ...E('Abdômen', 'Polia', 'Abdominal na polia'),
  ...E('Panturrilha', 'Máquina', 'Panturrilha em pé', 'Panturrilha sentado'),
  ...E('Panturrilha', 'Peso do corpo', 'Panturrilha no degrau'),
  ...E('Cardio', 'Máquina', 'Esteira', 'Bicicleta', 'Elíptico', 'Escada'),
  ...E('Cardio', 'Kettlebell', 'Kettlebell swing'),
];

export const exercicioByName = (name: string) => EXERCICIOS.find((e) => e.name.toLowerCase() === name.trim().toLowerCase()) ?? null;

/** Busca sem acento e sem maiúscula, filtrando por grupo (opcional). */
export function buscarExercicios(q: string, group: Grupo | null): Exercicio[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const t = norm(q.trim());
  return EXERCICIOS.filter((e) => (!group || e.group === group) && (!t || norm(e.name).includes(t) || norm(e.equip).includes(t)));
}

// ---------- ficha ----------
export type ItemFicha = { id: string; name: string; group: Grupo | null; sets: number; reps: string; kg: number | null; rest: number };
export type Ficha = { id: string; name: string; focus: string; items: ItemFicha[] };

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function novoItem(name: string, group: Grupo | null = exercicioByName(name)?.group ?? null): ItemFicha {
  const cardio = group === 'Cardio';
  return { id: uid(), name, group, sets: cardio ? 1 : 3, reps: cardio ? '10 min' : '10', kg: null, rest: cardio ? 60 : 60 };
}

export function novaFicha(existentes: Ficha[]): Ficha {
  const letras = 'ABCDEFGH';
  const usadas = new Set(existentes.map((f) => f.name));
  const letra = [...letras].find((l) => !usadas.has(`Ficha ${l}`)) ?? String(existentes.length + 1);
  return { id: uid(), name: `Ficha ${letra}`, focus: '', items: [] };
}

/** Grupos musculares da ficha, na ordem em que aparecem (para o subtítulo "peito e tríceps"). */
export function focoDaFicha(f: Ficha): string {
  if (f.focus.trim()) return f.focus.trim();
  const gs: string[] = [];
  for (const it of f.items) if (it.group && !gs.includes(it.group)) gs.push(it.group);
  if (!gs.length) return 'sem exercícios';
  const low = gs.slice(0, 3).map((g) => g.toLowerCase());
  return low.length > 1 ? `${low.slice(0, -1).join(', ')} e ${low[low.length - 1]}` : low[0];
}

/** Tempo estimado: ~45 s por série + descanso entre séries. */
export function minutosEstimados(f: Ficha): number {
  const s = f.items.reduce((t, it) => t + it.sets * 45 + Math.max(0, it.sets - 1) * it.rest + 60, 0);
  return Math.max(5, Math.round(s / 60 / 5) * 5);
}

/** Modelo ABC para quem está começando. */
export function modeloABC(): Ficha[] {
  const f = (name: string, focus: string, nomes: string[]): Ficha => ({ id: uid(), name, focus, items: nomes.map((n) => novoItem(n)) });
  return [
    f('Ficha A', 'peito, ombros e tríceps', ['Supino reto', 'Supino inclinado com halter', 'Crucifixo', 'Desenvolvimento com halter', 'Elevação lateral', 'Tríceps pulley']),
    f('Ficha B', 'costas e bíceps', ['Puxada frontal', 'Remada baixa', 'Remada unilateral (serrote)', 'Face pull', 'Rosca direta', 'Rosca martelo']),
    f('Ficha C', 'pernas e abdômen', ['Agachamento livre', 'Leg press 45°', 'Cadeira extensora', 'Mesa flexora', 'Panturrilha em pé', 'Prancha']),
  ];
}

// ---------- sessão (treino em andamento) ----------
export type Serie = { reps: number; kg: number | null; done: boolean };
export type ItemSessao = { name: string; group: Grupo | null; rest: number; plan: string; series: Serie[] };
export type Sessao = { fichaId: string | null; fichaName: string; start: number; items: ItemSessao[]; current: number };

const repsNum = (r: string) => {
  const m = r.match(/\d+/g);
  return m ? Number(m[m.length - 1]) : 10;
};

/** Monta a sessão a partir da ficha, já trazendo a carga da última vez quando houver. */
export function iniciarSessao(f: Ficha, ultimo: (name: string) => Serie[] | null, now = Date.now()): Sessao {
  return {
    fichaId: f.id,
    fichaName: nomeDoTreino(f),
    start: now,
    current: 0,
    items: f.items.map((it) => {
      const prev = ultimo(it.name);
      return {
        name: it.name,
        group: it.group,
        rest: it.rest,
        plan: `${it.sets}×${it.reps}${it.kg ? ` · ${fmtKg(it.kg)} kg` : ''}`,
        series: Array.from({ length: Math.max(1, it.sets) }, (_, i) => ({
          reps: prev?.[i]?.reps ?? prev?.[prev.length - 1]?.reps ?? repsNum(it.reps),
          kg: prev?.[i]?.kg ?? prev?.[prev.length - 1]?.kg ?? it.kg,
          done: false,
        })),
      };
    }),
  };
}

export const seriesFeitas = (s: Sessao) => s.items.reduce((t, it) => t + it.series.filter((x) => x.done).length, 0);
export const seriesTotal = (s: Sessao) => s.items.reduce((t, it) => t + it.series.length, 0);
export const volume = (s: Sessao) => s.items.reduce((t, it) => t + it.series.reduce((v, x) => v + (x.done && x.kg ? x.kg * x.reps : 0), 0), 0);

/** Calorias de musculação: MET 5 × peso × horas (mesma conta do tipo Academia). */
export const caloriasAcademia = (segundos: number, kg: number) => Math.round(5 * kg * (segundos / 3600));

// ---------- histórico e recordes ----------
export type Registro = { activityId: number | null; ts: number; fichaId: string | null; fichaName: string; items: { name: string; series: { reps: number; kg: number | null }[] }[] };

export function registroDaSessao(s: Sessao, activityId: number | null, ts = Date.now()): Registro {
  return {
    activityId,
    ts,
    fichaId: s.fichaId,
    fichaName: s.fichaName,
    items: s.items
      .map((it) => ({ name: it.name, series: it.series.filter((x) => x.done).map(({ reps, kg }) => ({ reps, kg })) }))
      .filter((it) => it.series.length),
  };
}

/** Séries da última vez que fez o exercício (histórico em ordem do mais novo para o mais velho). */
export function ultimaVez(hist: Registro[], name: string): { ts: number; series: { reps: number; kg: number | null }[] } | null {
  const key = name.trim().toLowerCase();
  for (const r of hist) {
    const it = r.items.find((x) => x.name.trim().toLowerCase() === key);
    if (it?.series.length) return { ts: r.ts, series: it.series };
  }
  return null;
}

export type Recorde = { name: string; kg: number; reps: number; ts: number };
/** Maior carga de cada exercício (empate: mais repetições). Mais recentes primeiro. */
export function recordes(hist: Registro[]): Recorde[] {
  const best = new Map<string, Recorde>();
  for (const r of hist)
    for (const it of r.items)
      for (const s of it.series) {
        if (!s.kg) continue;
        const k = it.name.trim().toLowerCase();
        const b = best.get(k);
        if (!b || s.kg > b.kg || (s.kg === b.kg && s.reps > b.reps) || (s.kg === b.kg && s.reps === b.reps && r.ts < b.ts))
          best.set(k, { name: it.name, kg: s.kg, reps: s.reps, ts: r.ts });
      }
  return [...best.values()].sort((a, b) => b.ts - a.ts);
}

/** Próxima ficha no rodízio: a seguinte à última que foi treinada. */
export function proximaFicha(fichas: Ficha[], hist: Registro[]): Ficha | null {
  if (!fichas.length) return null;
  const last = hist.find((r) => fichas.some((f) => f.id === r.fichaId));
  if (!last) return fichas[0];
  const i = fichas.findIndex((f) => f.id === last.fichaId);
  return fichas[(i + 1) % fichas.length];
}

export const fmtKg = (kg: number) => (Number.isInteger(kg) ? String(kg) : kg.toFixed(1).replace('.', ','));

/** "ontem", "hoje", "3 dias" */
export function haQuanto(ts: number, now = Date.now()): string {
  const day = (t: number) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / 86400000);
  const d = day(now) - day(ts);
  return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `${d} dias`;
}

/** Texto da atividade (aparece na descrição e na Matilha). */
export function resumoTexto(r: Registro): string {
  return r.items
    .map((it) => {
      const kgs = it.series.map((s) => s.kg).filter((k): k is number => !!k);
      const max = kgs.length ? ` · até ${fmtKg(Math.max(...kgs))} kg` : '';
      return `${it.name}: ${it.series.length}×${it.series[0].reps}${max}`;
    })
    .join('\n');
}

// ---------- semana (segunda a domingo) ----------
export const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
/** Ordem na tela: a semana começa na segunda. Os números são os do JavaScript (0 = domingo). */
export const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];
/** Um treino por dia; `desde` evita cobrar um dia que já tinha passado quando o treino foi colocado. */
export type Semana = ({ ficha: string; desde: number } | null)[];
export const semanaVazia = (): Semana => Array.from({ length: 7 }, () => null);

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const nomeDeDia = (n: string) => /^treino de /i.test(n.trim()) || !n.trim();
/** "Peito e tríceps" (o que a pessoa vai treinar); ficha vazia mostra o nome. */
export const tituloFicha = (f: Ficha) => (f.focus.trim() || f.items.some((i) => i.group) ? cap(focoDaFicha(f)) : f.name || 'Treino novo');
/** Nome da ficha só quando diz algo a mais ("Ficha A"). */
export const apelidoFicha = (f: Ficha) => (nomeDeDia(f.name) ? null : f.name);
/** Como o treino aparece no histórico e na Matilha. */
export const nomeDoTreino = (f: Ficha) => (nomeDeDia(f.name) ? tituloFicha(f) : f.name);
export const novaFichaDoDia = (dia: number): Ficha => ({ id: uid(), name: `Treino de ${DIAS[dia].toLowerCase()}`, focus: '', items: [] });

const SUGESTAO: Record<number, number[]> = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 0] };
/** Espalha as fichas A, B, C… pela semana (3 fichas = segunda, quarta e sexta). */
export function espalhar(fichas: Ficha[], now = Date.now()): Semana {
  const s = semanaVazia();
  const usar = fichas.filter((f) => f.items.length).slice(0, 7);
  (SUGESTAO[usar.length] ?? []).forEach((dia, i) => (s[dia] = { ficha: usar[i].id, desde: now }));
  return s;
}

export type DiaDaSemana = {
  dia: number;
  ficha: Ficha | null;
  hoje: boolean;
  /** feito · faltou (já passou) · pendente (hoje ou mais pra frente, ou não dá para cobrar) */
  status: 'feito' | 'faltou' | 'pendente';
};
const meiaNoite = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d;
};
/** A semana atual: o que é hoje, o que já foi feito e o que ficou para trás (e ainda dá para repor). */
export function verSemana(semana: Semana, fichas: Ficha[], hist: Registro[], now = Date.now()): DiaDaSemana[] {
  const hojeD = meiaNoite(now);
  const pos = ORDEM_DIAS.indexOf(hojeD.getDay());
  const inicio = (p: number) => new Date(hojeD.getFullYear(), hojeD.getMonth(), hojeD.getDate() - pos + p).getTime();
  const dias = ORDEM_DIAS.map((dia, p) => {
    const s = semana[dia];
    const ficha = s ? (fichas.find((f) => f.id === s.ficha) ?? null) : null;
    return { dia, p, ficha, hoje: p === pos, desde: s?.desde ?? 0, feito: false };
  });
  const feitos = hist.filter((r) => r.fichaId && r.ts >= inicio(0) && r.ts < inicio(7)).sort((a, b) => a.ts - b.ts);
  const sobra: Registro[] = [];
  // 1º: treino feito no próprio dia; 2º: o que foi feito em outro dia repõe o que ficou para trás
  for (const r of feitos) {
    const d = dias.find((x) => !x.feito && x.ficha?.id === r.fichaId && r.ts >= inicio(x.p) && r.ts < inicio(x.p + 1));
    if (d) d.feito = true;
    else sobra.push(r);
  }
  for (const r of sobra) {
    const d = dias.find((x) => !x.feito && x.ficha?.id === r.fichaId);
    if (d) d.feito = true;
  }
  return dias.map(({ dia, p, ficha, hoje, desde, feito }) => ({
    dia,
    ficha,
    hoje,
    status: feito ? 'feito' : ficha && p < pos && desde < inicio(p + 1) ? 'faltou' : 'pendente',
  }));
}

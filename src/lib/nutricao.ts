// Contas da aba Nutrição: metas, macros, porções e busca de alimentos. Tudo puro (testes em tests/nutricao.test.ts).
import { ALIMENTOS } from './alimentos-dados';
import { FATORES, tmb, type Nivel, type Sexo } from './metabolismo';

// ---------- metas ----------
export type Objetivo = 'emagrecer' | 'manter' | 'massa' | 'render' | 'livre';
export type Divisao = 'peso' | 'padrao' | 'equilibrada' | 'menosGordura' | 'maisProteina' | 'pessoal';
export type Macros = { kcal: number; p: number; c: number; g: number };

export type NutriConfig = {
  pronto: boolean;
  nivel: Nivel;
  objetivo: Objetivo;
  /** ajuste sobre o gasto do dia, em %; null = o recomendado do objetivo */
  ajuste: number | null;
  divisao: Divisao;
  /** divisão pessoal, em % das calorias */
  pessoal: { p: number; c: number; g: number };
  /** números que a pessoa (ou o nutricionista) definiu; quando existe, vale no lugar da regra do app */
  manual: Macros | null;
  aguaMl: number | null;
};
export const NUTRI_PADRAO: NutriConfig = {
  pronto: false,
  nivel: 'leve',
  objetivo: 'manter',
  ajuste: null,
  divisao: 'peso',
  pessoal: { c: 50, p: 25, g: 25 },
  manual: null,
  aguaMl: null,
};

export const OBJETIVOS: Record<Objetivo, { titulo: string; dica: string; ajuste: number; icone: string }> = {
  emagrecer: { titulo: 'Emagrecer', dica: '20% a menos, nunca abaixo do TMB', ajuste: -20, icone: 'arrow.down.right' },
  manter: { titulo: 'Manter o peso', dica: 'O que seu corpo gasta no dia', ajuste: 0, icone: 'equal' },
  massa: { titulo: 'Ganhar massa', dica: '10% a mais por dia', ajuste: 10, icone: 'arrow.up.right' },
  render: { titulo: 'Render nos treinos', dica: 'Mais carbo para corrida e HYROX', ajuste: 0, icone: 'bolt.fill' },
  livre: { titulo: 'Só registrar', dica: 'Sem meta, só para saber o que come', ajuste: 0, icone: 'pencil' },
};
export const AJUSTE_MIN = -25;
export const AJUSTE_MAX = 20;
/** Faixa que o app recomenda (a parte verde da barra). */
export const ajusteRecomendado = (a: number) => a >= -20 && a <= 10;

export const DIVISOES: Record<Exclude<Divisao, 'peso' | 'pessoal'>, { titulo: string; p: number; c: number; g: number }> = {
  padrao: { titulo: 'Padrão', c: 50, p: 20, g: 30 },
  equilibrada: { titulo: 'Equilibrada', c: 50, p: 25, g: 25 },
  menosGordura: { titulo: 'Menos gordura', c: 60, p: 25, g: 15 },
  maisProteina: { titulo: 'Mais proteína', c: 25, p: 40, g: 35 },
};

export type Corpo = { sexo: Sexo | null; peso: number; altura: number | null; idade: number | null };
/** Por que não dá para sugerir meta automática (ou emagrecer) para esta pessoa. */
export type Bloqueio = 'dados' | 'menor' | 'magro' | null;
export function bloqueio(c: Corpo, objetivo: Objetivo): Bloqueio {
  if (!c.sexo || !(c.peso > 0) || !c.altura || !c.idade) return 'dados';
  if (c.idade < 18) return 'menor';
  if (objetivo === 'emagrecer' && c.peso / (c.altura / 100) ** 2 < 18.5) return 'magro';
  return null;
}

/** Mínimo de calorias que o app aceita: a TMB; para quem já está abaixo do peso, o gasto do dia. */
export function pisoKcal(corpo: Corpo, nivel: Nivel): number {
  if (bloqueio(corpo, 'manter')) return 1500;
  const base = tmb(corpo.sexo!, corpo.peso, corpo.altura!, corpo.idade!);
  return Math.ceil((bloqueio(corpo, 'emagrecer') === 'magro' ? base * FATORES[nivel] : base) / 10) * 10;
}

const dez = (n: number) => Math.round(n / 10) * 10;

export type Meta = Macros & { tmb: number; gasto: number; ajuste: number; travou: boolean };
/** Meta do dia. null = sem meta (só registrar, dados faltando, menor de 18 ou abaixo do peso querendo emagrecer). */
export function calcularMeta(corpo: Corpo, cfg: NutriConfig): Meta | null {
  if (cfg.objetivo === 'livre' || bloqueio(corpo, cfg.objetivo)) return null;
  const base = tmb(corpo.sexo!, corpo.peso, corpo.altura!, corpo.idade!);
  const gasto = base * FATORES[cfg.nivel];
  const ajuste = Math.max(AJUSTE_MIN, Math.min(AJUSTE_MAX, cfg.ajuste ?? OBJETIVOS[cfg.objetivo].ajuste));
  const alvo = gasto * (1 + ajuste / 100);
  const piso = pisoKcal(corpo, cfg.nivel);
  const travou = alvo < piso - 10;
  const kcal = Math.max(piso, dez(alvo));
  return { tmb: Math.round(base), gasto: dez(gasto), ajuste, travou, ...dividir(kcal, corpo.peso, cfg) };
}

/** A meta que vale hoje: a da pessoa, se ela definiu; senão a da regra do app. */
export function metaDoDia(corpo: Corpo, cfg: NutriConfig): Macros | null {
  if (!cfg.pronto || cfg.objetivo === 'livre' || bloqueio(corpo, 'manter') === 'menor') return null;
  return cfg.manual ?? calcularMeta(corpo, cfg);
}

/** Divide as calorias em proteína, carboidrato e gordura (gramas). */
export function dividir(kcal: number, peso: number, cfg: Pick<NutriConfig, 'divisao' | 'objetivo' | 'pessoal'>): Macros {
  if (cfg.divisao === 'peso') {
    // proteína pelo peso (1,6 a 1,8 g/kg), sem passar de 35% das calorias; o resto é gordura e carbo
    const porKg = cfg.objetivo === 'emagrecer' || cfg.objetivo === 'massa' ? 1.8 : 1.6;
    const p = Math.min(porKg * peso, (kcal * 0.35) / 4);
    const g = (kcal * (cfg.objetivo === 'render' ? 0.25 : 0.3)) / 9;
    return { kcal, p: Math.round(p), g: Math.round(g), c: Math.round((kcal - p * 4 - g * 9) / 4) };
  }
  const d = cfg.divisao === 'pessoal' ? cfg.pessoal : DIVISOES[cfg.divisao];
  return { kcal, p: Math.round((kcal * d.p) / 400), c: Math.round((kcal * d.c) / 400), g: Math.round((kcal * d.g) / 900) };
}
/** Quanto cada macro pesa nas calorias (%), sempre fechando em 100. */
export function porcentagens(m: Macros): { p: number; c: number; g: number } {
  const t = m.p * 4 + m.c * 4 + m.g * 9;
  if (!t) return { p: 0, c: 0, g: 0 };
  const p = Math.round((m.p * 400) / t);
  const g = Math.round((m.g * 900) / t);
  return { p, g, c: 100 - p - g };
}
/** Água: 35 ml por quilo, de 250 em 250, entre 1,5 e 4 L. */
export const aguaSugerida = (peso: number) => Math.max(1500, Math.min(4000, Math.round((peso * 35) / 250) * 250));

/** Nível pelos treinos que a pessoa gravou nas últimas 4 semanas (dias diferentes com treino). null = histórico curto. */
export function nivelPelosTreinos(inicios: number[], agora = Date.now()): { nivel: Nivel; porSemana: number } | null {
  const DIA = 86400000;
  const rec = inicios.filter((t) => t <= agora && t > agora - 28 * DIA);
  if (!inicios.length || !rec.length) return null;
  const semanas = Math.min(4, (agora - Math.min(...inicios)) / (7 * DIA));
  if (semanas < 1) return null;
  const dias = new Set(rec.map((t) => new Date(t).toDateString())).size;
  const n = dias / semanas;
  return { porSemana: Math.max(1, Math.round(n)), nivel: n < 0.75 ? 'baixo' : n < 2.5 ? 'leve' : n < 5.5 ? 'alto' : 'muito' };
}

// ---------- alimentos ----------
/** Valores por 100 g (ou 100 ml). */
export type Alimento = Macros & {
  ref: string;
  nome: string;
  marca?: string | null;
  fibra?: number;
  /** porção comum, para já abrir na quantidade certa */
  porcao?: number | null;
  medidas?: Medida[];
  /** unidade da base: valores por 100 g ou por 100 ml (rótulo de bebida) */
  unidade?: 'g' | 'ml';
  fonte: 'TACO' | 'IBGE' | 'USDA' | 'Open Food Facts' | 'Você' | 'Receita';
};
/** Uma unidade da medida e quanto ela pesa (g, ou ml quando a base do alimento é ml). */
export type Medida = { nome: string; g: number };

/** Medidas caseiras aproximadas dos alimentos mais comuns (a pessoa pode criar a dela). */
export const MEDIDAS: Record<string, Medida[]> = {
  t1: [{ nome: 'colher de sopa cheia', g: 25 }],
  t3: [{ nome: 'colher de sopa cheia', g: 25 }],
  t561: [{ nome: 'concha', g: 100 }, { nome: 'colher de sopa', g: 20 }],
  t567: [{ nome: 'concha', g: 100 }, { nome: 'colher de sopa', g: 20 }],
  t53: [{ nome: 'pão', g: 50 }],
  t52: [{ nome: 'fatia', g: 25 }],
  t410: [{ nome: 'filé médio', g: 100 }],
  t488: [{ nome: 'ovo', g: 50 }],
  t490: [{ nome: 'ovo', g: 50 }],
  t157: [{ nome: 'tomate', g: 100 }],
  t486: [{ nome: 'clara', g: 33 }],
  t182: [{ nome: 'banana', g: 70 }],
  t179: [{ nome: 'banana', g: 85 }],
  t222: [{ nome: 'maçã', g: 130 }],
  t7: [{ nome: 'colher de sopa', g: 15 }],
  t260: [{ nome: 'colher de sopa', g: 8 }],
  t448: [{ nome: 'pote', g: 170 }],
  t471: [{ nome: 'xícara', g: 150 }],
  u1: [{ nome: 'copo', g: 200 }],
  u2: [{ nome: 'copo', g: 200 }],
  u3: [{ nome: 'copo', g: 200 }],
  u4: [{ nome: 'pegador', g: 110 }],
  u5: [{ nome: 'dose', g: 30 }],
  u6: [{ nome: 'colher de sopa', g: 15 }],
  'i8570107': [{ nome: 'colher de servir', g: 60 }, { nome: 'prato raso', g: 250 }],
  'i8579006': [{ nome: 'prato raso', g: 250 }],
  'i8505401': [{ nome: 'colher de servir', g: 50 }],
  'i8579004': [{ nome: 'colher de servir', g: 60 }],
  'i8579005': [{ nome: 'colher de servir', g: 60 }],
  'i8507401': [{ nome: 'colher de servir', g: 60 }],
  'i8506301': [{ nome: 'colher de servir', g: 60 }, { nome: 'prato raso', g: 250 }],
  'i8502701': [{ nome: 'colher de servir', g: 60 }, { nome: 'prato raso', g: 250 }],
  'i8501402': [{ nome: 'espiga', g: 100 }],
  'i6300707': [{ nome: 'colher de servir', g: 60 }],
  'i8500919': [{ nome: 'pegador', g: 110 }, { nome: 'prato raso', g: 250 }],
  'i6503401-8': [{ nome: 'pegador', g: 110 }],
  'i6503401-9': [{ nome: 'pegador', g: 110 }],
  'i6503401-10': [{ nome: 'pegador', g: 110 }],
  'i6504802': [{ nome: 'pacote preparado', g: 185 }],
  'i8500906': [{ nome: 'unidade', g: 60 }],
  'i8500909': [{ nome: 'escumadeira', g: 90 }],
  'i8500913': [{ nome: 'unidade', g: 80 }],
  'i6503501': [{ nome: 'colher de servir', g: 60 }],
  'i8501503': [{ nome: 'colher de sopa', g: 8 }, { nome: 'punhado', g: 25 }],
  'i6400401-4': [{ nome: 'unidade média', g: 150 }],
  'i6400401-5': [{ nome: 'porção', g: 100 }],
  'i6400501-2': [{ nome: 'pedaço', g: 70 }],
  'i8506601': [{ nome: 'colher de servir', g: 60 }],
  'i8500218': [{ nome: 'fatia', g: 80 }],
  'i8500217': [{ nome: 'colher de servir', g: 60 }],
  'i8507001': [{ nome: 'colher de servir', g: 60 }],
  'i8503203': [{ nome: 'concha', g: 130 }, { nome: 'cumbuca', g: 250 }],
  'i6301603': [{ nome: 'concha', g: 100 }],
  'i6303001': [{ nome: 'colher de servir', g: 50 }],
  'i6503605': [{ nome: 'colher de servir', g: 50 }],
  'i6500301': [{ nome: 'colher de sopa', g: 10 }],
  'i6504601': [{ nome: 'colher de sopa', g: 12 }],
  'i6501301': [{ nome: 'colher de sopa', g: 8 }],
  'i6501510': [{ nome: 'colher de sopa', g: 12 }],
  'i6501516': [{ nome: 'colher de sopa', g: 15 }],
  'i6501505': [{ nome: 'taça', g: 120 }],
  'i6304201': [{ nome: 'xícara', g: 10 }],
  'i8506001': [{ nome: 'colher de sopa', g: 15 }],
  'i6600501': [{ nome: 'punhado', g: 25 }],
  'i6600601': [{ nome: 'punhado', g: 25 }],
  'i6602201': [{ nome: 'punhado', g: 25 }],
  'i6600301': [{ nome: 'unidade', g: 10 }],
  'i6700304': [{ nome: 'colher de servir', g: 40 }],
  'i6704201-7': [{ nome: 'unidade', g: 40 }],
  'i6704201-2': [{ nome: 'unidade', g: 40 }],
  'i6705001-7': [{ nome: 'colher de servir', g: 40 }],
  'i8578404': [{ nome: 'colher de servir', g: 40 }],
  'i6704101-7': [{ nome: 'colher de servir', g: 40 }],
  'i6704301-2': [{ nome: 'colher de servir', g: 40 }],
  'i6705201-2': [{ nome: 'colher de servir', g: 40 }],
  'i6705201-7': [{ nome: 'colher de servir', g: 40 }],
  'i6705401-7': [{ nome: 'colher de servir', g: 40 }],
  'i6401101-7': [{ nome: 'colher de servir', g: 40 }],
  'i6401201-7': [{ nome: 'colher de servir', g: 40 }],
  'i6700901-7': [{ nome: 'colher de servir', g: 40 }],
  'i6705701-7': [{ nome: 'colher de sopa', g: 15 }],
  'i6700701-2': [{ nome: 'colher de servir', g: 40 }],
  'i6701704-7': [{ nome: 'colher de servir', g: 40 }],
  'i6700601-7': [{ nome: 'colher de servir', g: 40 }],
  'i6701401-7': [{ nome: 'colher de servir', g: 40 }],
  'i6704409-2': [{ nome: 'colher de servir', g: 40 }],
  'i6702301': [{ nome: 'unidade', g: 120 }],
  'i6705301': [{ nome: 'unidade', g: 10 }, { nome: 'xícara', g: 70 }],
  'i7700602': [{ nome: 'unidade', g: 8 }, { nome: 'colher de sopa', g: 20 }],
  'i7700701': [{ nome: 'unidade', g: 15 }],
  'i7704001': [{ nome: 'colher de sopa', g: 15 }],
  'i7010301': [{ nome: 'unidade', g: 10 }],
  'i8508401': [{ nome: 'prato', g: 80 }],
  'i8508403': [{ nome: 'colher de servir', g: 50 }],
  'i8500802': [{ nome: 'colher de servir', g: 60 }],
  'i6803912': [{ nome: 'colher de sopa', g: 15 }],
  'i6804501': [{ nome: 'unidade', g: 8 }],
  'i6807401': [{ nome: 'unidade', g: 110 }],
  'i6809901': [{ nome: 'xícara', g: 140 }],
  'i8507801': [{ nome: 'tigela 300 ml', g: 300 }, { nome: 'tigela 500 ml', g: 500 }],
  'i8504401': [{ nome: 'taça', g: 150 }],
  'i6902401': [{ nome: 'punhado', g: 30 }],
  'i7104301-7': [{ nome: 'colher de servir', g: 60 }, { nome: 'colher de sopa', g: 25 }],
  'i7104301-8': [{ nome: 'colher de servir', g: 60 }],
  'i8100201-4': [{ nome: 'pedaço', g: 60 }],
  'i8100201-5': [{ nome: 'pedaço', g: 60 }],
  'i8500213': [{ nome: 'colher de servir', g: 50 }],
  'i8503801': [{ nome: 'fatia', g: 35 }, { nome: 'porção', g: 150 }],
  'i7702604': [{ nome: 'unidade', g: 30 }],
  'i8571110': [{ nome: 'colher de servir', g: 70 }],
  'i8571111': [{ nome: 'colher de servir', g: 70 }],
  'i7102801': [{ nome: 'pedaço', g: 60 }],
  'i7101901-2': [{ nome: 'fatia', g: 40 }],
  'i7105601-4': [{ nome: 'pedaço', g: 100 }],
  'i7105402-4': [{ nome: 'pedaço', g: 100 }],
  'i7107204': [{ nome: 'concha', g: 130 }],
  'i8500210': [{ nome: 'pedaço', g: 10 }],
  'i8101005': [{ nome: 'fatia', g: 10 }],
  'i7104101-4': [{ nome: 'pedaço', g: 100 }],
  'i7104101-5': [{ nome: 'pedaço', g: 100 }],
  'i7800302-5': [{ nome: 'pedaço', g: 80 }],
  'i7800302-13': [{ nome: 'pedaço', g: 80 }],
  'i7800401-8': [{ nome: 'porção', g: 120 }],
  'i7800401-9': [{ nome: 'porção', g: 120 }],
  'i7800402-5': [{ nome: 'filé médio', g: 100 }],
  'i7800701-4': [{ nome: 'unidade', g: 35 }],
  'i7800701-5': [{ nome: 'unidade', g: 35 }],
  'i7801101-2': [{ nome: 'colher de servir', g: 60 }],
  'i7801301-2': [{ nome: 'unidade', g: 30 }],
  'i7800901-2': [{ nome: 'unidade', g: 25 }],
  'i8571113': [{ nome: 'colher de servir', g: 70 }],
  'i8571112': [{ nome: 'colher de servir', g: 70 }],
  'i7802901-4': [{ nome: 'unidade', g: 22 }],
  'i7802902-4': [{ nome: 'unidade', g: 100 }],
  'i8101101-3': [{ nome: 'unidade', g: 56 }],
  'i7801801-4': [{ nome: 'fatia grossa', g: 40 }],
  'i8102801': [{ nome: 'fatia', g: 15 }],
  'i7802701-4': [{ nome: 'fatia', g: 50 }],
  'i7802702-4': [{ nome: 'fatia', g: 30 }],
  'i7803001-5': [{ nome: 'unidade', g: 70 }],
  'i7803913-4': [{ nome: 'pedaço', g: 100 }],
  'i8102101-2': [{ nome: 'unidade', g: 50 }],
  'i7702801': [{ nome: 'unidade', g: 35 }],
  'i8102204-4': [{ nome: 'gomo', g: 60 }],
  'i8102501-2': [{ nome: 'fatia', g: 10 }],
  'i8104001': [{ nome: 'colher de sopa', g: 15 }],
  'i7400101-3': [{ nome: 'filé médio', g: 120 }],
  'i7400101-5': [{ nome: 'filé médio', g: 120 }],
  'i7400101-6': [{ nome: 'filé médio', g: 120 }],
  'i7400101-13': [{ nome: 'posta', g: 150 }],
  'i8507101': [{ nome: 'concha', g: 130 }],
  'i8506401': [{ nome: 'concha', g: 130 }],
  'i7260101-7': [{ nome: 'unidade média', g: 10 }, { nome: 'porção', g: 100 }],
  'i7260101-6': [{ nome: 'unidade', g: 20 }],
  'i7265101-6': [{ nome: 'anel', g: 10 }, { nome: 'porção', g: 100 }],
  'i7261101-2': [{ nome: 'colher de sopa', g: 20 }],
  'i7264101-2': [{ nome: 'unidade', g: 12 }],
  'i8505701': [{ nome: 'colher de servir', g: 60 }],
  'i8504201': [{ nome: 'peça', g: 25 }],
  'i7706302': [{ nome: 'lata drenada', g: 120 }, { nome: 'colher de sopa', g: 20 }],
  'i7803301-11': [{ nome: 'ovo', g: 55 }],
  'i7803501-2': [{ nome: 'unidade', g: 10 }],
  'i8506501': [{ nome: 'unidade (2 ovos)', g: 110 }],
  'i8507701': [{ nome: 'xícara', g: 150 }],
  'i7902303': [{ nome: 'copo', g: 200 }],
  'i7902301': [{ nome: 'copo', g: 200 }],
  'i7901201': [{ nome: 'pote', g: 170 }],
  'i7901401': [{ nome: 'pote', g: 170 }],
  'i7901505': [{ nome: 'colher de sopa', g: 12 }],
  'i7902005': [{ nome: 'espeto', g: 60 }, { nome: 'fatia', g: 30 }],
  'i7902501': [{ nome: 'fatia', g: 20 }],
  'i7903301': [{ nome: 'colher de sopa', g: 15 }],
  'i7902801': [{ nome: 'unidade', g: 17 }],
  'i7902403': [{ nome: 'colher de sopa', g: 8 }],
  'i7901901': [{ nome: 'fatia', g: 30 }],
  'i7906001': [{ nome: 'fatia', g: 30 }],
  'i7906201': [{ nome: 'fatia', g: 30 }],
  'i8500503': [{ nome: 'copo', g: 200 }],
  'i8500504': [{ nome: 'copo', g: 200 }],
  'i8500506': [{ nome: 'copo', g: 200 }],
  'i8500505': [{ nome: 'copo', g: 200 }],
  'i8500507': [{ nome: 'copo', g: 200 }],
  'i6907501': [{ nome: 'copo 300 ml', g: 300 }],
  'i8501303': [{ nome: 'xícara', g: 150 }, { nome: 'copo', g: 200 }],
  'i8501305': [{ nome: 'xícara', g: 150 }],
  'i8501304': [{ nome: 'xícara pequena', g: 50 }],
  'i8000103': [{ nome: 'unidade', g: 50 }],
  'i8000201': [{ nome: 'unidade', g: 60 }],
  'i8006601': [{ nome: 'fatia', g: 25 }],
  'i8000237': [{ nome: 'unidade', g: 20 }],
  'i8000240': [{ nome: 'unidade', g: 60 }],
  'i8003902': [{ nome: 'unidade', g: 50 }],
  'i8000234': [{ nome: 'fatia', g: 80 }],
  'i6907401': [{ nome: 'unidade', g: 60 }],
  'i8570328': [{ nome: 'pão francês', g: 60 }],
  'i8570330': [{ nome: 'unidade', g: 100 }],
  'i8500313': [{ nome: 'unidade', g: 100 }],
  'i8500302': [{ nome: 'unidade', g: 150 }],
  'i8500303': [{ nome: 'unidade', g: 110 }],
  'i8500304': [{ nome: 'unidade', g: 130 }],
  'i8500305': [{ nome: 'unidade', g: 160 }],
  'i8500307': [{ nome: 'unidade', g: 150 }],
  'i8500308': [{ nome: 'unidade', g: 180 }],
  'i8500323': [{ nome: 'unidade', g: 130 }],
  'i8500315': [{ nome: 'unidade', g: 90 }],
  'i8500317': [{ nome: 'unidade', g: 90 }],
  'i8500319': [{ nome: 'unidade', g: 90 }],
  'i8500914': [{ nome: 'fatia', g: 110 }],
  'i8500917': [{ nome: 'fatia', g: 130 }],
  'i8500910': [{ nome: 'unidade', g: 200 }],
  'i8500223': [{ nome: 'unidade', g: 80 }],
  'i8500226': [{ nome: 'unidade', g: 80 }],
  'i8500224': [{ nome: 'unidade', g: 80 }],
  'i8500227': [{ nome: 'unidade', g: 80 }],
  'i8500207': [{ nome: 'unidade', g: 60 }],
  'i8500232': [{ nome: 'unidade', g: 30 }],
  'i8500228': [{ nome: 'unidade', g: 40 }],
  'i8003601': [{ nome: 'fatia', g: 120 }],
  'i8506801': [{ nome: 'fatia', g: 100 }],
  'i8506901': [{ nome: 'colher de servir', g: 60 }],
  'i7801407': [{ nome: 'concha', g: 130 }, { nome: 'prato fundo', g: 325 }],
  'i8504501': [{ nome: 'concha', g: 130 }, { nome: 'prato fundo', g: 325 }],
  'i8507301': [{ nome: 'concha', g: 130 }, { nome: 'prato fundo', g: 325 }],
  'i8002227': [{ nome: 'pacote pequeno', g: 45 }],
  'i8002236': [{ nome: 'unidade', g: 6 }],
  'i8004809': [{ nome: 'unidade', g: 40 }],
  'i8004201': [{ nome: 'fatia', g: 60 }],
  'i8004001': [{ nome: 'fatia', g: 60 }],
  'i8010601': [{ nome: 'fatia', g: 60 }],
  'i8004601': [{ nome: 'fatia', g: 60 }],
  'i8004701': [{ nome: 'unidade', g: 50 }],
  'i8003701': [{ nome: 'unidade', g: 80 }],
  'i6905001': [{ nome: 'unidade', g: 75 }],
  'i8003702': [{ nome: 'unidade', g: 20 }],
  'i6903801': [{ nome: 'unidade', g: 100 }],
  'i6903701': [{ nome: 'unidade', g: 60 }],
  'i6903601': [{ nome: 'unidade', g: 20 }],
  'i6902601': [{ nome: 'fatia', g: 100 }],
  'i6906001': [{ nome: 'taça', g: 120 }],
  'i6904202': [{ nome: 'porção', g: 100 }],
  'i6904203': [{ nome: 'colher de sopa', g: 25 }],
  'i6903901': [{ nome: 'unidade', g: 40 }],
  'i6908501': [{ nome: 'unidade', g: 10 }],
  'i6905901': [{ nome: 'unidade', g: 30 }],
  'i6900904': [{ nome: 'unidade', g: 30 }],
  'i6905801': [{ nome: 'pedaço', g: 30 }],
  'i6910002': [{ nome: 'quadradinho', g: 7 }],
  'i6900610': [{ nome: 'unidade', g: 5 }],
  'i6900603': [{ nome: 'unidade', g: 5 }],
  'i6900601': [{ nome: 'unidade', g: 3 }],
  'i6905401': [{ nome: 'unidade', g: 20 }],
  'i6900502': [{ nome: 'unidade', g: 60 }],
  'i6901001': [{ nome: 'colher de sopa', g: 20 }],
  'i6907901': [{ nome: 'colher de sopa', g: 20 }],
  'i6907201': [{ nome: 'unidade', g: 22 }],
  'i7004802': [{ nome: 'colher de sopa', g: 15 }, { nome: 'sachê', g: 7 }],
  'i7001501': [{ nome: 'colher de sopa', g: 15 }],
  'i7010401': [{ nome: 'colher de sopa', g: 12 }],
  'i7079202': [{ nome: 'colher de sopa', g: 15 }],
  'i7904201': [{ nome: 'ponta de faca', g: 5 }, { nome: 'colher de sopa', g: 12 }],
  'i6901801': [{ nome: 'gota', g: 0.05 }],
  'i8200801': [{ nome: 'lata', g: 350 }, { nome: 'copo', g: 200 }],
  'i8200505': [{ nome: 'lata', g: 350 }, { nome: 'copo', g: 200 }],
  'i8205901': [{ nome: 'lata', g: 250 }],
  'i8300201': [{ nome: 'caneca', g: 300 }],
  'i8304301': [{ nome: 'lata', g: 350 }],
  'i8302415': [{ nome: 'taça', g: 150 }],
  'i8301201': [{ nome: 'taça', g: 120 }],
  'i8301001': [{ nome: 'dose', g: 50 }],
  'i8300801': [{ nome: 'dose', g: 50 }],
  'i8301901': [{ nome: 'dose', g: 30 }],
  'i8202804': [{ nome: 'cuia', g: 200 }],
  'i8500402': [{ nome: 'copo', g: 200 }],
  'i8500403': [{ nome: 'copo', g: 200 }],
  'i8500413': [{ nome: 'copo', g: 200 }],
  'i8500414': [{ nome: 'copo', g: 200 }],
  'i8500416': [{ nome: 'copo', g: 200 }],
  'i8500406': [{ nome: 'copo', g: 200 }],
  'i8500411': [{ nome: 'copo', g: 200 }],
  'i8500601': [{ nome: 'copo', g: 200 }],
  'i8502301': [{ nome: 'prato fundo', g: 250 }, { nome: 'colher de sopa', g: 25 }],
  'i6801101-5': [{ nome: 'unidade', g: 70 }],
};

/** Quantos gramas tem 1 ml. null = não é líquido (não oferece ml). Só óleo, mel e leite condensado fogem de 1. */
export function gramasPorMl(a: Pick<Alimento, 'nome' | 'fonte' | 'unidade'>): number | null {
  if (a.unidade === 'ml') return 1;
  const t = semAcento(a.nome);
  if (a.fonte === 'Receita') return null;
  if (a.fonte === 'TACO' || a.fonte === 'IBGE' || a.fonte === 'USDA') {
    if (/\bpo\b|farinha|concentrado|queijo|pao|bolo|canjica|biscoito|chocolate|barra|creme/.test(t)) return null;
    if (/^(oleo|azeite)/.test(t)) return 0.92;
    if (/^mel\b/.test(t)) return 1.4;
    if (/^leite condensado/.test(t)) return 1.3;
    return /^(leite|suco|refresco|refrigerante|cerveja|chope|vinho|espumante|caipirinha|uisque|vodca|licor|energetico|agua de coco|cafe|cappuccino|chimarrao|cha|bebida|caldo de cana|iogurte|vitamina|milk shake|canja|sopa|caldo verde|caldo de feijao)\b/.test(t) ? 1 : null;
  }
  return 1; // digitado ou lido no código: a pessoa escolhe
}
/** Unidades que dá para usar com o alimento; a primeira é a que abre. */
export function unidadesDe(a: Alimento, minhas: Medida[] = []): Medida[] {
  const nomes = new Set(minhas.map((m) => m.nome));
  const base: Medida[] = a.unidade === 'ml' ? [{ nome: 'ml', g: 1 }] : [{ nome: 'g', g: 1 }];
  const ml = a.unidade === 'ml' ? null : gramasPorMl(a);
  if (ml) base.push({ nome: 'ml', g: ml });
  return [...minhas, ...(a.medidas ?? []).filter((m) => !nomes.has(m.nome)), ...base];
}
/** "2 × fatia · 50 g", "200 ml", "150 g" */
export function textoQtd(x: { gramas: number; medida?: string | null; n?: number | null; unidade?: string | null }): string {
  const u = x.unidade ?? 'g';
  if (x.medida && x.n && x.medida !== 'g' && x.medida !== 'ml') return `${gr(x.n)} × ${x.medida} · ${gr(x.gramas)} ${u}`;
  return x.medida === 'ml' && x.n ? `${gr(x.n)} ml` : `${gr(x.gramas)} ${u}`;
}
/** Calorias pelos macros: 4 por grama de proteína e carbo, 9 de gordura. */
export const kcalDosMacros = (m: { p: number; c: number; g: number }) => Math.round(m.p * 4 + m.c * 4 + m.g * 9);

export const ALIM: Alimento[] = ALIMENTOS.map(([ref, nome, kcal, p, c, g, fibra]) => ({
  ref,
  nome,
  kcal,
  p,
  c,
  g,
  fibra,
  medidas: MEDIDAS[ref],
  porcao: MEDIDAS[ref]?.[0].g ?? null,
  fonte: ref[0] === 't' ? 'TACO' : ref[0] === 'i' ? 'IBGE' : 'USDA',
}));
const porRef = new Map(ALIM.map((a) => [a.ref, a]));
export const alimentoDaTabela = (ref: string) => porRef.get(ref) ?? null;

export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Os do dia a dia aparecem primeiro na busca. */
const COMUNS = new Set(
 ('t138 t139 t242 t272 t261 t256 t423 t63 t20 t338 t430 t246 t473 i6801101-5 i8502301 t1 t3 t561 t567 t53 t52 t410 t488 t490 t157 t486 t182 t179 t222 t7 t260 t448 t471 u1 u2 u3 u4 u5 u6 t88 t91 t93 t129 t140 t8 t13 t16 t39 t533 t551 t131 t235 t236 t164 t163 t226 t239 t200 t214 t215 t251 t256 t78 t109 t110 t100 t142 t152 t261 t463 t461 t467 t469 t468 t451 t455 t377 t370 t346 t381 t326 t408 t396 t406 t411 t386 t56 t58 t442 t417 t424 t439 t317 t318 t277 t478 t480 t481 t474 t501 t495 t507 t518 t540 t537 t538 t542 t556 t579 t588 t589 t590 t577 t61 t47 t241 t90 t491 t494 u8 u9 u11 u12 u13 u14 u16 i8570107 i8506301 i8502701 i8500919 i6503401-8 i6504802 i8500913 i6503501 i8501503 i6400401-4 i6400501-2 i8500217 i8503203 i6503605 i6500301 i6600501 i6602201 i6704201-7 i6705001-7 i6705201-2 i6700901-7 i6701704-7 i6705301 i8508401 i8508403 i8500802 i8507801 i8504401 i7104301-7 i8100201-4 i8503801 i7702604 i8571110 i8500210 i8101005 i7800302-5 i7800701-4 i7801101-2 i8571113 i7802901-4 i7801801-4 i8102801 i8102101-2 i7400101-3 i7400101-5 i7260101-7 i8504201 i7706302 i7803301-11 i7803501-2 i8506501 i7902303 i7901201 i7902005 i7902501 i7902403 i7906001 i8500503 i6907501 i8501303 i8501305 i8501304 i8000103 i8006601 i8000237 i8000240 i8000234 i8570328 i8570330 i8500313 i8500302 i8500303 i8500304 i8500323 i8500914 i8500917 i8500223 i8500226 i8500227 i8003601 i7801407 i8504501 i8507301 i8002227 i8002236 i8004201 i8004601 i6905001 i6903601 i6902601 i6906001 i6900603 i6900502 i6901001 i6907201 i7004802 i7001501 i7079202 i8200801 i8205901 i8302415 i8500402 i8500403 i8500414').split(' '),
);
/** O primeiro palpite de cada palavra curta: "arroz" é arroz branco, "pão" é pão francês. */
const PRIMEIROS = new Set('t3 t561 t53 t488 t490 t410 t182 t222 u1 t471 u4 t463 t448 t91 t157 t78 t377 i7104301-7 t551 t214 t109 t7 t478 t242 t272 t261 t256 t468 t423 t494 t157 t63'.split(' '));
/** Carnes em que a palavra procurada não abre o nome ("frango" → peito de frango). */
const PROTEINAS = new Set(['t410', 't377', 't463', 't468']);
/** Outros nomes que as pessoas digitam. */
const SINONIMOS: [RegExp, string][] = [
  [/mozarela|mucarela/, 'mussarela mucarela mozarela'],
  [/tangerina|mexerica/, 'mexerica bergamota tangerina ponkan'],
  [/mandioca/, 'aipim macaxeira'],
  [/^abobora/, 'jerimum moranga'],
  [/batata baroa/, 'mandioquinha salsa'],
  [/patinho|contra-file|alcatra/, 'bife'],
  [/^refrigerante cola/, 'coca coca-cola pepsi'],
  [/^refrigerante zero/, 'coca zero coca-cola'],
  [/^refrigerante laranja/, 'fanta'],
  [/^peito de frango/, 'file'],
  [/^peito de frango sem pele cozido/, 'desfiado'],
  [/^cuscuz de milho/, 'cuscuz flocao'],
  [/^pao frances/, 'pao de sal cacetinho pao careca'],
  [/^(goma de )?tapioca/, 'beiju'],
  [/^esfirra/, 'esfiha'],
  [/^quibe/, 'kibe'],
  [/^cachorro-quente/, 'hot dog'],
  [/^cheeseburger/, 'x-salada xburguer sanduiche lanche'],
  [/^hamburguer \(sand/, 'lanche'],
  [/^x-egg/, 'x-tudo sanduiche'],
  [/^misto/, 'pao com queijo e presunto'],
  [/^panqueca/, 'crepe'],
  [/^peixe de agua doce/, 'tilapia tambaqui traira'],
  [/^ovo mexido/, 'ovos mexidos'],
  [/^guariroba/, 'gueroba gariroba palmito amargo'],
  [/^cogumelo/, 'champignon shimeji'],
  [/^feijao-de-corda/, 'feijao verde macassar'],
  [/^macarrao/, 'espaguete massa'],
  [/^macarrao com carne/, 'bolonhesa'],
  [/^pasta de amendoim/, 'manteiga de amendoim'],
  [/^whey/, 'proteina em po suplemento'],
  [/^bebida isotonica/, 'gatorade powerade'],
  [/^energetico/, 'red bull monster'],
  [/^acai/, 'acai na tigela'],
  [/^salgadinho de pacote/, 'chips doritos cheetos'],
  [/^carne de soja/, 'pts'],
  [/^castanha-do-brasil/, 'castanha do para'],
  [/^mirtilo/, 'blueberry'],
  [/^cappuccino/, 'capuccino'],
  [/^cachaca/, 'pinga'],
  [/^chope/, 'chopp'],
  [/^uisque/, 'whisky'],
  [/^espumante/, 'champanhe'],
  [/^picole/, 'sorvete'],
  [/^bolinho de chuva/, 'bolinho frito'],
  [/^leite integral$/, 'leite de vaca'],
  [/^estrogonofe/, 'strogonoff'],
  [/^soja queijo/, 'tofu'],
  [/^biscoito/, 'bolacha'],
  [/^achocolatado/, 'toddy nescau'],
  [/^leite achocolatado/, 'toddynho'],
  [/^caldo de cana/, 'garapa'],
  [/^canjica/, 'mungunza'],
  [/^charque|^carne (seca|de sol)/, 'jaba'],
  [/^pinha/, 'fruta do conde ata'],
  [/^arroz carreteiro/, 'maria isabel'],
  [/^pao frances/, 'paozinho'],
  [/^costela de porco/, 'costelinha'],
  [/^barra de cereais/, 'barrinha'],
  [/^bacon/, 'beicon'],
  [/^iogurte/, 'danone'],
  [/^enroladinho/, 'salsicha queijo presunto'],
  [/^bomba/, 'chocolate'],
  [/^sopa|^canja|^caldo verde/, 'sopa caldo'],
];
const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'e', 'a', 'o', 'no', 'na', 'em', 'ao']);
const palavras = (t: string) => t.split(/[^a-z0-9%]+/).filter(Boolean);
const semFinal = (w: string) => w.replace(/s$/, '').replace(/[ao]$/, '');
/** Como a palavra soa: k/qu/c, ss/ç/z, ch/x, h mudo e letra dobrada ficam iguais. */
export const som = (w: string) =>
  w
    .replace(/ph/g, 'f')
    .replace(/sh|ch/g, 'x')
    .replace(/qu(?=[ei])|q|ck|c(?![eih])/g, 'k')
    .replace(/sc(?=[ei])|c(?=[ei])|z/g, 's')
    .replace(/g(?=[ei])/g, 'j')
    .replace(/gu(?=[ei])/g, 'g')
    .replace(/(^|[^ln])h/g, '$1')
    .replace(/w/g, 'v')
    .replace(/y/g, 'i')
    .replace(/n(?=[pb])/g, 'm')
    .replace(/(aum|aun)$/, 'ao')
    .replace(/(.)\1+/g, '$1');
/** Quantas letras de diferença entre o que foi digitado e o começo da palavra (troca de vizinhas conta 1). Passou de `max`, desiste. */
function erros(x: string, w: string, max: number): number {
  const a = x, b = w.slice(0, x.length + max);
  let antes: number[] = [], ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const at = [i];
    for (let j = 1; j <= b.length; j++) {
      at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) at[j] = Math.min(at[j], antes[j - 2] + 1);
    }
    if (Math.min(...at) > max) return max + 1;
    antes = ant;
    ant = at;
  }
  return Math.min(...ant);
}
type Indice = { a: Alimento; t: string; doNome: number; primeira: string; primeiraSom: string; junto: string; pal: string[]; sons: string[] };
const indexar = (a: Alimento, t: string, doNome = 99): Indice => {
  const pal = palavras(t);
  return { a, t, doNome, primeira: pal[0] ?? '', primeiraSom: som(pal[0] ?? ''), junto: pal.join(''), pal, sons: pal.map(som) };
};
const indice = ALIM.map((a) => {
  const t = semAcento(a.nome);
  return indexar(a, [t, ...SINONIMOS.filter(([r]) => r.test(t)).map(([, x]) => x)].join(' '), palavras(t).length);
});

/** Pontos de uma palavra digitada num alimento; 0 = não tem. Certinha vale mais que parecida. */
function pontos(x: string, xs: string, d: Indice, solto: boolean): number {
  const raiz = x.length > 4 ? semFinal(x) : x;
  let i = d.pal.findIndex((w) => w === x);
  if (i < 0) i = d.pal.findIndex((w) => w.startsWith(raiz));
  const lugar = (j: number) => Math.min(j, 5) + (j >= d.doNome ? 2 : 0); // nome vale mais que apelido
  const inteira = (w: string, y: string) => (w === y ? 4 : semFinal(w) === semFinal(y) ? 3 : 0);
  if (i >= 0) return 10 - lugar(i) + inteira(d.pal[i], x);
  if (x.length > 2 && xs.length > 1) {
    const raizS = xs.length > 4 ? semFinal(xs) : xs;
    i = d.sons.findIndex((w) => w === xs);
    if (i < 0) i = d.sons.findIndex((w) => w.startsWith(raizS));
    if (i >= 0) return 8 - lugar(i) + inteira(d.sons[i], xs);
    if (d.t.includes(raiz)) return 2;
    if (x.length > 6 && d.junto.includes(x)) return x.length;
  }
  if (!solto || xs.length < 4) return 0;
  const max = xs.length > 5 ? 2 : 1;
  let melhor = 0;
  d.sons.forEach((w, j) => {
    if (w.length < 3) return;
    if (w[0] !== xs[0] && w[1] !== xs[1]) return;
    const e = erros(xs, w, max);
    if (e <= max) melhor = Math.max(melhor, 10 - e * 4 - Math.min(j, 3) * 0.5 - (w[0] === xs[0] ? 0 : 1) - Math.abs(w.length - xs.length) * 0.15);
  });
  return Math.max(0, melhor);
}

/**
 * Busca a cada letra. Não liga para acento, ordem, plural, grafia (kibe/quibe, mussarela/muçarela) nem letra errada.
 * O que a pessoa já usa (`usados`) vem antes, depois o do dia a dia. Se uma palavra não existir em nada, ela não trava o resto.
 */
export function buscar(texto: string, extras: Alimento[] = [], max = 40, usados: string[] = []): Alimento[] {
  const todas = palavras(semAcento(texto));
  const uteis = todas.filter((x) => !VAZIAS.has(x));
  const termos = (uteis.length ? uteis : todas).map((x) => [x, som(x)] as const);
  if (!termos.length) return [];
  const meus = new Set(extras.map((a) => a.ref));
  const jaUsa = new Set(usados);
  const lista = [...extras.map((a) => indexar(a, semAcento(`${a.nome} ${a.marca ?? ''}`))), ...indice];
  const rodar = (solto: boolean, parcial: boolean) =>
    lista
      .flatMap((d) => {
        let n = 0, achou = 0;
        for (const [x, xs] of termos) {
          const p = pontos(x, xs, d, solto);
          if (p) achou++;
          else if (!parcial) return [];
          n += p;
        }
        if (!achou) return [];
        n -= (termos.length - achou) * 12;
        if (d.primeira === termos[0][0] || d.primeiraSom === termos[0][1]) n += 5;
        if (jaUsa.has(d.a.ref)) n += 8;
        if (meus.has(d.a.ref)) n += 5;
        else if (COMUNS.has(d.a.ref)) n += 6;
        if (PRIMEIROS.has(d.a.ref) && (d.primeira.startsWith(termos[0][0]) || d.primeiraSom.startsWith(termos[0][1]) || PROTEINAS.has(d.a.ref))) n += 3;
        if (/\bcrua?s?\b/.test(d.t)) n -= 4;
        return [{ a: d.a, n: n - d.a.nome.length / 60 }];
      })
      .sort((p, q) => q.n - p.n)
      .map((x) => x.a);
  const certos = rodar(false, false);
  if (certos.length >= 3) return certos.slice(0, max);
  const vistos = new Set(certos.map((a) => a.ref));
  const perto = rodar(true, false).filter((a) => !vistos.has(a.ref));
  const tudo = [...certos, ...perto];
  return (tudo.length || termos.length < 2 ? tudo : rodar(true, true)).slice(0, max);
}

const uma = (n: number) => Math.round(n * 10) / 10;
export const porcao = (a: Macros, gramas: number): Macros => ({
  kcal: Math.round((a.kcal * gramas) / 100),
  p: uma((a.p * gramas) / 100),
  c: uma((a.c * gramas) / 100),
  g: uma((a.g * gramas) / 100),
});
export const somar = (l: Macros[]): Macros =>
  l.reduce<Macros>((t, x) => ({ kcal: t.kcal + x.kcal, p: uma(t.p + x.p), c: uma(t.c + x.c), g: uma(t.g + x.g) }), { kcal: 0, p: 0, c: 0, g: 0 });

/** Rótulo digitado: valores da porção → por 100 g. */
export const por100 = (m: Macros, porcaoG: number): Macros => {
  const f = 100 / porcaoG;
  return { kcal: Math.round(m.kcal * f), p: uma(m.p * f), c: uma(m.c * f), g: uma(m.g * f) };
};
/** As calorias batem com os macros? (4/4/9, com folga para fibra, álcool e arredondamento) */
export function rotuloEstranho(m: Macros): boolean {
  const e = m.p * 4 + m.c * 4 + m.g * 9;
  return m.kcal > 0 && e > 0 && Math.abs(e - m.kcal) > Math.max(40, m.kcal * 0.35);
}

// ---------- código de barras (Open Food Facts) ----------
type OffProduto = { product_name?: string; product_name_pt?: string; brands?: string; serving_quantity?: number | string; nutriments?: Record<string, number | string | undefined> };
const numero = (v: unknown) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};
/** Produto do Open Food Facts → alimento por 100 g. null se faltar nome ou calorias, ou se os números forem impossíveis. */
export function deOpenFoodFacts(p: OffProduto | null | undefined): Omit<Alimento, 'ref'> | null {
  const nm = (p?.product_name_pt || p?.product_name || '').trim();
  const n = p?.nutriments ?? {};
  const kj = numero(n['energy-kj_100g'] ?? n['energy_100g']);
  const kcal = numero(n['energy-kcal_100g']) ?? (kj != null ? kj / 4.184 : null);
  if (!nm || kcal == null) return null;
  const m = { kcal: Math.round(kcal), p: uma(numero(n.proteins_100g) ?? 0), c: uma(numero(n.carbohydrates_100g) ?? 0), g: uma(numero(n.fat_100g) ?? 0) };
  if (m.kcal > 950 || m.p + m.c + m.g > 105) return null;
  return { nome: nm.slice(0, 80), marca: p?.brands?.split(',')[0]?.trim() || null, ...m, porcao: numero(p?.serving_quantity) || null, fonte: 'Open Food Facts' };
}
/** Dígito verificador de EAN-13, EAN-8 e UPC-A: evita procurar código lido pela metade. */
export function codigoValido(c: string): boolean {
  if (!/^(\d{8}|\d{12,13})$/.test(c)) return false;
  const d = [...c].map(Number);
  const dv = d.pop()!;
  const soma = d.reverse().reduce((s, x, i) => s + x * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10 === dv;
}

// ---------- refeições e dias ----------
export type Refeicao = 'cafe' | 'almoco' | 'lanche' | 'jantar';
export const REFEICOES: { key: Refeicao; nome: string; icone: string }[] = [
  { key: 'cafe', nome: 'Café da manhã', icone: 'cup.and.saucer.fill' },
  { key: 'almoco', nome: 'Almoço', icone: 'fork.knife' },
  { key: 'lanche', nome: 'Lanches', icone: 'takeoutbag.and.cup.and.straw.fill' },
  { key: 'jantar', nome: 'Jantar', icone: 'moon.stars.fill' },
];
export const diaDe = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function mudarDia(dia: string, n: number): string {
  const [y, m, d] = dia.split('-').map(Number);
  return diaDe(new Date(y, m - 1, d + n));
}
export const litros = (ml: number) => `${(ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L`;
export const gr = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 });

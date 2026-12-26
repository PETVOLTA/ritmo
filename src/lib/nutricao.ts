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
  fonte: 'TACO' | 'USDA' | 'Open Food Facts' | 'Você' | 'Receita';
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
};

/** Quantos gramas tem 1 ml. null = não é líquido (não oferece ml). Só óleo, mel e leite condensado fogem de 1. */
export function gramasPorMl(a: Pick<Alimento, 'nome' | 'fonte' | 'unidade'>): number | null {
  if (a.unidade === 'ml') return 1;
  const t = semAcento(a.nome);
  if (a.fonte === 'Receita') return null;
  if (a.fonte === 'TACO' || a.fonte === 'USDA') {
    if (/\bpo\b|farinha|concentrado|queijo|pao|bolo|canjica|biscoito|chocolate/.test(t)) return null;
    if (/^(oleo|azeite)/.test(t)) return 0.92;
    if (/^mel\b/.test(t)) return 1.4;
    if (/^leite condensado/.test(t)) return 1.3;
    return /^(leite|suco|refrigerante|cerveja|agua de coco|cafe|cha|bebida|caldo de cana|iogurte)\b/.test(t) ? 1 : null;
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
  fonte: ref[0] === 't' ? 'TACO' : 'USDA',
}));
const porRef = new Map(ALIM.map((a) => [a.ref, a]));
export const alimentoDaTabela = (ref: string) => porRef.get(ref) ?? null;

export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Os do dia a dia aparecem primeiro na busca. */
const COMUNS = new Set(Object.keys(MEDIDAS));
/** Outros nomes que as pessoas digitam. */
const SINONIMOS: [RegExp, string][] = [
  [/mozarela|mucarela/, 'mussarela mucarela mozarela'],
  [/tangerina|mexerica/, 'mexerica bergamota tangerina'],
  [/^mandioca/, 'aipim macaxeira'],
  [/^abobora/, 'jerimum moranga'],
  [/patinho|contra-file|alcatra/, 'bife'],
  [/^refrigerante cola/, 'coca'],
  [/^peito de frango/, 'file'],
  [/^cuscuz de milho/, 'cuscuz flocao'],
];
const indice = ALIM.map((a) => {
  const t = semAcento(a.nome);
  return { a, t: [t, ...SINONIMOS.filter(([r]) => r.test(t)).map(([, x]) => x)].join(' ') };
});

const semFinal = (w: string) => w.replace(/s$/, '').replace(/[ao]$/, '');
/** Busca que não liga para acento, ordem nem plural simples. Quem é comum e pronto para comer vem antes. */
export function buscar(texto: string, extras: Alimento[] = [], max = 40): Alimento[] {
  const termos = semAcento(texto).split(/[^a-z0-9%]+/).filter((x) => x && !['de', 'da', 'do', 'com', 'e', 'a', 'o'].includes(x)).map((x) => (x.length > 4 ? x.replace(/s$/, '').replace(/[ao]$/, '') : x));
  if (!termos.length) return [];
  const nota = (t: string, ref: string) => {
    const pal = t.split(/[^a-z0-9%]+/);
    let n = 0;
    for (const x of termos) {
      const i = pal.findIndex((w) => w.startsWith(x));
      if (i >= 0) n += 10 - Math.min(i, 5) + (semFinal(pal[i]) === semFinal(x) ? 2 : 0);
      else if (t.includes(x)) n += 2;
      else return -1;
    }
    if (COMUNS.has(ref)) n += 6;
    if (/\bcrua?s?\b/.test(t)) n -= 4;
    return n - t.length / 60;
  };
  const meus = extras.map((a) => ({ a, n: nota(semAcento(`${a.nome} ${a.marca ?? ''}`), a.ref) })).map((x) => ({ ...x, n: x.n < 0 ? x.n : x.n + 5 }));
  return [...meus, ...indice.map((x) => ({ a: x.a, n: nota(x.t, x.a.ref) }))]
    .filter((x) => x.n >= 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, max)
    .map((x) => x.a);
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

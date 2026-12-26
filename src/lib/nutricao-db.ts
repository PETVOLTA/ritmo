// Diário alimentar no aparelho: refeições, água, meus alimentos, receitas e metas. Nada disso sai do iPhone
// (só o número do código de barras é consultado no Open Food Facts).
import { db, emitDataChange, getProfile, kvGet, kvSet, listActivities } from './db';
import { idadeDe } from './metabolismo';
import {
  aguaSugerida,
  alimentoDaTabela,
  codigoValido,
  deOpenFoodFacts,
  mudarDia,
  NUTRI_PADRAO,
  nivelPelosTreinos,
  por100,
  porcao,
  somar,
  textoQtd,
  unidadesDe,
  type Alimento,
  type Corpo,
  type Macros,
  type Medida,
  type NutriConfig,
  type Refeicao,
} from './nutricao';

// ---------- metas ----------
export const getNutri = (): NutriConfig => {
  const salvo = kvGet<Partial<NutriConfig> | null>('nutri', null);
  if (salvo?.nivel) return { ...NUTRI_PADRAO, ...salvo };
  return { ...NUTRI_PADRAO, ...salvo, nivel: sugestaoNivel()?.nivel ?? 'leve' };
};
export function saveNutri(p: Partial<NutriConfig>) {
  kvSet('nutri', { ...getNutri(), ...p });
  emitDataChange();
}
export function getCorpo(): Corpo {
  const p = getProfile();
  return { sexo: p.sex, peso: p.weight, altura: p.heightCm, idade: idadeDe(p.birthDate, p.birthYear) };
}
export const sugestaoNivel = () => nivelPelosTreinos(listActivities().map((a) => a.start_ts));
export const metaAgua = () => getNutri().aguaMl ?? aguaSugerida(getProfile().weight);

// ---------- diário ----------
export type Item = Macros & { id: number; dia: string; refeicao: Refeicao; ref: string; nome: string; gramas: number; ts: number; medida: string | null; n: number | null; unidade: 'g' | 'ml' | null };
/** Quantidade do jeito que a pessoa escolheu: 2 fatias, 200 ml, 150 g. `gramas` é a base da conta. */
export type Qtd = { gramas: number; medida: string; n: number };
export const itensDoDia = (dia: string) => db.getAllSync<Item>('SELECT * FROM nutri_log WHERE dia = ? ORDER BY ts, id', dia);
export const itemDoDiario = (id: number) => db.getFirstSync<Item>('SELECT * FROM nutri_log WHERE id = ?', id);

function inserir(dia: string, refeicao: Refeicao, x: Macros & { ref: string; nome: string; gramas: number; medida?: string | null; n?: number | null; unidade?: string | null }) {
  db.runSync(
    'INSERT INTO nutri_log (dia, refeicao, ref, nome, gramas, kcal, p, c, g, ts, medida, n, unidade) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    dia, refeicao, x.ref, x.nome, x.gramas, x.kcal, x.p, x.c, x.g, Date.now(), x.medida ?? null, x.n ?? null, x.unidade ?? null,
  );
}
export function registrar(dia: string, refeicao: Refeicao, a: Alimento, q: Qtd) {
  inserir(dia, refeicao, { ...porcao(a, q.gramas), ref: a.ref, nome: a.nome, ...q, unidade: a.unidade ?? 'g' });
  emitDataChange();
}
/** Muda a quantidade; se o alimento foi apagado da lista, usa os valores que ficaram registrados. */
export function mudarQuantidade(it: Item, q: Qtd) {
  const a = buscarPorRef(it.ref);
  const x = porcao(a ?? por100(it, it.gramas), q.gramas);
  db.runSync('UPDATE nutri_log SET gramas = ?, kcal = ?, p = ?, c = ?, g = ?, medida = ?, n = ? WHERE id = ?', q.gramas, x.kcal, x.p, x.c, x.g, q.medida, q.n, it.id);
  emitDataChange();
}
export function apagarItem(id: number) {
  db.runSync('DELETE FROM nutri_log WHERE id = ?', id);
  emitDataChange();
}
/** Último dia (antes deste) em que a mesma refeição foi registrada, para repetir com um toque. */
export function ultimaIgual(dia: string, refeicao: Refeicao): { dia: string; itens: Item[] } | null {
  const u = db.getFirstSync<{ dia: string }>('SELECT dia FROM nutri_log WHERE refeicao = ? AND dia < ? AND dia >= ? ORDER BY dia DESC LIMIT 1', refeicao, dia, mudarDia(dia, -14));
  if (!u) return null;
  return { dia: u.dia, itens: itensDoDia(u.dia).filter((i) => i.refeicao === refeicao) };
}
export function repetir(dia: string, refeicao: Refeicao, itens: Item[]) {
  db.withTransactionSync(() => itens.forEach((i) => inserir(dia, refeicao, i)));
  emitDataChange();
}

// ---------- água ----------
export const aguaDoDia = (dia: string) => db.getFirstSync<{ ml: number }>('SELECT ml FROM nutri_agua WHERE dia = ?', dia)?.ml ?? 0;
export function somarAgua(dia: string, ml: number) {
  const v = Math.max(0, Math.min(10000, aguaDoDia(dia) + ml));
  db.runSync('INSERT OR REPLACE INTO nutri_agua (dia, ml) VALUES (?, ?)', dia, v);
  emitDataChange();
}

// ---------- meus alimentos, receitas e favoritos ----------
export type ItemReceita = { ref: string; nome: string; gramas: number; qtd?: string };
type Linha = Macros & { ref: string; nome: string; marca: string | null; porcao: number | null; codigo: string | null; fonte: Alimento['fonte']; itens: string | null; medida: string | null; unidade: 'g' | 'ml' | null };
const deLinha = (l: Linha): Alimento => ({
  ...l,
  unidade: l.unidade ?? 'g',
  medidas: l.porcao ? [{ nome: l.fonte === 'Receita' ? 'receita inteira' : l.medida || 'porção', g: l.porcao }] : undefined,
});
export const meusAlimentos = () => db.getAllSync<Linha>("SELECT * FROM nutri_alimentos ORDER BY ts DESC").map(deLinha);
export const itensDaReceita = (ref: string): ItemReceita[] => {
  const l = db.getFirstSync<Linha>('SELECT * FROM nutri_alimentos WHERE ref = ?', ref);
  return l?.itens ? (JSON.parse(l.itens) as ItemReceita[]) : [];
};
export function buscarPorRef(ref: string): Alimento | null {
  const t = alimentoDaTabela(ref);
  if (t) return t;
  const l = db.getFirstSync<Linha>('SELECT * FROM nutri_alimentos WHERE ref = ?', ref);
  return l ? deLinha(l) : null;
}
export function salvarAlimento(a: Omit<Alimento, 'ref'> & { ref?: string; codigo?: string | null; medida?: string | null; itens?: ItemReceita[] }): Alimento {
  const ref = a.ref ?? (a.codigo ? `b${a.codigo}` : `m${Date.now()}`);
  db.runSync(
    'INSERT OR REPLACE INTO nutri_alimentos (ref, nome, marca, kcal, p, c, g, porcao, codigo, fonte, itens, ts, medida, unidade) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    ref, a.nome, a.marca ?? null, a.kcal, a.p, a.c, a.g, a.porcao ?? null, a.codigo ?? null, a.fonte, a.itens ? JSON.stringify(a.itens) : null, Date.now(), a.medida ?? null, a.unidade ?? 'g',
  );
  emitDataChange();
  return buscarPorRef(ref)!;
}
export function apagarAlimento(ref: string) {
  db.runSync('DELETE FROM nutri_alimentos WHERE ref = ?', ref);
  kvSet('nutriFavoritos', favoritos().filter((x) => x !== ref));
  emitDataChange();
}
/** Refeição montada → receita para usar de novo com um toque. */
export function salvarReceita(nome: string, itens: Item[]): Alimento {
  const total = itens.reduce((s, i) => s + i.gramas, 0);
  return salvarAlimento({ nome, fonte: 'Receita', porcao: total, itens: itens.map((i) => ({ ref: i.ref, nome: i.nome, gramas: i.gramas, qtd: textoQtd(i) })), ...precisa(somar(itens), total) });
}
/** Por 100 g sem arredondar, para a receita inteira dar exatamente a soma dos itens. */
const precisa = (m: Macros, total: number): Macros => ({ kcal: (m.kcal * 100) / total, p: (m.p * 100) / total, c: (m.c * 100) / total, g: (m.g * 100) / total });

export const favoritos = () => kvGet<string[]>('nutriFavoritos', []);
export function favoritar(ref: string) {
  const l = favoritos();
  kvSet('nutriFavoritos', l.includes(ref) ? l.filter((x) => x !== ref) : [ref, ...l]);
  emitDataChange();
}
/** Alimentos usados há pouco, sem repetir, com a última quantidade. */
export function recentes(max = 25): { a: Alimento; q: Qtd }[] {
  return db
    .getAllSync<{ ref: string; gramas: number; medida: string | null; n: number | null }>('SELECT ref, gramas, medida, n, MAX(ts) AS t FROM nutri_log GROUP BY ref ORDER BY t DESC LIMIT ?', max)
    .flatMap((r) => {
      const a = buscarPorRef(r.ref);
      return a ? [{ a, q: r.medida && r.n ? { gramas: r.gramas, medida: r.medida, n: r.n } : { gramas: r.gramas, medida: a.unidade ?? 'g', n: r.gramas } }] : [];
    });
}

// ---------- medidas que a pessoa criou (o copo dela, a fatia do pão dela) ----------
const todasMedidas = () => kvGet<Record<string, Medida[]>>('nutriMedidas', {});
export const minhasMedidas = (ref: string) => todasMedidas()[ref] ?? [];
export function salvarMedida(ref: string, m: Medida, antiga?: string) {
  const l = minhasMedidas(ref).filter((x) => x.nome !== m.nome && x.nome !== antiga);
  kvSet('nutriMedidas', { ...todasMedidas(), [ref]: [m, ...l] });
  emitDataChange();
}
export function apagarMedida(ref: string, nome: string) {
  kvSet('nutriMedidas', { ...todasMedidas(), [ref]: minhasMedidas(ref).filter((x) => x.nome !== nome) });
  emitDataChange();
}
/** Quantidade para já abrir: 1 da primeira medida (a da pessoa vem antes) ou 100 g/ml. */
export function qtdInicial(a: Alimento): Qtd {
  const m = unidadesDe(a, minhasMedidas(a.ref))[0];
  return m.nome === 'g' || m.nome === 'ml' ? { gramas: 100, medida: m.nome, n: 100 } : { gramas: m.g, medida: m.nome, n: 1 };
}

// ---------- código de barras ----------
/** Primeiro o que já está no aparelho; depois o Open Food Facts. null = produto não encontrado. Erro = sem internet. */
export async function porCodigo(codigo: string): Promise<Alimento | null> {
  const local = buscarPorRef(`b${codigo}`);
  if (local) return local;
  if (!codigoValido(codigo)) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${codigo}.json?fields=product_name,product_name_pt,brands,serving_quantity,nutriments`,
      { headers: { 'User-Agent': 'FLOWRITMO/1.8 (iOS; +https://easytime-henna.vercel.app/flowritmo/suporte)' }, signal: ctl.signal },
    );
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(String(r.status));
    const j = (await r.json()) as { status?: number; product?: Parameters<typeof deOpenFoodFacts>[0] };
    const a = j.status === 0 ? null : deOpenFoodFacts(j.product);
    return a ? salvarAlimento({ ...a, codigo }) : null;
  } finally {
    clearTimeout(t);
  }
}

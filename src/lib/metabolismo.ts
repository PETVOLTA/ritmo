// Metabolismo basal (TMB) e necessidade diária de calorias (NDC), no mesmo formato da calculadora
// "Magros para sempre" da Unimed (Halpern & Paiva, revista Veja 2010): peso, altura, idade e sexo.
// TMB pela equação de Harris-Benedict; NDC = TMB × fator de atividade.

export type Sexo = 'M' | 'F';
export type Nivel = 'nenhuma' | 'moderada' | 'intensa';

/** Fatores de atividade da NDC. */
export const FATORES: Record<Nivel, number> = { nenhuma: 1.2, moderada: 1.55, intensa: 1.725 };

export const NIVEIS: { key: Nivel; titulo: string; exemplo: string }[] = [
  { key: 'nenhuma', titulo: 'Nenhuma atividade física', exemplo: 'Rotina sem treinos' },
  { key: 'moderada', titulo: 'Atividade física moderada', exemplo: 'Meia hora de caminhada, natação ou bicicleta, 4× por semana' },
  { key: 'intensa', titulo: 'Atividade física intensa', exemplo: 'Uma hora de corrida, pelo menos 4× por semana' },
];

/** Harris-Benedict (kcal/dia). peso em kg, altura em cm, idade em anos. */
export function tmb(sexo: Sexo, peso: number, alturaCm: number, idade: number): number {
  if (!(peso > 0) || !(alturaCm > 0) || !(idade > 0)) return 0;
  return sexo === 'M'
    ? 66.47 + 13.75 * peso + 5.003 * alturaCm - 6.755 * idade
    : 655.1 + 9.563 * peso + 1.85 * alturaCm - 4.676 * idade;
}

/** Necessidade diária de calorias para manter o peso. */
export function ndc(tmbKcal: number, nivel: Nivel): number {
  return tmbKcal * FATORES[nivel];
}

/** Para perder peso: comer de 500 a 600 kcal a menos que a NDC, sem ficar abaixo da TMB. */
export function faixaEmagrecer(tmbKcal: number, ndcKcal: number): { min: number; max: number; travouNaTmb: boolean } {
  const max = ndcKcal - 500;
  const min = ndcKcal - 600;
  return { min: Math.max(min, tmbKcal), max: Math.max(max, tmbKcal), travouNaTmb: min < tmbKcal };
}

/** Idade completa a partir de AAAA-MM-DD (ou só do ano). */
export function idadeDe(birthDate: string | null, birthYear: number | null, hoje = new Date()): number | null {
  if (birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    const [y, m, d] = birthDate.split('-').map(Number);
    let a = hoje.getFullYear() - y;
    if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) a -= 1;
    return a > 0 ? a : null;
  }
  if (birthYear) return hoje.getFullYear() - birthYear;
  return null;
}

export const kcal = (n: number) => Math.round(n).toLocaleString('pt-BR');

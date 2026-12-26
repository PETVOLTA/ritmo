// Metabolismo basal (TMB) e gasto do dia. TMB pela equação de Harris-Benedict na versão arredondada
// (homem 76 kg, 173 cm, 34 anos = 1.741). Gasto = TMB × fator de atividade. A mesma conta vale para a Nutrição.

export type Sexo = 'M' | 'F';
export type Nivel = 'baixo' | 'leve' | 'alto' | 'muito';

/** Fatores de atividade mais usados (1,2 / 1,375 / 1,55 / 1,725). */
export const FATORES: Record<Nivel, number> = { baixo: 1.2, leve: 1.375, alto: 1.55, muito: 1.725 };

export const NIVEIS: { key: Nivel; titulo: string; curto: string; exemplo: string }[] = [
  { key: 'baixo', titulo: 'Quase nada', curto: 'Quase nada', exemplo: 'Mais sentado, até 5 mil passos por dia' },
  { key: 'leve', titulo: '1 a 2 treinos por semana', curto: '1 a 2', exemplo: 'Ou de 5 a 10 mil passos por dia' },
  { key: 'alto', titulo: '3 a 5 treinos por semana', curto: '3 a 5', exemplo: 'Ou de 10 a 15 mil passos por dia' },
  { key: 'muito', titulo: '6 a 7 treinos por semana', curto: '6 a 7', exemplo: 'Ou trabalho pesado, mais de 15 mil passos' },
];

/** Harris-Benedict (kcal/dia). peso em kg, altura em cm, idade em anos. */
export function tmb(sexo: Sexo, peso: number, alturaCm: number, idade: number): number {
  if (!(peso > 0) || !(alturaCm > 0) || !(idade > 0)) return 0;
  return sexo === 'M'
    ? 66 + 13.7 * peso + 5 * alturaCm - 6.8 * idade
    : 655 + 9.6 * peso + 1.8 * alturaCm - 4.7 * idade;
}

/** Necessidade diária de calorias para manter o peso. */
export function ndc(tmbKcal: number, nivel: Nivel): number {
  return tmbKcal * FATORES[nivel];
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

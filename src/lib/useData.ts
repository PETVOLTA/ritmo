import { useEffect, useMemo, useState } from 'react';

import { onDataChange } from './db';

/** Lê dados do banco e relê automaticamente quando algo é salvo/alterado. */
export function useData<T>(read: () => T, deps: unknown[] = []): T {
  const [version, setVersion] = useState(0);
  useEffect(() => onDataChange(() => setVersion((v) => v + 1)), []);
  const key = JSON.stringify(deps);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => read(), [version, key]);
}

export function startOfWeek(d = new Date()): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const dow = (x.getDay() + 6) % 7; // semana começa na segunda
  x.setDate(x.getDate() - dow);
  return x;
}
export function startOfMonth(d = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
export function startOfYear(d = new Date()): Date {
  return new Date(d.getFullYear(), 0, 1);
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export function fmtDate(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (ts >= today) return `Hoje às ${hm}`;
  if (ts >= today - 86400000) return `Ontem às ${hm}`;
  if (ts >= today - 6 * 86400000) return `${DIAS[d.getDay()][0].toUpperCase()}${DIAS[d.getDay()].slice(1)} às ${hm}`;
  return `${d.getDate()} de ${MESES[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` de ${d.getFullYear()}` : ''} às ${hm}`;
}
export function fmtDateShort(ts: number): string {
  const d = new Date(ts);
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}
export const monthName = (m: number) => MESES[m];

/** Título automático no estilo Strava: "Corrida matinal", "Pedal noturno"... */
export function autoTitle(type: string, ts: number): string {
  const h = new Date(ts).getHours();
  const period = h < 5 ? 'noturna' : h < 12 ? 'matinal' : h < 14 ? 'na hora do almoço' : h < 18 ? 'à tarde' : 'noturna';
  const base: Record<string, [string, boolean]> = {
    run: ['Corrida', true],
    walk: ['Caminhada', true],
    ride: ['Pedal', false],
    hike: ['Trilha', true],
    treadmill: ['Esteira', true],
    workout: ['Treino', false],
    gym: ['Academia', true],
  };
  const [name, fem] = base[type] ?? ['Atividade', true];
  let p = period;
  if (!fem) p = p.replace('noturna', 'noturno').replace('matinal', 'matinal');
  return `${name} ${p}`;
}

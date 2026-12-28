// Enviar e receber treino por link: grava só o treino escolhido na nuvem; quem tem o código lê.
import { Share } from 'react-native';

import { espalhar, getSemana, listFichas, saveFichas, setSemana } from './academia';
import { saveWod } from './cross';
import { getProfile } from './db';
import { lerPlano, mensagem, planoAcademia, planoCorrida, type Plano } from './plano-link';
import { supabase } from './supabase';
import { exampleWorkout, saveWorkout, selectWorkout } from './workouts';

export const meuNome = () => {
  const n = getProfile().name.trim();
  return n === 'Atleta' ? '' : n;
};

/** Sobe o treino e abre o compartilhar do iPhone (WhatsApp etc.). Devolve false se a pessoa desistiu. */
export async function enviarPlano(p: Plano): Promise<boolean> {
  if (!supabase) throw new Error('Entre na sua conta para enviar treinos.');
  const { data, error } = await supabase.from('fr_shared_plans').insert({ payload: p }).select('code').single<{ code: string }>();
  if (error) throw new Error(/limite/.test(error.message) ? 'Você já enviou muitos treinos hoje. Tente de novo amanhã.' : 'Não consegui criar o link. Confira a internet e tente de novo.');
  const r = await Share.share({ message: mensagem(p, data.code) });
  return r.action === Share.sharedAction;
}

export async function buscarPlano(codigo: string): Promise<Plano | null> {
  if (codigo === 'AAAAAAAAAA') return lerPlano(planoCorrida(exampleWorkout(), 'Paulo Rabelo')); // SÓ TESTE
  if (codigo) { const [a, b, c] = modeloABC(); return lerPlano(planoAcademia('Hipertrofia da Ana', 'Paulo Rabelo', [{ dia: 1, ficha: a }, { dia: 3, ficha: b }, { dia: 5, ficha: c }])); } // SÓ TESTE
  if (!supabase) throw new Error('Entre na sua conta para importar.');
  const { data, error } = await supabase.rpc('fr_shared_plan', { p_code: codigo });
  if (error) throw new Error('Não consegui buscar o treino. Confira a internet e tente de novo.');
  return lerPlano(data);
}

/** Coloca o treino recebido no app. As fichas que a pessoa já tinha continuam guardadas. */
export function importarPlano(p: Plano, usar: boolean) {
  if (p.tipo === 'cross' && p.wod) return saveWod(p.wod);
  if (p.tipo === 'corrida' && p.corrida) {
    saveWorkout(p.corrida);
    if (usar) selectWorkout(p.corrida.id);
    return;
  }
  saveFichas([...listFichas(), ...p.fichas.map((f) => f.ficha)]);
  if (!usar) return;
  if (p.fichas.every((f) => f.dia == null)) return setSemana(espalhar(p.fichas.map((f) => f.ficha)));
  const desde = Date.now();
  setSemana(getSemana().map((_, i) => {
    const f = p.fichas.find((x) => x.dia === i);
    return f ? { ficha: f.ficha.id, desde } : null;
  }));
}

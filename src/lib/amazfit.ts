// Página do FLOWRITMO no Amazfit: manda os treinos montados no iPhone e traz de volta o tempo de cada etapa.
// O relógio fala com o servidor (site do easytime na Vercel); aqui o app usa funções do banco com a conta do atleta.
import { lerResultado, marcaResultado, type ResultadoAmazfit } from './amazfit-resultado';
import { emitDataChange, getGuided, kvGet, kvSet, overlappingActivity, updateActivity } from './db';
import { supabase } from './supabase';
import { encodePlans } from './watch-plan';
import { findSentPlan } from './watch-sync';
import type { Workout } from './workout-plan';

const MAX = 30; // treinos no relógio

export const amazfitLigado = () => kvGet<boolean>('amazfitLigado', false);
function marcarLigado(v: boolean) {
  if (amazfitLigado() === v) return;
  kvSet('amazfitLigado', v);
  if (!v) kvSet('amazfitEnviado', '');
  emitDataChange();
}

/** Confere se continua ligado (pode ter mudado em outro aparelho). */
export async function amazfitStatus() {
  if (!supabase) return;
  const { data, error } = await supabase.rpc('amazfit_status');
  if (!error && typeof data === 'boolean') marcarLigado(data);
}

const ERROS: Record<string, string> = {
  login: 'Entre na sua conta do FLOWRITMO primeiro.',
  espere: 'Muitas tentativas. Espere uma hora e tente de novo.',
  errado: 'Código errado ou vencido. Confira os 6 números que estão no relógio agora.',
};

export async function ligarAmazfit(codigo: string) {
  if (!supabase) throw new Error(ERROS.login);
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) throw new Error(ERROS.login);
  const { data, error } = await supabase.rpc('amazfit_ligar', { p_codigo: codigo.replace(/\D/g, '') });
  if (error) throw new Error('Sem conexão agora. Tente de novo.');
  if (data !== 'ok') throw new Error(ERROS[data as string] ?? ERROS.errado);
  marcarLigado(true);
  await enviarTreinosAmazfit();
}

export async function desligarAmazfit() {
  const { error } = (await supabase?.rpc('amazfit_desligar')) ?? { error: true };
  if (error) throw new Error('Não foi possível desligar agora. Tente de novo.');
  marcarLigado(false);
}

/** Manda os treinos montados, só quando mudou alguma coisa. */
export async function enviarTreinosAmazfit() {
  if (!supabase || !amazfitLigado()) return;
  let w = (JSON.parse(encodePlans(kvGet<Workout[]>('workouts', []).slice(0, MAX))) as { w: unknown[] }).w;
  while (w.length && JSON.stringify(w).length > 45000) w = w.slice(0, -1); // cabe no relógio
  const pacote = JSON.stringify(w);
  if (kvGet<string>('amazfitEnviado', '') === pacote) return;
  const { data, error } = await supabase.rpc('amazfit_salvar', { p_planos: w });
  if (!error && data === true) kvSet('amazfitEnviado', pacote);
}

/** Junta o tempo de cada etapa com o treino que já chegou pela Zepp ou pelo app Saúde. Retorna quantos juntou. */
export async function buscarResultadosAmazfit(): Promise<number> {
  if (!supabase || !amazfitLigado()) return 0;
  const { data, error } = await supabase.from('amazfit_resultados').select('id,dados').order('recebido', { ascending: false }).limit(40);
  if (error || !data?.length) return 0;
  const feitos = new Set(kvGet<string[]>('amazfitJuntados', []));
  let n = 0;
  for (const { id, dados } of data as { id: string; dados: ResultadoAmazfit }[]) {
    const marca = marcaResultado(id, dados);
    if (feitos.has(marca)) continue;
    const g = lerResultado(dados, findSentPlan);
    if (g) {
      const a = overlappingActivity(dados.inicio, dados.fim);
      if (!a) continue; // o treino ainda não chegou: tenta na próxima vez
      // não mexe em treino que já tem etapas de outra origem (a não ser as nossas, ainda incompletas)
      const nosso = [...feitos].some((x) => x.startsWith(`${id}:`));
      if (nosso || !getGuided(a.id)) {
        updateActivity(a.id, {
          guided: JSON.stringify({ name: g.name, blocks: g.blocks, laps: g.laps }),
          ...(/ do Amazfit$/.test(a.title) ? { title: g.name } : {}),
          ...(a.type === 'workout' && !a.distance && g.distance ? { distance: g.distance } : {}),
        });
        n++;
      }
    }
    feitos.add(marca);
  }
  kvSet('amazfitJuntados', [...feitos].slice(-300));
  return n;
}

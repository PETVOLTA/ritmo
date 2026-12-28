// SÓ NO RAMO "telas": enche o app de dados de mentira e passeia pelas telas para o robô fotografar.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { addCross, comecarWod, getCross, listClassicos, maisRound, mudarReps, novaParte, novaSessao, novoMov, novoWod, registro, resumoCross, saveWod, setCross, tituloTreino, type SessaoCross, type Wod } from '@/lib/cross';
import { emitDataChange, insertActivity, kvSet, saveProfile } from '@/lib/db';
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rodou = false;
export function iniciarDemo() {
  if (rodou) return;
  rodou = true;
  void demo().catch((e) => { console.log('[demo] ERRO ' + String(e?.stack ?? e)); void avisa('ERRO'); });
}
async function avisa(n: string) { try { await fetch('http://127.0.0.1:8099/' + n); } catch (e) { console.log('[demo] ' + String(e)); } }
async function demo() {
  await espera(5000);
  saveProfile({ name: 'Paulo', weight: 76, heightCm: 173, sex: 'M', birthDate: '1992-03-10', voice: true });
  const segunda: Wod = { ...novoWod('amrap'), nome: 'WOD de segunda', movs: [novoMov('Thruster', '10', '43 kg'), novoMov('Kettlebell Swing', '15', '24 kg'), novoMov('Corrida', '200 m')] };
  const emom: Wod = { ...novoWod('emom'), nome: 'EMOM de força', movs: [novoMov('Power Clean', '10', '50 kg'), novoMov('Burpee', '12')] };
  saveWod(emom);
  saveWod(segunda);
  const [fran] = listClassicos();
  const tabata: Wod = { ...novoWod('tabata'), movs: [novoMov('Air Squat', ''), novoMov('Sit-up', '')] };
  const helen = listClassicos().find((w) => w.id === 'helen')!;
  const grava = (s: SessaoCross, t: number) => {
    const r = registro(s, t);
    const id = insertActivity({ type: 'workout', title: tituloTreino(r), description: resumoCross(r), start_ts: s.inicio, end_ts: s.inicio + t * 1000, distance: 0, moving_time: t, elapsed_time: t, elev_gain: 0, max_speed: 0, calories: 512, gear_id: null, effort: null, photo_uri: null, avg_hr: 142, max_hr: 178, manual: 0, preview: null, source: 'gps' }, null);
    addCross({ ...r, activityId: id });
    return id;
  };
  let f = comecarWod(novaSessao(Date.now() - 5 * 86400000, true), 0, fran);
  f = { ...f, partes: [{ ...f.partes[0], parou: 292 }] };
  grava(f, 302);
  const todo = (ini: number) => {
    let s = novaSessao(ini, false);
    s = novaParte(s, 0, 'aquecimento', '');
    s = novaParte(s, 750, 'forca', 'Força · Back Squat');
    s = comecarWod(s, 1715, segunda);
    for (let i = 1; i <= 5; i++) s = maisRound(s, 1725 + i * 130);
    return mudarReps(s, 8);
  };
  const feito = grava(novaParte(todo(Date.now() - 86400000), 2600, 'alongamento', ''), 3120);
  kvSet('academiaAba', 'cross');
  emitDataChange();
  const foto = async (n: string, ms = 5000) => { await espera(ms); await avisa(n); };
  router.navigate('/(tabs)/academia');
  await foto('aba', 9000);
  const vivo = async (nome: string, s: SessaoCross, ms = 4500) => {
    setCross(s); emitDataChange();
    router.push('/academia/cross');
    await foto(nome, ms);
    router.back();
    await espera(1800);
  };
  const ha = (seg: number) => Date.now() - seg * 1000;
  // tela antiga, na mesma ordem em que travou
  setCross(novaParte(todo(ha(2892)), 2692, 'alongamento', '')); emitDataChange();
  router.push('/pesado' as never);
  await foto('pesado1', 5000);
  await foto('pesado2', 8000);
  router.back();
  await espera(3000);
  await avisa('depois');
  await vivo('todo', novaParte(todo(ha(2892)), 2692, 'alongamento', ''));
  const rodando = (seg: number, w: Wod, antes: number, rounds: number[]) => {
    let s = novaParte(novaSessao(ha(seg), false), 0, 'aquecimento', '');
    s = comecarWod(s, antes, w);
    for (const r of rounds) s = maisRound(s, antes + 10 + r);
    return s;
  };
  await vivo('contagem', rodando(904.5, segunda, 904, []), 3500);
  await vivo('amrap', rodando(2201, segunda, 1915, [65, 130, 196, 262]));
  await vivo('emom', rodando(1212, emom, 1000, []));
  await vivo('tabata', comecarWod(novaSessao(ha(68), true), 0, tabata));
  await vivo('fortime', rodando(1200, helen, 1000, [98]));
  await vivo('wodfim', mudarReps(rodando(2660, segunda, 1915, [65, 130, 196, 262, 330, 420]), 4));
  let r = comecarWod(novaSessao(ha(320), true), 0, fran);
  r = { ...r, partes: [{ ...r.partes[0], parou: 281 }] };
  await vivo('recorde', r);
  setCross(novaSessao(ha(600), false)); emitDataChange();
  await foto('andamento');
  if (!getCross()) console.log('[demo] sumiu a sessão');
  setCross(null); emitDataChange();
  for (const [rota, nome] of [[`/academia/wod/${segunda.id}`, 'editar'], ['/academia/wod/novo?formato=tabata', 'novo'], ['/importar?c=AAAAAAAAAA', 'importar'], [`/activity/${feito}`, 'atividade']]) {
    router.push(rota as never);
    await foto(nome, 7000);
    router.back();
    await espera(1800);
  }
  console.log('[demo] FIM');
  await avisa('FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

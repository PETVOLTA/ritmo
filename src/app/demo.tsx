// SÓ NO RAMO "telas": enche o app de dados de mentira e passeia pelas telas para o robô fotografar.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { buildFromTrack } from '@/lib/compute';
import { insertActivity, saveProfile } from '@/lib/db';
import { identificarTreinos } from '@/lib/tipo-db';
import { espalhar, modeloABC, saveFichas, setSemana } from '@/lib/academia';
import { hyroxWorkout } from '@/lib/hyrox';
import { alimentoDaTabela, diaDe, type Refeicao } from '@/lib/nutricao';
import { registrar, saveNutri, somarAgua } from '@/lib/nutricao-db';
import * as rec from '@/lib/recorder';
import { exampleWorkout, saveWorkout, selectWorkout } from '@/lib/workouts';
import type { TrackPoint } from '@/lib/types';
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rodou = false;
export function iniciarDemo() {
  if (rodou) return;
  rodou = true;
  void demo().catch((e) => console.log('[demo] ERRO ' + String(e?.stack ?? e)));
}
async function avisa(n: string) { try { await fetch('http://127.0.0.1:8099/' + n); } catch (e) { console.log('[demo] ' + String(e)); } }
async function foto(n: string) { await espera(12000); await avisa(n); }
async function demo() {
  await espera(3000);
  saveProfile({ name: 'Paulo', weight: 76, heightCm: 173, sex: 'M', birthDate: '1992-03-10', voice: true });
  const corrida = (dia: number, titulo: string, tr: [number, number][]) => {
    const ini = Date.now() - dia * 86400000 - 7200000;
    const pts: TrackPoint[] = [];
    let d = 0;
    let t = 0;
    for (const [s, v] of tr)
      for (let i = 0; i < s; i += 2) {
        pts.push([ini + t * 1000, -15.31 + Math.sin(d / 900) * 0.006, -49.11 + Math.cos(d / 900) * 0.006, 640, v, 0]);
        d += v * 2 * (1 + Math.sin(t / 9) * 0.03);
        t += 2;
      }
    return insertActivity({ ...buildFromTrack(pts, 'run', ini, ini + t * 1000, t), title: titulo, description: '', source: 'gps' }, pts);
  };
  const tiros = corrida(0, 'Tiros na pista', [[600, 2.6], ...Array.from({ length: 6 }, () => [[95, 4.2], [120, 2.2]] as [number, number][]).flat(), [300, 2.5]]);
  const linear = corrida(1, 'Corrida da noite', [[2400, 3.3]]);
  const leve = corrida(3, 'Rodagem leve', [[2400, 2.5]]);
  void tiros; void linear; void leve;
  await identificarTreinos();
  const hoje = diaDe();
  const cfg = { pronto: true, objetivo: 'render', nivel: 'alto', ajuste: null, manual: null } as const;
  saveNutri({ ...cfg });
  const r = (ref: Refeicao, l: [string, number, string, number][]) => l.forEach(([k, g, medida, n]) => registrar(hoje, ref, alimentoDaTabela(k)!, { gramas: g, medida, n }));
  r('cafe', [['t53', 100, 'pão', 2], ['t488', 100, 'ovo', 2], ['u1', 200, 'copo', 1], ['t182', 70, 'banana', 1]]);
  r('almoco', [['t3', 200, 'g', 200], ['t561', 150, 'g', 150], ['t410', 150, 'g', 150], ['t157', 100, 'tomate', 1]]);
  r('lanche', [['t448', 170, 'pote', 1], ['t7', 45, 'colher de sopa', 3], ['t182', 140, 'banana', 2]]);
  somarAgua(hoje, 2000);
  router.navigate('/(tabs)/nutricao'); await foto('01-dia');
  router.push('/nutricao/objetivo'); await foto('02-objetivo'); router.back(); await espera(3000);
  router.push('/nutricao/metas'); await foto('03-metas'); router.back(); await espera(3000);
  router.push({ pathname: '/nutricao/alimento', params: { refeicao: 'jantar', dia: hoje, ref: 't410', medida: 'filé médio', n: '1.5' } }); await foto('04-alimento'); router.back(); await espera(3000);
  router.push({ pathname: '/nutricao/refeicao', params: { refeicao: 'cafe', dia: hoje } }); await foto('05-cafe'); router.back(); await espera(3000);
  const f = modeloABC(); saveFichas(f); setSemana(espalhar(f)); router.navigate('/(tabs)/academia'); await foto('06-academia');
  router.navigate('/(tabs)/record'); await espera(4000); router.push('/aquecimento'); await foto('07-aquecimento'); router.back(); await espera(3000);
  const w = exampleWorkout();
  for (const b of w.blocks) if (b.type === 'repeat') for (const x of b.steps) if (x.kind === 'work') x.pace = 250;
  saveWorkout(w); selectWorkout(w.id); await foto('08-gravar');
  console.log('[demo] ' + (await rec.start('run', true, w))); await espera(9000); rec.skipGuidedStep(); await foto('09-tiro'); await espera(8000); await foto('10-tiro-b');
  rec.discard(); await espera(4000);
  const hx = hyroxWorkout('open-m', 'completo'); saveWorkout(hx); selectWorkout(hx.id); await foto('11-gravar-hyrox');
  await rec.start('run', true, hx); await espera(6000); rec.skipGuidedStep(); await foto('12-hyrox');
  await fetch('http://127.0.0.1:8099/FIM').catch(() => null);
  console.log('[demo] FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

// SÓ NO RAMO "telas": enche o app de dados de mentira e passeia pelas telas para o robô fotografar.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Linking, View } from 'react-native';
import { buildFromTrack } from '@/lib/compute';
import { insertActivity, saveProfile } from '@/lib/db';
import { buscarPlano, importarPlano } from '@/lib/planos';
import { identificarTreinos } from '@/lib/tipo-db';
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
  await identificarTreinos();
  await foto('01-inicio');
  for (const [n, id] of [['02-tiros', tiros], ['03-linear', linear], ['04-leve', leve]] as const) { router.push(`/activity/${id}`); await foto(n); router.back(); await espera(3000); }
  router.navigate('/(tabs)/academia'); await foto('05-academia');
  router.push('/importar'); await foto('06-importar'); router.back(); await espera(3000);
  router.push({ pathname: '/importar', params: { c: 'BBBBBBBBBB' } }); await foto('07-semana'); router.back(); await espera(3000);
  importarPlano((await buscarPlano('BBBBBBBBBB'))!, true); await foto('08-importada');
  router.push('/academia/enviar'); await foto('09-enviar'); router.back(); await espera(3000);
  router.push({ pathname: '/importar', params: { c: 'AAAAAAAAAA' } }); await foto('10-corrida'); router.back(); await espera(3000);
  importarPlano((await buscarPlano('AAAAAAAAAA'))!, true); router.push('/treinos'); await foto('11-treinos'); router.back(); await espera(3000);
  router.navigate('/(tabs)/record'); await foto('12-gravar'); router.navigate('/(tabs)/academia'); await espera(3000);
  await Linking.openURL('flowritmo://importar?c=BBBBBBBBBB'); await foto('13-pelo-link');
  await fetch('http://127.0.0.1:8099/FIM').catch(() => null);
  console.log('[demo] FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

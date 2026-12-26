// SÓ NO RAMO "telas": enche o app de dados de mentira e passeia pelas telas para o robô fotografar.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { buildFromTrack } from '@/lib/compute';
import { insertActivity, saveProfile } from '@/lib/db';
import { alimentoDaTabela, diaDe } from '@/lib/nutricao';
import { registrar, saveNutri } from '@/lib/nutricao-db';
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
  for (const n of [0, 1, 2, 4, 6, 8, 9, 11, 13, 15, 16, 18, 20, 22, 25]) {
    const ini = Date.now() - n * 86400000 - 3600000;
    const pts: TrackPoint[] = [];
    let d = 0;
    for (let i = 0; i <= 1750; i += 5) {
      const v = 3.3 + Math.sin(i / 60) * 0.25;
      pts.push([ini + i * 1000, -15.31 + Math.sin(d / 900) * 0.006, -49.11 + Math.cos(d / 900) * 0.006, 640, v, 0]);
      d += v * 5;
    }
    insertActivity({ ...buildFromTrack(pts, 'run', ini, ini + 1750000, 1750), title: 'Corrida da noite', description: '', source: 'gps' }, pts);
  }
  await foto('01-inicio');
  const hoje = diaDe();
  router.navigate('/(tabs)/nutricao'); await foto('02-nutricao');
  router.push('/nutricao/nivel'); await foto('03-nivel');
  saveNutri({ nivel: 'alto' }); router.replace('/nutricao/objetivo'); await foto('04-objetivo');
  saveNutri({ pronto: true, objetivo: 'emagrecer', ajuste: null, manual: null }); router.dismissAll(); await foto('05-voltou');
  const cafe = { pathname: '/nutricao/adicionar', params: { refeicao: 'cafe', dia: hoje } } as const;
  router.push(cafe); await foto('06-adicionar');
  router.push({ pathname: '/nutricao/alimento', params: { ref: 't53', refeicao: 'cafe', dia: hoje, g: '50' } }); await foto('07-alimento');
  registrar(hoje, 'cafe', alimentoDaTabela('t53')!, 50); router.back(); await foto('08-adicionou');
  router.back(); await foto('09-dia');
  // rápido: apaga a meta e repete tudo com 1 segundo entre um toque e outro
  saveNutri({ pronto: false }); await espera(1000);
  router.push('/nutricao/nivel'); await espera(1200);
  router.replace('/nutricao/objetivo'); await espera(1200);
  saveNutri({ pronto: true }); router.dismissAll(); await espera(1200);
  router.push(cafe); await foto('10-rapido');
  router.back(); await foto('11-rapido-voltou');
  // editar pelo objetivo e metabolismo
  router.push('/nutricao/metas'); await espera(5000); router.push('/nutricao/objetivo'); await espera(5000);
  router.push('/metabolismo'); await espera(5000); router.dismissTo('/nutricao/objetivo'); await foto('12-metabolismo-objetivo');
  router.replace('/nutricao/editar'); await foto('13-editar'); router.back(); await foto('14-metas');
  await fetch('http://127.0.0.1:8099/FIM').catch(() => null);
  console.log('[demo] FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

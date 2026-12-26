// SÓ NO RAMO "telas": enche o app de dados de mentira e passeia pelas telas para o robô fotografar.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { modeloABC, saveFichas, setSemana, espalhar, addRegistro, getSemana } from '@/lib/academia';
import { insertActivity, kvSet, saveProfile } from '@/lib/db';
import { buildFromTrack } from '@/lib/compute';
import * as rec from '@/lib/recorder';
import type { TrackPoint } from '@/lib/types';
import { livreComAquecimento } from '@/lib/warmup';
import { etapasDoAquecimento, exampleWorkout, saveWorkout, selectWorkout } from '@/lib/workouts';

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rodou = false;

export function iniciarDemo() {
  if (rodou) return;
  rodou = true;
  void demo().catch((e) => console.log('[demo] ERRO ' + String(e?.stack ?? e)));
}
async function foto(nome: string) {
  await espera(25000);
  try {
    await fetch('http://127.0.0.1:8099/' + nome); // o Mac tira a foto e só então responde
  } catch (e) {
    console.log('[demo] sem fotógrafo ' + String(e));
  }
}
async function demo() {
  await espera(3000);
  saveProfile({ name: 'Atleta', weight: 76, heightCm: 173, sex: 'M', birthDate: '1992-03-10', voice: true });
  const ini = Date.now() - 86400000;
  const pts: TrackPoint[] = [];
  let d = 0;
  for (let i = 0; i <= 1750; i += 5) {
    const v = d < 1000 ? 2.6 : 3.45 + Math.sin(i / 60) * 0.25;
    pts.push([ini + i * 1000, -15.31 + Math.sin(d / 900) * 0.006, -49.11 + Math.cos(d / 900) * 0.006, 640 + Math.sin(d / 500) * 8, v, 0]);
    d += v * 5;
  }
  const base = buildFromTrack(pts, 'run', ini, ini + 1750000, 1750);
  const corte = pts.find((p) => p[0] - ini >= 385000)!;
  void corte;
  const laps = [
    { kind: 'warmup' as const, label: 'Aquecimento leve', target: 420, startDist: 0, endDist: 1000, time: 385 },
    { kind: 'run' as const, label: 'Corrida livre', target: null, startDist: 1000, endDist: base.distance, time: 1365 },
  ];
  const id = insertActivity({ ...base, title: 'Corrida da noite', description: '', source: 'gps', guided: JSON.stringify({ name: 'Corrida livre', blocks: [], laps }) }, pts);
  console.log('[demo] atividade ' + id + ' dist ' + base.distance.toFixed(0) + ' vmax ' + (base.max_speed * 3.6).toFixed(1));
  router.replace('/(tabs)'); await espera(8000);
  router.navigate('/(tabs)/record'); await espera(8000);
  const w = exampleWorkout(); saveWorkout(w); selectWorkout(w.id); await foto('gravar-treino');
  router.push(`/treinos/${w.id}`); await foto('treino-editor'); router.back(); await espera(800);
  router.push('/treinos'); await foto('treinos'); router.back(); selectWorkout(null);
  router.navigate('/(tabs)/academia'); await foto('academia-vazia');
  const f = modeloABC(); saveFichas(f); await foto('academia-migrar');
  setSemana(espalhar(f)); const s = getSemana(); const h = new Date().getDay();
  s[h] = { ficha: f[1].id, desde: 1 }; s[1] = { ficha: f[0].id, desde: 1 }; s[3] = { ficha: f[2].id, desde: 1 }; setSemana(s);
  const seg = new Date(); seg.setDate(seg.getDate() - ((seg.getDay() + 6) % 7)); seg.setHours(9, 0, 0, 0);
  if (seg.getTime() < Date.now()) addRegistro({ activityId: null, ts: seg.getTime(), fichaId: f[0].id, fichaName: 'Ficha A', items: [{ name: 'Supino reto', series: [{ reps: 10, kg: 60 }] }] });
  await foto('academia-semana');
  router.push(`/academia/ficha/${f[0].id}`); await foto('ficha'); router.back(); await espera(800);
  router.push('/metabolismo'); await foto('metabolismo'); router.back(); await espera(3000);
  selectWorkout(w.id); router.navigate('/(tabs)/record'); await foto('gravar-treino-2');
  const r = await rec.start('run', true, livreComAquecimento(etapasDoAquecimento('500'))); console.log('[demo] ' + r); await foto('vivo-aquecendo'); rec.skipGuidedStep(); rec.skipGuidedStep(); await espera(30000); await foto('vivo-livre');
  kvSet('demo', 1);
  console.log('[demo] FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

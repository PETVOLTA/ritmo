// SÓ NO RAMO "telas": enche o app de dados de mentira e passeia pelas telas para o robô fotografar.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { buildFromTrack } from '@/lib/compute';
import { insertActivity, saveProfile } from '@/lib/db';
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
        pts.push([ini + t * 1000, -15.31 + Math.sin(d / 900) * 0.006, -49.11 + Math.cos(d / 900) * 0.006, 640 + 9 * Math.sin(d / 700), v, 0]);
        d += v * 2 * (1 + Math.sin(t / 9) * 0.03);
        t += 2;
      }
    return insertActivity({ ...buildFromTrack(pts, 'run', ini, ini + t * 1000, t), title: titulo, description: '', source: 'gps' }, pts);
  };
  const tiros = corrida(0, 'Tiros na pista', [[600, 2.6], ...Array.from({ length: 6 }, () => [[95, 4.2], [120, 2.2]] as [number, number][]).flat(), [300, 2.5]]);
  const linear = corrida(1, 'Corrida da noite', [[2400, 3.3]]);
  const leve = corrida(3, 'Rodagem leve', [[2400, 2.5]]);
  void linear; void leve;
  await identificarTreinos();
  const lista: [string, string, string, string, number][] = [
    ...['rota3', 'lateralrota', 'lateral', 'coluna', 'grade', 'linha', 'etiqueta'].flatMap((k) => [[k, 'story', '0', `${k}-nome`, 1], [k, 'story', '1', `${k}-lobo`, 0], [k, 'feed', '0', `${k}-feed`, 0]] as [string, string, string, string, number][]),
    ...['chao', 'trajeto', 'gigante', 'peito', 'sticker', 'combo', 'dark', 'splits', 'marcas', 'pr'].map((k) => [k, 'story', '0', `velho-${k}`, 1] as [string, string, string, string, number]),
    ['chao', 'story', '1', 'velho-chao-lobo', 0],
  ];
  const semRota = insertActivity({ type: 'gym', title: 'Academia', description: '', start_ts: Date.now() - 9e7, end_ts: Date.now() - 8.7e7, distance: 0, moving_time: 3120, elapsed_time: 3120, elev_gain: 0, max_speed: 0, calories: 410, gear_id: null, effort: null, photo_uri: null, avg_hr: 128, max_hr: 161, manual: 1, preview: null, source: 'manual' }, null);
  for (const [tpl, fmt, lobo, nome, f] of lista) {
    router.push({ pathname: '/share/[id]', params: { id: String(tiros), tpl, fmt, lobo, nome, robo: '1' } } as never);
    await espera(7500); if (f) await avisa(nome); router.back(); await espera(1500);
  }
  for (const tpl of ['coluna', 'grade', 'linha', 'etiqueta', 'lateral']) {
    router.push({ pathname: '/share/[id]', params: { id: String(semRota), tpl, fmt: 'story', lobo: '0', nome: `gym-${tpl}`, robo: '1' } } as never);
    await espera(7500); router.back(); await espera(1500);
  }
  await fetch('http://127.0.0.1:8099/FIM').catch(() => null);
  console.log('[demo] FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

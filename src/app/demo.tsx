// SÓ NO RAMO DE TESTE: passeia pelas telas do HYROX livre para o robô fotografar.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { emitDataChange, insertActivity, kvSet, saveProfile } from '@/lib/db';
import * as rec from '@/lib/recorder';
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
  emitDataChange();
  const foto = async (n: string, ms = 5000) => { await espera(ms); await avisa(n); };
  const faz = (title: string, hr: number | null) => insertActivity({ type: 'workout', title, description: '', start_ts: Date.now() - 2 * 3600000, end_ts: Date.now() - 2 * 3600000 + 4365000, distance: 0, moving_time: 4365, elapsed_time: 4365, elev_gain: 0, max_speed: 0, calories: 737, gear_id: null, effort: null, photo_uri: null, avg_hr: hr, max_hr: hr ? 183 : null, manual: 0, preview: null, source: 'gps' }, null);
  const comFc = faz('HYROX', 164);
  emitDataChange();
  router.navigate('/(tabs)/record');
  await espera(4000);
  rec.setType('workout', true);
  await foto('gravar', 4000);
  const diz = (q: string) => avisa('log-' + q + '-' + rec.getSnapshot().status + '-' + rec.getSnapshot().hyrox + '-' + Math.round(rec.activeSeconds()));
  await diz('antes');
  const res = await rec.start('workout', false, null);
  await diz('depois' + res);
  await foto('vivo1', 6000);
  await foto('vivo2', 20000);
  await foto('vivo3', 30000);
  rec.pause();
  await diz('pausa');
  await foto('pausado', 15000);
  await rec.finish();
  await diz('fim');
  await foto('salvar1', 8000);
  await foto('salvar2', 20000);
  rec.discard();
  router.back();
  await espera(6000);
  router.push(`/share/${comFc}` as never);
  await foto('postar', 20000);
  kvSet('x', 1);
  console.log('[demo] FIM');
  await avisa('FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

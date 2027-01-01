// SÓ NO RAMO DE TESTE: passeia pelas telas do HYROX livre para o robô fotografar.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { emitDataChange, insertActivity, kvGet, kvSet, saveProfile } from '@/lib/db';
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
  const comFc = faz('HYROX', 164), semFc = faz('HYROX', null), outro = faz('Treino à tarde', null);
  emitDataChange();
  router.navigate('/(tabs)/record');
  await espera(4000);
  rec.setType('workout', true);
  await foto('gravar', 4000);
  await rec.start('workout', false, null);
  // 48 min atrás, para ver o cronômetro grande
  console.log('[demo] modo ' + rec.getSnapshot().hyrox + ' ' + JSON.stringify(kvGet('rec', null)));
  await foto('vivo', 6000);
  rec.pause();
  await foto('pausado', 3000);
  await rec.finish();
  await foto('salvar', 6000);
  rec.discard();
  router.back();
  await espera(3000);
  for (const [rota, n] of [[`/activity/${comFc}`, 'atividade'], [`/share/${comFc}`, 'postar'], [`/share/${semFc}`, 'postarsemfc'], [`/share/${outro}`, 'postaroutro']] as const) {
    router.push(rota as never);
    await foto(n, 7000);
    router.back();
    await espera(2000);
  }
  kvSet('x', 1);
  console.log('[demo] FIM');
  await avisa('FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

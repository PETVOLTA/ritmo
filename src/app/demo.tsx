// SÓ NO RAMO "telas"
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import * as rec from '@/lib/recorder';
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rodou = false;
export function iniciarDemo() {
  if (rodou) return;
  rodou = true;
  void demo().catch((e) => console.log('[demo] ERRO ' + String(e?.stack ?? e)));
}
async function avisa(n: string) { try { await fetch('http://127.0.0.1:8099/' + n); } catch (e) { console.log('[demo] ' + String(e)); } }
async function demo() {
  await espera(15000);
  console.log('[demo] start ' + (await rec.start('run', true, null)));
  for (let i = 0; i < 28; i++) {
    await espera(5000);
    const s = rec.getSnapshot();
    console.log(`[demo] ${i} app=${AppState.currentState} pontos=${s.pointsCount} dist=${s.distance.toFixed(0)} t=${rec.activeSeconds().toFixed(0)} soAberto=${s.foregroundOnly}`);
    if (i === 5) await avisa('sair');
    if (i === 20) await avisa('fim');
  }
  console.log('[demo] FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

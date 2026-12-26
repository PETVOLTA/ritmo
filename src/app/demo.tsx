// SÓ NO RAMO "telas": enche o app de dados de mentira e passeia pelas telas para o robô fotografar.
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { buildFromTrack } from '@/lib/compute';
import { insertActivity, saveProfile } from '@/lib/db';
import { diaDe, metaDoDia, mudarDia, alimentoDaTabela, type Refeicao } from '@/lib/nutricao';
import { getCorpo, getNutri, itensDoDia, porCodigo, registrar, salvarReceita, saveNutri, somarAgua } from '@/lib/nutricao-db';
import * as rec from '@/lib/recorder';
import type { TrackPoint } from '@/lib/types';
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rodou = false;
export function iniciarDemo() {
  if (rodou) return;
  rodou = true;
  void demo().catch((e) => console.log('[demo] ERRO ' + String(e?.stack ?? e)));
}
async function avisa(n: string) { try { await fetch('http://127.0.0.1:8099/' + n); } catch (e) { console.log('[demo] ' + String(e)); } }
async function foto(n: string) { await espera(16000); await avisa(n); }
async function tela(h: Href, n: string) { router.push(h); await foto(n); router.back(); await espera(1500); }
async function demo() {
  await espera(3000);
  saveProfile({ name: 'Paulo', weight: 76, heightCm: 173, sex: 'M', birthDate: '1992-03-10', voice: true });
  let id = 0;
  for (const n of [0, 1, 2, 4, 6, 8, 9, 11, 13, 15, 16, 18, 20, 22, 25]) {
    const ini = Date.now() - n * 86400000 - 3600000;
    const pts: TrackPoint[] = [];
    let d = 0;
    for (let i = 0; i <= 1750; i += 5) {
      const v = 3.3 + Math.sin(i / 60) * 0.25;
      pts.push([ini + i * 1000, -15.31 + Math.sin(d / 900) * 0.006, -49.11 + Math.cos(d / 900) * 0.006, 640, v, 0]);
      d += v * 5;
    }
    id = insertActivity({ ...buildFromTrack(pts, 'run', ini, ini + 1750000, 1750), title: 'Corrida da noite', description: '', source: 'gps' }, pts);
  }
  router.replace('/(tabs)'); await foto('01-inicio');
  router.navigate('/(tabs)/nutricao'); await foto('02-nutri-comeco');
  await tela('/nutricao/nivel', '03-nivel');
  await tela('/nutricao/objetivo', '04-objetivo');
  saveNutri({ pronto: true, objetivo: 'emagrecer' });
  console.log('[demo] meta ' + JSON.stringify(metaDoDia(getCorpo(), getNutri())) + ' nivel ' + getNutri().nivel);
  const hoje = diaDe();
  const r = (dia: string, ref: Refeicao, l: [string, number][]) => l.forEach(([k, g]) => registrar(dia, ref, alimentoDaTabela(k)!, g));
  r(mudarDia(hoje, -1), 'jantar', [['t410', 120], ['t88', 200]]);
  await tela({ pathname: '/nutricao/adicionar', params: { refeicao: 'cafe', dia: hoje } }, '05-adicionar-primeira');
  r(hoje, 'cafe', [['t53', 50], ['t488', 100], ['u1', 200]]);
  r(hoje, 'almoco', [['t3', 150], ['t561', 100], ['t410', 130], ['t157', 80]]);
  r(hoje, 'lanche', [['t448', 170], ['t182', 70], ['t7', 30]]);
  salvarReceita('Iogurte com banana e aveia', itensDoDia(hoje).filter((i) => i.refeicao === 'lanche'));
  somarAgua(hoje, 1500);
  await foto('06-nutri-dia');
  await tela({ pathname: '/nutricao/adicionar', params: { refeicao: 'jantar', dia: hoje } }, '07-adicionar');
  await tela({ pathname: '/nutricao/alimento', params: { ref: 't3', refeicao: 'jantar', dia: hoje, g: '150' } }, '08-alimento');
  await tela({ pathname: '/nutricao/refeicao', params: { refeicao: 'almoco', dia: hoje } }, '09-refeicao');
  await tela('/nutricao/metas', '10-metas');
  await tela('/nutricao/calorias', '11-calorias');
  await tela('/nutricao/divisao', '12-divisao');
  await tela('/nutricao/editar', '13-editar');
  await tela('/nutricao/novo', '14-novo');
  await tela('/nutricao/codigo', '15-codigo');
  for (const c of ['7891000100103', '3017620422003', '7894900011517']) console.log('[demo] codigo ' + c + ' ' + (await porCodigo(c).then((a) => JSON.stringify(a), (e) => 'ERRO ' + String(e))));
  await tela('/progresso', '16-progresso');
  await tela('/perfil', '17-perfil');
  await tela('/metabolismo', '18-metabolismo');
  await tela(`/activity/${id}`, '19-atividade');
  await tela(`/share/${id}`, '20-compartilhar');
  router.navigate('/(tabs)/academia'); await foto('21-academia');
  router.navigate('/(tabs)/record'); await foto('22-gravar');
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

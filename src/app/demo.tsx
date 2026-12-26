// SÓ NO RAMO "telas": enche o app de dados de mentira e passeia pelas telas para o robô fotografar.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { buildFromTrack } from '@/lib/compute';
import { insertActivity, saveProfile } from '@/lib/db';
import { alimentoDaTabela, diaDe } from '@/lib/nutricao';
import { itensDoDia, registrar, salvarAlimento, salvarMedida, saveNutri } from '@/lib/nutricao-db';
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
  const base = { refeicao: 'cafe', dia: hoje } as const;
  saveNutri({ pronto: true, objetivo: 'emagrecer', nivel: 'alto' });
  router.navigate('/(tabs)/nutricao'); await espera(5000);
  router.push({ pathname: '/nutricao/alimento', params: { ...base, ref: 't52' } }); await foto('02-fatia'); router.back(); await espera(3000);
  router.push({ pathname: '/nutricao/alimento', params: { ...base, ref: 'u1', medida: 'ml', n: '250' } }); await foto('03-leite-ml'); router.back(); await espera(3000);
  salvarMedida('t52', { nome: 'fatia', g: 40 }, 'fatia'); salvarMedida('t52', { nome: 'pacote', g: 400 });
  router.push({ pathname: '/nutricao/alimento', params: { ...base, ref: 't52', medida: 'fatia', n: '2' } }); await foto('04-fatia-editada'); router.back(); await espera(3000);
  const s = salvarAlimento({ nome: 'Suco integral', marca: 'Teste', fonte: 'Você', porcao: 200, medida: 'copo', unidade: 'ml', kcal: 45, p: 0.5, c: 11, g: 0 });
  registrar(hoje, 'cafe', alimentoDaTabela('t52')!, { gramas: 80, medida: 'fatia', n: 2 }); registrar(hoje, 'cafe', s, { gramas: 300, medida: 'copo', n: 1.5 }); registrar(hoje, 'cafe', alimentoDaTabela('u1')!, { gramas: 250, medida: 'ml', n: 250 });
  router.push({ pathname: '/nutricao/refeicao', params: base }); await foto('05-refeicao'); router.back(); await espera(3000);
  router.push({ pathname: '/nutricao/adicionar', params: base }); await foto('06-adicionar'); router.back(); await espera(3000);
  router.push({ pathname: '/nutricao/novo', params: { ref: s.ref } }); await foto('07-corrigir'); router.back(); await espera(3000);
  router.push({ pathname: '/nutricao/alimento', params: { ref: s.ref, item: String(itensDoDia(hoje)[1].id) } }); await foto('08-editar-item'); router.back(); await espera(3000);
  router.push({ pathname: '/nutricao/novo', params: base }); await foto('09-novo'); router.back();
  await fetch('http://127.0.0.1:8099/FIM').catch(() => null);
  console.log('[demo] FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

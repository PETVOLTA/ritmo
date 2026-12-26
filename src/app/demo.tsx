// SÓ NO RAMO "telas": enche o app de dados de mentira e passeia pelas telas para o robô fotografar.
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { buildFromTrack } from '@/lib/compute';
import { insertActivity, saveProfile } from '@/lib/db';
import { alimentoDaTabela, diaDe } from '@/lib/nutricao';
import { itensDoDia, porCodigo, registrar, salvarReceita, saveNutri, somarAgua } from '@/lib/nutricao-db';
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
  router.replace('/(tabs)'); await espera(8000);
  router.navigate('/(tabs)/nutricao'); await espera(6000);
  const hoje = diaDe();
  // caminho de quem abre pela primeira vez
  router.push('/nutricao/nivel'); await espera(5000);
  saveNutri({ nivel: 'alto' }); router.replace('/nutricao/objetivo'); await foto('01-objetivo');
  saveNutri({ pronto: true, objetivo: 'emagrecer', ajuste: null, manual: null }); router.dismissAll(); await foto('02-voltou-nutricao');
  await tela({ pathname: '/nutricao/adicionar', params: { refeicao: 'cafe', dia: hoje } }, '03-adicionar-vazio');
  await espera(4000);
  // código de barras de verdade (Open Food Facts), do jeito que a tela da câmera faz
  let n = 4;
  for (const c of ['7891000100103', '3017620422003', '7894900011517', '7622300862367']) {
    router.push({ pathname: '/nutricao/codigo', params: { refeicao: 'cafe', dia: hoje } }); await espera(4000);
    const a = await porCodigo(c).catch((e) => String(e));
    if (a && typeof a === 'object') router.replace({ pathname: '/nutricao/alimento', params: { ref: a.ref, refeicao: 'cafe', dia: hoje, g: String(a.porcao ?? 100) } });
    else router.replace({ pathname: '/nutricao/novo', params: { codigo: c, nome: a === null ? 'NAO ACHOU ' + c : String(a) } });
    await foto(`0${n++}-codigo-${c}`); router.back(); await espera(4000);
  }
  registrar(hoje, 'lanche', alimentoDaTabela('t448')!, 170); registrar(hoje, 'lanche', alimentoDaTabela('t182')!, 70);
  const rec1 = salvarReceita('Iogurte com banana', itensDoDia(hoje));
  await tela({ pathname: '/nutricao/alimento', params: { ref: rec1.ref, refeicao: 'lanche', dia: hoje, g: String(rec1.porcao) } }, '08-receita');
  saveNutri({ manual: { kcal: 2222, p: 139, c: 278, g: 62 } }); somarAgua(hoje, 250);
  await tela('/nutricao/metas', '09-meu-jeito');
  await foto('10-dia');
  await tela('/metabolismo', '11-metabolismo');
  await tela('/progresso', '12-progresso');
  await tela(`/share/${id}`, '13-compartilhar');
  // menor de idade: sem meta
  saveProfile({ birthDate: '2011-03-10' }); await foto('14-menor');
  await tela('/nutricao/objetivo', '15-menor-objetivo');
  await fetch('http://127.0.0.1:8099/FIM').catch(() => null);
  console.log('[demo] FIM');
}
export default function Demo() {
  useEffect(iniciarDemo, []);
  return <View />;
}

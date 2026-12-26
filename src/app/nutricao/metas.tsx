import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { Anel, Aviso, COR, Fontes } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button, Card, Icon, Row } from '@/components/ui';
import { kcal, NIVEIS } from '@/lib/metabolismo';
import { bloqueio, calcularMeta, DIVISOES, litros, metaDoDia, OBJETIVOS, porcentagens } from '@/lib/nutricao';
import { getCorpo, getNutri, metaAgua, saveNutri } from '@/lib/nutricao-db';
import { C, R, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

const GRUPOS = [
  { k: 'c' as const, nome: 'Carbo' },
  { k: 'p' as const, nome: 'Proteína' },
  { k: 'g' as const, nome: 'Gordura' },
];

function Linha({ nome, valor, onPress }: { nome: string; valor: ReactNode; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 15, borderTopWidth: 1, borderTopColor: C.graphite, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ color: C.white, fontWeight: '700', fontSize: 15, flex: 1 }}>{nome}</Text>
      <Text style={{ color: C.neon, fontWeight: '700', fontSize: 15 }}>{valor}</Text>
      <Icon name="chevron.right" size={13} color={C.muted} />
    </Pressable>
  );
}

export default function Metas() {
  const d = useData(() => ({ cfg: getNutri(), corpo: getCorpo(), agua: metaAgua() }));
  const meta = metaDoDia(d.corpo, d.cfg);
  const menor = bloqueio(d.corpo, 'manter') === 'menor';
  const meu = !!d.cfg.manual;
  const regra = calcularMeta(d.corpo, d.cfg);
  const q = meta ? porcentagens(meta) : null;
  const agua = () =>
    Alert.prompt(
      'Água por dia',
      'Em litros. Deixe vazio para usar a sugestão do app (35 ml por quilo).',
      (t) => {
        const n = Number((t ?? '').replace(',', '.'));
        if (!t?.trim()) saveNutri({ aguaMl: null });
        else if (n >= 0.5 && n <= 6) saveNutri({ aguaMl: Math.round(n * 1000) });
        else Alert.alert('Coloque um valor entre 0,5 e 6 litros');
      },
      'plain-text',
      (d.agua / 1000).toLocaleString('pt-BR'),
      'decimal-pad',
    );
  const aba = (ativo: boolean, t: string, onPress: () => void) => (
    <Pressable onPress={onPress} accessibilityState={{ selected: ativo }} style={{ flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: ativo ? C.neon : 'transparent' }}>
      <Text style={{ color: ativo ? C.bg : C.muted, fontWeight: '800', fontSize: 15 }}>{t}</Text>
    </Pressable>
  );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      {!menor ? (
        <Row style={{ backgroundColor: C.card, borderRadius: R.md, padding: 4 }}>
          {aba(!meu, 'Regra do app', () => meu && saveNutri({ manual: null }))}
          {aba(meu, 'Do meu jeito', () => router.push('/nutricao/editar'))}
        </Row>
      ) : null}
      <Card style={{ gap: S.md }}>
        {meta && q ? (
          <>
            <View style={{ alignItems: 'center', paddingTop: 8 }}>
              <Anel tamanho={170} grossura={20} vao={5} partes={GRUPOS.map(({ k }) => ({ v: q[k] / 100, cor: COR[k] }))}>
                <Text style={{ color: C.white, fontSize: 32, fontWeight: '800' }}>{kcal(meta.kcal)}</Text>
                <Text style={{ color: C.muted, fontSize: 13 }}>kcal por dia</Text>
              </Anel>
            </View>
            <Row style={{ justifyContent: 'space-around', paddingBottom: 4 }}>
              {GRUPOS.map(({ k, nome }) => (
                <View key={k} style={{ alignItems: 'center', gap: 2 }}>
                  <Text style={{ color: COR[k], fontWeight: '700', fontSize: 13 }}>{nome}</Text>
                  <Text style={{ color: C.white, fontWeight: '800', fontSize: 21 }}>{meta[k]} g</Text>
                  <Text style={{ color: C.muted, fontSize: 12 }}>{q[k]}%</Text>
                </View>
              ))}
            </Row>
          </>
        ) : (
          <Text style={{ color: C.muted, lineHeight: 21, paddingVertical: 8 }}>Sem meta de calorias: o app só soma o que você registra.</Text>
        )}
        <View>
          <Linha nome="Objetivo" valor={meu ? 'Meus números' : OBJETIVOS[menor ? 'livre' : d.cfg.objetivo].titulo} onPress={() => router.push('/nutricao/objetivo')} />
          {!menor ? <Linha nome="Treinos por semana" valor={NIVEIS.find((n) => n.key === d.cfg.nivel)!.curto} onPress={() => router.push('/nutricao/nivel')} /> : null}
          {meta && !meu ? (
            <>
              <Linha nome="Calorias" valor={regra && regra.ajuste !== 0 ? `${Math.abs(regra.ajuste)}% ${regra.ajuste < 0 ? 'a menos' : 'a mais'}` : 'O que você gasta'} onPress={() => router.push('/nutricao/calorias')} />
              <Linha nome="Divisão dos macros" valor={d.cfg.divisao === 'peso' ? 'Pelo meu peso' : d.cfg.divisao === 'pessoal' ? 'Personalizada' : DIVISOES[d.cfg.divisao].titulo} onPress={() => router.push('/nutricao/divisao')} />
            </>
          ) : null}
          <Linha nome="Água por dia" valor={litros(d.agua)} onPress={agua} />
        </View>
      </Card>
      {meu ? <Button title="Mudar meus números" variant="secondary" onPress={() => router.push('/nutricao/editar')} /> : null}
      <Aviso />
      <Fontes />
    </ScrollView>
  );
}

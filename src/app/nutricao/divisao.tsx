import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Aviso, BarraMacros, COR, Opcao } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button, Icon, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { calcularMeta, DIVISOES, type Divisao } from '@/lib/nutricao';
import { getCorpo, getNutri, saveNutri } from '@/lib/nutricao-db';
import { C, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

export default function DivisaoTela() {
  const insets = useSafeAreaInsets();
  const d = useData(() => ({ cfg: getNutri(), corpo: getCorpo() }));
  const [div, setDiv] = useState<Divisao>(d.cfg.divisao);
  const meta = (x: Divisao) => calcularMeta(d.corpo, { ...d.cfg, divisao: x });
  const atual = meta(div);
  if (!atual) return null;
  const nomes = Object.keys(DIVISOES) as (keyof typeof DIVISOES)[];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.md, gap: 12 }}>
        <Text style={{ color: C.muted }}>Para a sua meta de {kcal(atual.kcal)} kcal</Text>
        <Row style={{ gap: S.md }}>
          {([['Carbo', COR.c], ['Proteína', COR.p], ['Gordura', COR.g]] as const).map(([n, cor]) => (
            <Row key={n} style={{ gap: 6 }}>
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: cor }} />
              <Text style={{ color: C.white, fontSize: 13 }}>{n}</Text>
            </Row>
          ))}
        </Row>
        <Opcao titulo="Pelo meu peso" sub="Recomendada · proteína por quilo" ativo={div === 'peso'} direita={<BarraMacros m={meta('peso')!} largura={72} />} onPress={() => setDiv('peso')} />
        {nomes.map((k) => (
          <Opcao key={k} titulo={DIVISOES[k].titulo} sub={`Carbo ${DIVISOES[k].c} · Prot. ${DIVISOES[k].p} · Gord. ${DIVISOES[k].g}`} ativo={div === k} direita={<BarraMacros m={meta(k)!} largura={72} />} onPress={() => setDiv(k)} />
        ))}
        <Opcao titulo="Personalizada" sub="Você ou seu nutricionista define" ativo={div === 'pessoal'} direita={<Icon name="chevron.right" size={14} color={C.muted} />} onPress={() => router.replace('/nutricao/editar')} />
        <Text style={{ color: C.white, textAlign: 'center' }}>
          Carbo {atual.c} g · Proteína {atual.p} g · Gordura {atual.g} g
        </Text>
        <Aviso />
      </ScrollView>
      <View style={{ padding: S.md, paddingBottom: Math.max(insets.bottom, S.md) }}>
        <Button
          title="Salvar"
          onPress={() => {
            saveNutri({ divisao: div, manual: null });
            router.back();
          }}
        />
      </View>
    </View>
  );
}

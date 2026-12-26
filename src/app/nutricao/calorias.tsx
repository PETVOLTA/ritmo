import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Aviso } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button, Card, Icon, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { AJUSTE_MAX, AJUSTE_MIN, ajusteRecomendado, calcularMeta, OBJETIVOS, pisoKcal } from '@/lib/nutricao';
import { getCorpo, getNutri, saveNutri } from '@/lib/nutricao-db';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

const PASSOS = Array.from({ length: (AJUSTE_MAX - AJUSTE_MIN) / 5 + 1 }, (_, i) => AJUSTE_MIN + i * 5);

export default function Calorias() {
  const insets = useSafeAreaInsets();
  const d = useData(() => ({ cfg: getNutri(), corpo: getCorpo() }));
  const [ajuste, setAjuste] = useState<number | null>(d.cfg.ajuste);
  const rec = OBJETIVOS[d.cfg.objetivo].ajuste;
  const a = ajuste ?? rec;
  const m = calcularMeta(d.corpo, { ...d.cfg, ajuste });
  if (!m) return null;
  const mudar = (v: number) => {
    void Haptics.selectionAsync();
    setAjuste(Math.max(AJUSTE_MIN, Math.min(AJUSTE_MAX, v)));
  };
  const botao = (icone: string, v: number, nome: string) => (
    <Pressable onPress={() => mudar(v)} accessibilityLabel={nome} hitSlop={6} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icone} size={17} />
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.md, gap: 12 }}>
        <Card style={{ alignItems: 'center', padding: S.lg }}>
          <Text style={{ color: C.neon, fontSize: 56, fontWeight: '800' }}>{kcal(m.kcal)}</Text>
          <Text style={{ color: C.muted }}>kcal por dia</Text>
          <Text style={{ color: C.white, marginTop: 8 }}>Você gasta cerca de {kcal(m.gasto)} por dia</Text>
        </Card>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[F.h2, { color: C.white }]}>Usar o recomendado</Text>
              <Text style={{ color: C.muted, fontSize: 13 }}>Desligue para ajustar</Text>
            </View>
            <Switch value={ajuste === null} onValueChange={(v) => setAjuste(v ? null : rec)} trackColor={{ true: C.neon, false: C.graphite }} />
          </Row>
        </Card>
        <Card style={{ gap: S.md, opacity: ajuste === null ? 0.5 : 1 }} >
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[F.h2, { color: C.white }]}>Ajuste</Text>
            <Text style={{ color: ajusteRecomendado(a) ? C.neon : C.warn, fontWeight: '800' }}>{a === 0 ? 'O que você gasta' : `${Math.abs(a)}% ${a < 0 ? 'a menos' : 'a mais'}`}</Text>
          </Row>
          <Row style={{ gap: 12 }}>
            {botao('minus', a - 5, 'Comer menos')}
            <Row style={{ flex: 1, gap: 3 }}>
              {PASSOS.map((v) => (
                <Pressable key={v} onPress={() => mudar(v)} accessibilityLabel={`${v}%`} style={{ flex: 1, height: 44, justifyContent: 'center' }}>
                  <View style={{ height: v === a ? 30 : 10, borderRadius: 5, backgroundColor: v === a ? C.white : ajusteRecomendado(v) ? C.neon : C.warn }} />
                </Pressable>
              ))}
            </Row>
            {botao('plus', a + 5, 'Comer mais')}
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ color: C.muted, fontSize: 13 }}>Comer menos</Text>
            <Text style={{ color: C.muted, fontSize: 13 }}>Comer mais</Text>
          </Row>
        </Card>
        <Text style={{ color: C.muted, lineHeight: 20 }}>
          No verde é o recomendado: até 20% a menos ou 10% a mais. O app não passa abaixo de {kcal(pisoKcal(d.corpo, d.cfg.nivel))} kcal{m.travou ? ', e é por isso que a meta parou aí' : ''}.
        </Text>
        <Aviso />
      </ScrollView>
      <View style={{ padding: S.md, paddingBottom: Math.max(insets.bottom, S.md) }}>
        <Button
          title="Salvar"
          onPress={() => {
            saveNutri({ ajuste, manual: null });
            router.back();
          }}
        />
      </View>
    </View>
  );
}

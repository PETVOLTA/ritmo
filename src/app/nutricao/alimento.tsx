import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { BarraMacros, lerNumero, MACROS } from '@/components/nutricao';
import { Text, TextInput } from '@/components/Text';
import { Button, Card, Chip, Empty, Icon, Label, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { diaDe, gr, por100, porcao, REFEICOES, type Refeicao } from '@/lib/nutricao';
import { apagarItem, buscarPorRef, favoritar, favoritos, itemDoDiario, itensDaReceita, mudarQuantidade, registrar } from '@/lib/nutricao-db';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

const FONTE = {
  TACO: 'Tabela TACO (UNICAMP)',
  USDA: 'USDA FoodData Central',
  'Open Food Facts': 'Open Food Facts · confira com o rótulo',
  Você: 'Valores digitados por você',
  Receita: 'Sua receita',
};

export default function AlimentoTela() {
  const p = useLocalSearchParams<{ ref: string; refeicao?: Refeicao; dia?: string; g?: string; item?: string }>();
  const item = useData(() => (p.item ? itemDoDiario(Number(p.item)) : null), [p.item]);
  const a = useData(() => buscarPorRef(p.ref), [p.ref]) ?? (item ? { ref: item.ref, nome: item.nome, ...por100(item, item.gramas), marca: null, medidas: undefined, fonte: 'Você' as const } : null);
  const fav = useData(() => favoritos().includes(p.ref), [p.ref]);
  const [texto, setTexto] = useState(() => gr(Number(p.g ?? item?.gramas ?? 100)).replace('.', ''));
  if (!a) return <Empty icon="fork.knife" title="Alimento não encontrado" text="Ele pode ter sido apagado da sua lista." />;

  const g = lerNumero(texto) ?? 0;
  const m = porcao(a, g);
  const ok = g > 0 && g <= 5000;
  const ref = REFEICOES.find((r) => r.key === (p.refeicao ?? item?.refeicao)) ?? REFEICOES[0];
  const passo = (d: number) => setTexto(gr(Math.max(5, Math.round(g + d))).replace('.', ''));
  const receita = a.fonte === 'Receita' ? itensDaReceita(a.ref) : [];
  const salvar = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (item) mudarQuantidade(item, g);
    else registrar(p.dia ?? diaDe(), ref.key, a, g);
    router.back();
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: ref.nome }} />
      <Row style={{ gap: S.md }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[F.title, { color: C.white, fontSize: 24 }]}>{a.nome}</Text>
          <Text style={{ color: C.muted, fontSize: 13 }}>
            {a.marca ? `${a.marca} · ` : ''}
            {FONTE[a.fonte]}
          </Text>
        </View>
        <Pressable onPress={() => favoritar(p.ref)} hitSlop={12} accessibilityLabel={fav ? 'Tirar dos favoritos' : 'Guardar nos favoritos'}>
          <Icon name={fav ? 'heart.fill' : 'heart'} size={26} color={fav ? C.neon : C.muted} />
        </Pressable>
      </Row>

      <Card style={{ gap: S.md }}>
        <Label>Quantidade</Label>
        <Row style={{ justifyContent: 'center', gap: S.md }}>
          <Pressable onPress={() => passo(-10)} accessibilityLabel="Menos 10 gramas" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="minus" size={18} />
          </Pressable>
          <Row style={{ alignItems: 'baseline', minWidth: 130, justifyContent: 'center' }}>
            <TextInput
              value={texto}
              onChangeText={setTexto}
              keyboardType="decimal-pad"
              keyboardAppearance="dark"
              selectTextOnFocus
              maxLength={6}
              accessibilityLabel="Quantidade em gramas"
              style={{ color: C.white, fontSize: 44, fontWeight: '800', textAlign: 'right', minWidth: 60, padding: 0 }}
            />
            <Text style={{ color: C.muted, fontSize: 20, fontWeight: '700' }}> g</Text>
          </Row>
          <Pressable onPress={() => passo(10)} accessibilityLabel="Mais 10 gramas" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plus" size={18} />
          </Pressable>
        </Row>
        <Row style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          {(a.medidas ?? []).map((x) => (
            <Chip key={x.nome} label={`${x.nome} · ${gr(x.g)} g`} active={Math.abs(g - x.g) < 0.5} onPress={() => setTexto(gr(x.g).replace('.', ''))} />
          ))}
          {!a.medidas?.some((x) => x.g === 100) ? <Chip label="100 g" active={g === 100} onPress={() => setTexto('100')} /> : null}
        </Row>
        {a.medidas && a.fonte !== 'Receita' && a.fonte !== 'Você' ? <Text style={{ color: C.muted, fontSize: 12, textAlign: 'center' }}>Medidas caseiras são aproximadas. Na balança fica certinho.</Text> : null}
      </Card>

      <Card style={{ gap: S.md }}>
        <Text style={{ color: C.neon, fontSize: 40, fontWeight: '800', textAlign: 'center' }}>
          {kcal(m.kcal)}
          <Text style={{ color: C.muted, fontSize: 16, fontWeight: '600' }}> kcal</Text>
        </Text>
        <BarraMacros m={m} altura={10} />
        <Row style={{ justifyContent: 'space-around' }}>
          {MACROS.map(({ k, nome, cor }) => (
            <View key={k} style={{ alignItems: 'center', gap: 2 }}>
              <Text style={{ color: cor, fontSize: 13, fontWeight: '700' }}>{nome}</Text>
              <Text style={{ color: C.white, fontSize: 20, fontWeight: '800' }}>{gr(m[k])} g</Text>
            </View>
          ))}
        </Row>
      </Card>
      {receita.length ? (
        <Card>
          <Label>Na receita</Label>
          {receita.map((i, n) => (
            <Text key={n} style={{ color: C.white, fontSize: 14 }}>
              {gr(i.gramas)} g · {i.nome}
            </Text>
          ))}
        </Card>
      ) : null}

      <Button title={item ? 'Salvar' : `Adicionar em ${ref.nome}`} disabled={!ok} onPress={salvar} />
      {item ? (
        <Button
          title="Tirar da refeição"
          variant="ghost"
          onPress={() =>
            Alert.alert('Tirar da refeição?', a.nome, [
              { text: 'Cancelar', style: 'cancel' },
              {
                text: 'Tirar',
                style: 'destructive',
                onPress: () => {
                  router.back();
                  apagarItem(item.id);
                },
              },
            ])
          }
        />
      ) : null}
      {a.fonte === 'Open Food Facts' || (a.fonte === 'Você' && p.ref !== item?.ref) ? (
        <Text style={{ color: C.neon, fontWeight: '700', textAlign: 'center', padding: 8 }} onPress={() => router.push({ pathname: '/nutricao/novo', params: { ref: a.ref } })}>
          Corrigir os valores
        </Text>
      ) : null}
    </ScrollView>
  );
}

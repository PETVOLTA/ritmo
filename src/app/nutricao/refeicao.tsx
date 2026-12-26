import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, ScrollView, View } from 'react-native';

import { BarraMacros, LinhaAlimento, MACROS, resumoMacros } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button, Card, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { diaDe, gr, REFEICOES, somar, textoQtd, type Refeicao } from '@/lib/nutricao';
import { apagarItem, itensDoDia, salvarReceita } from '@/lib/nutricao-db';
import { C, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

export default function RefeicaoTela() {
  const p = useLocalSearchParams<{ refeicao: Refeicao; dia?: string }>();
  const dia = p.dia ?? diaDe();
  const r = REFEICOES.find((x) => x.key === p.refeicao) ?? REFEICOES[0];
  const itens = useData(() => itensDoDia(dia).filter((i) => i.refeicao === r.key), [dia, r.key]);
  const t = somar(itens);
  const receita = () =>
    Alert.prompt('Salvar como receita', 'Dê um nome. Depois é só tocar para usar de novo.', (nome) => {
      if (!nome?.trim()) return;
      salvarReceita(nome.trim().slice(0, 60), itens);
      Alert.alert('Receita salva', 'Ela aparece em Adicionar → Receitas e na busca.');
    });
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: r.nome }} />
      <Card style={{ gap: S.md }}>
        <Text style={{ color: C.neon, fontSize: 40, fontWeight: '800', textAlign: 'center' }}>
          {kcal(t.kcal)}
          <Text style={{ color: C.muted, fontSize: 16, fontWeight: '600' }}> kcal</Text>
        </Text>
        <BarraMacros m={t} altura={10} />
        <Row style={{ justifyContent: 'space-around' }}>
          {MACROS.map(({ k, nome, cor }) => (
            <View key={k} style={{ alignItems: 'center', gap: 2 }}>
              <Text style={{ color: cor, fontSize: 13, fontWeight: '700' }}>{nome}</Text>
              <Text style={{ color: C.white, fontSize: 18, fontWeight: '800' }}>{gr(t[k])} g</Text>
            </View>
          ))}
        </Row>
      </Card>
      <View>
        {itens.map((i) => (
          <LinhaAlimento
            key={i.id}
            nome={i.nome}
            sub={`${textoQtd(i)} · ${resumoMacros(i)}`}
            kcalV={i.kcal}
            icone="trash"
            cor={C.muted}
            onPress={() => router.push({ pathname: '/nutricao/alimento', params: { ref: i.ref, item: String(i.id) } })}
            onMais={() => apagarItem(i.id)}
          />
        ))}
        {!itens.length ? <Text style={{ color: C.muted }}>Nada registrado aqui ainda.</Text> : null}
      </View>
      <Button title="Adicionar alimento" icon="plus" onPress={() => router.push({ pathname: '/nutricao/adicionar', params: { refeicao: r.key, dia } })} />
      {itens.length > 1 ? <Button title="Salvar como receita" variant="secondary" onPress={receita} /> : null}
    </ScrollView>
  );
}

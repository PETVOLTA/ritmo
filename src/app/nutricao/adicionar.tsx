import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LinhaAlimento, resumoMacros } from '@/components/nutricao';
import { Text, TextInput } from '@/components/Text';
import { Button, Chip, Icon, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { buscar, diaDe, porcao, REFEICOES, somar, textoQtd, type Alimento, type Refeicao } from '@/lib/nutricao';
import { apagarAlimento, buscarPorRef, favoritos, itensDoDia, meusAlimentos, qtdInicial, recentes, registrar, repetir, ultimaIgual } from '@/lib/nutricao-db';
import { C, F, R, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

type Lista = 'recentes' | 'favoritos' | 'meus' | 'receitas';
const LISTAS: { key: Lista; nome: string; vazio: string }[] = [
  { key: 'recentes', nome: 'Recentes', vazio: 'O que você registrar aparece aqui para repetir com um toque. Comece buscando um alimento.' },
  { key: 'favoritos', nome: 'Favoritos', vazio: 'Abra um alimento e toque no coração para guardar aqui.' },
  { key: 'meus', nome: 'Meus', vazio: 'Alimentos que você digitar ou ler pelo código de barras ficam aqui.' },
  { key: 'receitas', nome: 'Receitas', vazio: 'Monte uma refeição, abra ela e toque em "Salvar como receita".' },
];
const COMUNS = ['t3', 't561', 't410', 't488', 't182', 't53', 't7', 'u1', 't88', 't377'];

export default function Adicionar() {
  const insets = useSafeAreaInsets();
  const p = useLocalSearchParams<{ refeicao?: Refeicao; dia?: string }>();
  const refeicao = REFEICOES.find((r) => r.key === p.refeicao) ?? REFEICOES[0];
  const dia = p.dia ?? diaDe();
  const [texto, setTexto] = useState('');
  const [lista, setLista] = useState<Lista>('recentes');
  const d = useData(() => ({ meus: meusAlimentos(), rec: recentes(), fav: favoritos(), itens: itensDoDia(dia).filter((i) => i.refeicao === refeicao.key), ultima: ultimaIgual(dia, refeicao.key) }), [dia, refeicao.key]);
  const qtdDe = (a: Alimento) => d.rec.find((r) => r.a.ref === a.ref)?.q ?? qtdInicial(a);

  const busca = texto.trim().length > 0;
  const dados = useMemo(() => {
    if (busca) return buscar(texto, d.meus, 40, d.rec.map((r) => r.a.ref));
    if (lista === 'recentes') return d.rec.map((r) => r.a);
    if (lista === 'favoritos') return d.fav.flatMap((r) => buscarPorRef(r) ?? []);
    return d.meus.filter((a) => (a.fonte === 'Receita') === (lista === 'receitas'));
  }, [busca, texto, lista, d]);
  const sugestoes = !busca && lista === 'recentes' && !dados.length;
  const mostrar = sugestoes ? COMUNS.flatMap((r) => buscarPorRef(r) ?? []) : dados;

  const somar1 = (a: Alimento) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    registrar(dia, refeicao.key, a, qtdDe(a));
  };
  const abrir = (a: Alimento) => {
    const q = qtdDe(a);
    router.push({ pathname: '/nutricao/alimento', params: { ref: a.ref, refeicao: refeicao.key, dia, medida: q.medida, n: String(q.n) } });
  };
  const total = somar(d.itens);
  const atalho = (icone: string, titulo: string, sub: string, onPress: () => void) => (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: R.md, padding: 14, opacity: pressed ? 0.7 : 1 })}>
      <Icon name={icone} size={24} color={C.neon} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.white, fontWeight: '700' }}>{titulo}</Text>
        <Text style={{ color: C.muted, fontSize: 12 }}>{sub}</Text>
      </View>
    </Pressable>
  );

  const topo = (
    <View style={{ gap: 12, paddingBottom: 6 }}>
      {!busca ? (
        <Row style={{ gap: 10 }}>
          {atalho('barcode.viewfinder', 'Ler código', 'com a câmera', () => router.push({ pathname: '/nutricao/codigo', params: { refeicao: refeicao.key, dia } }))}
          {atalho('square.and.pencil', 'Digitar', 'valores do rótulo', () => router.push({ pathname: '/nutricao/novo', params: { refeicao: refeicao.key, dia } }))}
        </Row>
      ) : null}
      {!busca && d.ultima && !d.itens.length ? (
        <Pressable
          onPress={() => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            repetir(dia, refeicao.key, d.ultima!.itens);
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.neonDim, borderRadius: R.md, padding: 14 }}>
          <Icon name="arrow.counterclockwise" size={18} color={C.neon} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.white, fontWeight: '700' }}>Repetir a última vez</Text>
            <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={1}>
              {d.ultima.itens.map((i) => i.nome).join(', ')}
            </Text>
          </View>
          <Text style={{ color: C.neon, fontWeight: '800' }}>{kcal(somar(d.ultima.itens).kcal)} kcal</Text>
        </Pressable>
      ) : null}
      {!busca ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -S.md }} contentContainerStyle={{ gap: 6, paddingHorizontal: S.md }}>
          {LISTAS.map((l) => (
            <Chip key={l.key} label={l.nome} active={lista === l.key} onPress={() => setLista(l.key)} />
          ))}
        </ScrollView>
      ) : null}
      {sugestoes ? <Text style={{ color: C.muted, fontSize: 13 }}>Os mais comuns para começar. Busque qualquer outro lá em cima.</Text> : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: refeicao.nome }} />
      <View style={{ padding: S.md, paddingBottom: 12 }}>
        <Row style={{ gap: 10, borderWidth: 1.5, borderColor: C.neon, borderRadius: R.md, paddingHorizontal: 14, backgroundColor: C.card }}>
          <Icon name="magnifyingglass" size={18} color={C.muted} />
          <TextInput
            value={texto}
            onChangeText={setTexto}
            placeholder="Buscar alimento"
            placeholderTextColor={C.muted}
            keyboardAppearance="dark"
            autoCorrect={false}
            returnKeyType="search"
            style={{ flex: 1, color: C.white, fontSize: 17, paddingVertical: 14 }}
          />
          {texto ? (
            <Pressable onPress={() => setTexto('')} hitSlop={10} accessibilityLabel="Limpar busca">
              <Icon name="xmark.circle.fill" size={18} color={C.muted} />
            </Pressable>
          ) : null}
        </Row>
      </View>
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: S.md, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        data={mostrar}
        keyExtractor={(a) => a.ref}
        ListHeaderComponent={topo}
        renderItem={({ item: a }) => {
          const q = qtdDe(a);
          const m = porcao(a, q.gramas);
          return (
            <LinhaAlimento
              nome={a.nome}
              sub={`${textoQtd({ ...q, unidade: a.unidade })} · ${resumoMacros(m)}${a.marca ? ` · ${a.marca}` : ''}`}
              kcalV={m.kcal}
              onPress={() => abrir(a)}
              onMais={() => somar1(a)}
            />
          );
        }}
        ListEmptyComponent={
          <View style={{ paddingVertical: S.lg, gap: S.md }}>
            <Text style={{ color: C.muted, lineHeight: 21 }}>{busca ? `Não achei "${texto.trim()}". Tente uma palavra só, leia o código de barras ou digite os valores do rótulo.` : LISTAS.find((l) => l.key === lista)!.vazio}</Text>
            {busca ? <Button title="Digitar os valores" variant="secondary" onPress={() => router.push({ pathname: '/nutricao/novo', params: { refeicao: refeicao.key, dia, nome: texto.trim() } })} /> : null}
          </View>
        }
        ListFooterComponent={
          !busca && (lista === 'meus' || lista === 'receitas') && dados.length ? (
            <Text
              style={{ color: C.muted, fontSize: 13, paddingVertical: S.md }}
              onPress={() =>
                Alert.alert('Apagar qual?', undefined, [
                  ...dados.slice(0, 6).map((a) => ({ text: a.nome, style: 'destructive' as const, onPress: () => apagarAlimento(a.ref) })),
                  { text: 'Cancelar', style: 'cancel' as const },
                ])
              }>
              Apagar da lista…
            </Text>
          ) : undefined
        }
      />
      {d.itens.length ? (
        <View style={{ padding: S.md, paddingBottom: Math.max(insets.bottom, S.md), borderTopWidth: 1, borderTopColor: C.graphite, gap: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[F.body, { color: C.white }]}>
              {d.itens.length} {d.itens.length === 1 ? 'item' : 'itens'} · {resumoMacros(total)}
            </Text>
            <Text style={{ color: C.neon, fontWeight: '800' }}>{kcal(total.kcal)} kcal</Text>
          </Row>
          <Button title="Concluir" onPress={() => router.back()} />
        </View>
      ) : null}
    </View>
  );
}

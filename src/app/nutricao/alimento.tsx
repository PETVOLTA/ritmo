import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';

import { BarraMacros, lerNumero, MACROS } from '@/components/nutricao';
import { Text, TextInput } from '@/components/Text';
import { Button, Card, Chip, Empty, Field, Icon, Label, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { diaDe, gr, gramasPorMl, por100, porcao, REFEICOES, unidadesDe, type Alimento, type Refeicao } from '@/lib/nutricao';
import { apagarItem, apagarMedida, buscarPorRef, favoritar, favoritos, itemDoDiario, itensDaReceita, minhasMedidas, mudarQuantidade, qtdInicial, registrar, salvarMedida } from '@/lib/nutricao-db';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

const FONTE = {
  TACO: 'Tabela TACO (UNICAMP)',
  IBGE: 'Tabela do IBGE (POF 2008-2009)',
  USDA: 'USDA FoodData Central',
  'Open Food Facts': 'Open Food Facts · confira com o rótulo',
  Você: 'Valores digitados por você',
  Receita: 'Sua receita',
};
const escreve = (n: number) => gr(n).replace('.', '');

export default function AlimentoTela() {
  const p = useLocalSearchParams<{ ref: string; refeicao?: Refeicao; dia?: string; medida?: string; n?: string; item?: string }>();
  const item = useData(() => (p.item ? itemDoDiario(Number(p.item)) : null), [p.item]);
  const guardado = useData(() => buscarPorRef(p.ref), [p.ref]);
  const a: Alimento | null = guardado ?? (item ? { ref: item.ref, nome: item.nome, ...por100(item, item.gramas), unidade: item.unidade ?? 'g', fonte: 'Você' } : null);
  const fav = useData(() => favoritos().includes(p.ref), [p.ref]);
  const minhas = useData(() => minhasMedidas(p.ref), [p.ref]);
  const [q, setQ] = useState(() => {
    if (item) return { medida: item.medida && item.n ? item.medida : (item.unidade ?? 'g'), texto: escreve(item.medida && item.n ? item.n : item.gramas) };
    if (p.medida && p.n) return { medida: p.medida, texto: escreve(Number(p.n)) };
    const i = a ? qtdInicial(a) : { medida: 'g', n: 100 };
    return { medida: i.medida, texto: escreve(i.n) };
  });
  const [form, setForm] = useState<{ antiga?: string; nome: string; peso: string; un: 'g' | 'ml' } | null>(null);
  if (!a) return <Empty icon="fork.knife" title="Alimento não encontrado" text="Ele pode ter sido apagado da sua lista." />;

  const base = a.unidade ?? 'g';
  const unidades = unidadesDe(a, minhas);
  // medida apagada depois de registrada: continua valendo pelo peso que tinha
  if (item?.medida && item.n && !unidades.some((u) => u.nome === item.medida)) unidades.unshift({ nome: item.medida, g: item.gramas / item.n });
  const un = unidades.find((u) => u.nome === q.medida) ?? unidades[unidades.length - 1];
  const simples = un.nome === 'g' || un.nome === 'ml';
  const n = lerNumero(q.texto) ?? 0;
  const gramas = Math.round(n * un.g * 10) / 10;
  const m = porcao(a, gramas);
  const ok = gramas > 0 && gramas <= 5000;
  const ref = REFEICOES.find((r) => r.key === (p.refeicao ?? item?.refeicao)) ?? REFEICOES[0];
  const passo = simples ? 10 : 0.5;
  const mudar = (s: 1 | -1) => setQ({ medida: un.nome, texto: escreve(Math.max(passo, Math.round((n + s * passo) * 10) / 10)) });
  const trocar = (nome: string) => {
    void Haptics.selectionAsync();
    const novo = unidades.find((u) => u.nome === nome)!;
    // de g para ml (e vice-versa) mantém a quantidade; medida caseira começa em 1
    const v = nome === 'g' || nome === 'ml' ? Math.round((gramas || 100) / novo.g) : 1;
    setQ({ medida: nome, texto: escreve(v) });
  };
  const receita = a.fonte === 'Receita' ? itensDaReceita(a.ref) : [];
  const gml = gramasPorMl(a);
  const pesoForm = form ? lerNumero(form.peso) : null;
  const nomeForm = form?.nome.trim().toLowerCase() ?? '';
  const formOk = !!pesoForm && pesoForm > 0 && pesoForm <= 3000 && nomeForm.length > 0 && !['g', 'ml'].includes(nomeForm);
  const gravarMedida = () => {
    if (!form || !formOk) return;
    const g = form.un === base ? pesoForm! : form.un === 'ml' ? pesoForm! * (gml ?? 1) : pesoForm! / (gml ?? 1);
    salvarMedida(a.ref, { nome: nomeForm, g: Math.round(g * 10) / 10 }, form.antiga);
    setQ({ medida: nomeForm, texto: '1' });
    setForm(null);
  };
  const salvar = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const qtd = { gramas, medida: un.nome, n };
    if (item) mudarQuantidade(item, qtd);
    else registrar(p.dia ?? diaDe(), ref.key, a, qtd);
    router.back();
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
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
        <Row style={{ justifyContent: 'space-between', gap: S.sm }}>
          <Pressable onPress={() => mudar(-1)} accessibilityLabel="Diminuir" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="minus" size={18} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Row style={{ alignItems: 'baseline', justifyContent: 'center' }}>
              <TextInput
                value={q.texto}
                onChangeText={(t) => setQ({ medida: un.nome, texto: t })}
                keyboardType="decimal-pad"
                keyboardAppearance="dark"
                selectTextOnFocus
                maxLength={6}
                accessibilityLabel={`Quantidade em ${un.nome}`}
                style={{ color: C.white, fontSize: 44, fontWeight: '800', textAlign: 'right', minWidth: 50, padding: 0 }}
              />
              {simples ? <Text style={{ color: C.muted, fontSize: 20, fontWeight: '700' }}> {un.nome}</Text> : null}
            </Row>
            {!simples ? (
              <Text style={{ color: C.muted, fontSize: 14, textAlign: 'center' }}>
                {un.nome} · {gr(gramas)} {base}
              </Text>
            ) : null}
          </View>
          <Pressable onPress={() => mudar(1)} accessibilityLabel="Aumentar" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plus" size={18} />
          </Pressable>
        </Row>
        <Row style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          {unidades.map((u) => (
            <Chip key={u.nome} label={u.nome === 'g' ? 'gramas' : u.nome === 'ml' ? 'ml' : `${u.nome} · ${gr(u.g)} ${base}`} active={un.nome === u.nome} onPress={() => trocar(u.nome)} />
          ))}
        </Row>
        {!form ? (
          <Row style={{ justifyContent: 'center', gap: S.lg }}>
            {!simples && a.fonte !== 'Receita' ? (
              <Text style={{ color: C.neon, fontWeight: '700', padding: 6 }} onPress={() => setForm({ antiga: un.nome, nome: un.nome, peso: escreve(un.g), un: base })}>
                Editar porção
              </Text>
            ) : null}
            <Text style={{ color: C.neon, fontWeight: '700', padding: 6 }} onPress={() => setForm({ nome: '', peso: '', un: base })}>
              + Outra medida
            </Text>
          </Row>
        ) : (
          <View style={{ gap: 12, borderTopWidth: 1, borderTopColor: C.graphite, paddingTop: S.md }}>
            <Field label="Nome da medida" value={form.nome} onChangeText={(t) => setForm({ ...form, nome: t })} placeholder="Ex.: fatia, copo, unidade" maxLength={24} autoCapitalize="none" />
            <Row style={{ gap: 10, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <Field label="Quanto tem em 1" value={form.peso} onChangeText={(t) => setForm({ ...form, peso: t })} keyboardType="decimal-pad" placeholder="Ex.: 30" />
              </View>
              <Row style={{ gap: 6, height: 52 }}>
                <Chip label="g" active={form.un === 'g'} onPress={() => setForm({ ...form, un: 'g' })} />
                {gml ? <Chip label="ml" active={form.un === 'ml'} onPress={() => setForm({ ...form, un: 'ml' })} /> : null}
              </Row>
            </Row>
            <Button title="Salvar medida" disabled={!formOk} onPress={gravarMedida} />
            <Row style={{ justifyContent: 'center', gap: S.lg }}>
              {form.antiga && minhas.some((x) => x.nome === form.antiga) ? (
                <Text
                  style={{ color: C.muted, fontWeight: '700', padding: 6 }}
                  onPress={() => {
                    apagarMedida(a.ref, form.antiga!);
                    setForm(null);
                    setQ({ medida: base, texto: escreve(gramas || 100) });
                  }}>
                  Apagar medida
                </Text>
              ) : null}
              <Text style={{ color: C.muted, fontWeight: '700', padding: 6 }} onPress={() => setForm(null)}>
                Cancelar
              </Text>
            </Row>
          </View>
        )}
        {!form && (a.fonte === 'TACO' || a.fonte === 'IBGE' || a.fonte === 'USDA') && a.medidas ? <Text style={{ color: C.muted, fontSize: 12, textAlign: 'center' }}>Medidas caseiras são aproximadas. Na balança fica certinho.</Text> : null}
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
          {receita.map((i, x) => (
            <Text key={x} style={{ color: C.white, fontSize: 14 }}>
              {i.nome} · {i.qtd ?? `${gr(i.gramas)} g`}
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
      {guardado && (guardado.fonte === 'Open Food Facts' || guardado.fonte === 'Você') ? (
        <Text style={{ color: C.neon, fontWeight: '700', textAlign: 'center', padding: 8 }} onPress={() => router.push({ pathname: '/nutricao/novo', params: { ref: a.ref } })}>
          Corrigir os valores
        </Text>
      ) : null}
    </ScrollView>
  );
}

// Aba Academia: treino de hoje (rodízio A → B → C), minhas fichas, recordes de carga e treino em andamento.
import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { comecarFicha } from '@/components/academia';
import { Button, Empty, Icon, Label } from '@/components/ui';
import {
  focoDaFicha,
  fmtKg,
  getSessao,
  haQuanto,
  historico,
  listFichas,
  minutosEstimados,
  modeloABC,
  proximaFicha,
  recordes,
  saveFichas,
  seriesFeitas,
  seriesTotal,
} from '@/lib/academia';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

const GOLD = '#FFC24D';

export default function Academia() {
  const insets = useSafeAreaInsets();
  const fichas = useData(listFichas);
  const hist = useData(historico);
  const sessao = useData(getSessao);
  const hoje = proximaFicha(fichas, hist);
  const prs = recordes(hist).slice(0, 6);
  const ultimaDaFicha = (id: string) => hist.find((r) => r.fichaId === id)?.ts ?? null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ padding: S.md, paddingTop: insets.top + S.md, gap: S.md, paddingBottom: 140 }}>
      <Text style={[F.title, { color: C.white, fontSize: 30 }]}>Academia</Text>

      {sessao ? (
        <Pressable
          onPress={() => router.push('/academia/treino')}
          style={{ backgroundColor: '#2A2108', borderColor: GOLD, borderWidth: 1, borderRadius: 18, padding: 16, gap: 6 }}>
          <Text style={{ color: GOLD, fontWeight: '900', letterSpacing: 1.2 }}>TREINO EM ANDAMENTO</Text>
          <Text style={[F.h2, { color: C.white }]}>{sessao.fichaName}</Text>
          <Text style={{ color: C.muted, fontWeight: '600' }}>
            {seriesFeitas(sessao)} de {seriesTotal(sessao)} séries · toque para continuar
          </Text>
        </Pressable>
      ) : hoje ? (
        <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 16, gap: 10, borderWidth: 1, borderColor: C.neon }}>
          <Label>Treino de hoje</Label>
          <View style={{ gap: 2 }}>
            <Text style={[F.title, { color: C.white }]}>{hoje.name}</Text>
            <Text style={{ color: C.muted, fontWeight: '600' }}>
              {focoDaFicha(hoje)} · {hoje.items.length} exercícios · ~{minutosEstimados(hoje)} min
            </Text>
          </View>
          <Button title="Começar" icon="play.fill" onPress={() => comecarFicha(hoje)} />
        </View>
      ) : null}

      {fichas.length ? (
        <View style={{ gap: S.sm }}>
          <Label>Minhas fichas</Label>
          {fichas.map((f) => {
            const ts = ultimaDaFicha(f.id);
            return (
              <Pressable
                key={f.id}
                onPress={() => router.push(`/academia/ficha/${f.id}`)}
                style={({ pressed }) => ({
                  backgroundColor: pressed ? C.graphite : C.card,
                  borderRadius: 16,
                  padding: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                })}>
                <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.neonDim, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: C.neon, fontWeight: '900', fontSize: 18 }}>{f.name.replace(/^Ficha\s*/i, '').slice(0, 2) || '•'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[F.h2, { color: C.white }]}>{f.name}</Text>
                  <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600' }}>
                    {focoDaFicha(f)} · {f.items.length} exerc.{ts ? ` · ${haQuanto(ts)}` : ''}
                  </Text>
                </View>
                <Pressable hitSlop={10} onPress={() => comecarFicha(f)} accessibilityLabel={`Começar ${f.name}`}>
                  <Icon name="play.circle.fill" size={32} color={C.neon} />
                </Pressable>
              </Pressable>
            );
          })}
          <Button title="Nova ficha" icon="plus" variant="ghost" onPress={() => router.push('/academia/ficha/novo')} />
        </View>
      ) : (
        <View style={{ gap: S.md }}>
          <Empty
            icon="dumbbell.fill"
            title="Monte sua primeira ficha"
            text="Crie suas fichas A, B, C… com os exercícios, séries, repetições, carga e descanso. Na hora do treino o app conta o descanso e lembra a carga da última vez."
          />
          <Button title="Criar ficha" icon="plus" onPress={() => router.push('/academia/ficha/novo')} />
          <Button
            title="Começar com modelo ABC"
            icon="square.stack.3d.up.fill"
            variant="secondary"
            onPress={() => {
              saveFichas(modeloABC());
            }}
          />
          <Text style={{ color: C.muted, textAlign: 'center', fontSize: 13 }}>O modelo é só um ponto de partida: dá para trocar tudo depois.</Text>
        </View>
      )}

      {prs.length ? (
        <View style={{ gap: S.sm }}>
          <Label>Recordes de carga</Label>
          <View style={{ backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 14 }}>
            {prs.map((p, i) => (
              <View
                key={p.name}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingVertical: 12,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: C.graphite,
                }}>
                <Text style={{ color: C.white, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={{ color: GOLD, fontWeight: '900' }}>
                  {fmtKg(p.kg)} kg <Text style={{ color: C.muted, fontWeight: '600' }}>× {p.reps}</Text>
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <Text style={{ color: C.gray, textAlign: 'center', fontSize: 12 }}>Em breve: receba a ficha do seu personal direto no app.</Text>
    </ScrollView>
  );
}

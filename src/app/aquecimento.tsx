// Aquecimento antes da corrida: 500 m, 1 km, 2 km ou montado, com o pace calculado para a pessoa.
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button, Icon, Label, Row } from '@/components/ui';
import { personalRecords } from '@/lib/db';
import { fmtDuration } from '@/lib/geo';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';
import { etapasAquecimento, FORCAS, metrosAquecimento, minutosAquecimento, origemDoRitmo, PRONTOS, type AquecKey, type Forca, type Trecho } from '@/lib/warmup';
import { aquecimentoEscolhido, distText, escolherAquecimento, meuAquecimento, paceText, ritmoDeLimiar, salvarMeuAquecimento } from '@/lib/workouts';

const OPCOES: { key: AquecKey; nome: string }[] = [
  { key: '500', nome: '500 m' },
  { key: '1k', nome: '1 km' },
  { key: '2k', nome: '2 km' },
  { key: 'meu', nome: 'Montar' },
];

function Bolinha({ sinal, onPress, label }: { sinal: string; onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityLabel={label} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={sinal} size={15} color={C.white} />
    </Pressable>
  );
}

export default function Aquecimento() {
  const insets = useSafeAreaInsets();
  const [key, setKey] = useState<AquecKey>(aquecimentoEscolhido() ?? '1k');
  const [meu, setMeu] = useState<Trecho[]>(meuAquecimento);
  const limiar = useData(ritmoDeLimiar);
  const origem = useData(() => origemDoRitmo(personalRecords('run')));
  const etapas = useMemo(() => etapasAquecimento(key, limiar, meu), [key, limiar, meu]);

  const mudar = (i: number, t: Partial<Trecho>) => setMeu(meu.map((x, j) => (j === i ? { ...x, ...t } : x)));
  const usar = () => {
    if (key === 'meu') salvarMeuAquecimento(meu);
    escolherAquecimento(key);
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 30 }}>
        <Row style={{ gap: 8 }}>
          {OPCOES.map((o) => {
            const on = key === o.key;
            const e = o.key === 'meu' ? null : etapasAquecimento(o.key, limiar);
            return (
              <Pressable
                key={o.key}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setKey(o.key);
                }}
                style={{ flex: 1, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.neon : C.card }}>
                <Text style={{ color: on ? C.bg : C.white, fontWeight: '900', fontSize: 17 }}>{o.nome}</Text>
                <Text style={{ color: on ? C.bg : C.muted, fontWeight: '600', fontSize: 12, opacity: on ? 0.75 : 1 }}>{e ? `~${minutosAquecimento(e)} min` : 'do seu jeito'}</Text>
              </Pressable>
            );
          })}
        </Row>

        {key === 'meu' ? (
          <View style={{ gap: 10 }}>
            {meu.map((t, i) => (
              <View key={i} style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 12 }}>
                <Row style={{ gap: 12 }}>
                  <Bolinha sinal="minus" label="Diminuir a distância" onPress={() => mudar(i, { dist: Math.max(100, t.dist - 100) })} />
                  <Text style={{ color: C.white, fontWeight: '900', fontSize: 22, minWidth: 82, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{distText(t.dist)}</Text>
                  <Bolinha sinal="plus" label="Aumentar a distância" onPress={() => mudar(i, { dist: Math.min(5000, t.dist + 100) })} />
                  <View style={{ flex: 1 }} />
                  {meu.length > 1 ? (
                    <Pressable hitSlop={12} onPress={() => setMeu(meu.filter((_, j) => j !== i))} accessibilityLabel="Tirar este trecho">
                      <Icon name="trash" size={17} color={C.muted} />
                    </Pressable>
                  ) : null}
                </Row>
                <Row style={{ gap: 6 }}>
                  {(Object.keys(FORCAS) as Forca[]).map((f) => {
                    const on = t.forca === f;
                    return (
                      <Pressable key={f} onPress={() => mudar(i, { forca: f })} style={{ flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? FORCAS[f].cor : C.graphite }}>
                        <Text style={{ color: on ? C.bg : C.white, fontWeight: '800', fontSize: 14 }}>{FORCAS[f].nome}</Text>
                      </Pressable>
                    );
                  })}
                </Row>
              </View>
            ))}
            {meu.length < 6 ? <Button title="Mais um trecho" icon="plus" variant="ghost" onPress={() => setMeu([...meu, { dist: 200, forca: 'medio' }])} /> : null}
            <Text style={{ color: C.muted, fontWeight: '600', textAlign: 'center' }}>
              Total: {distText(metrosAquecimento(etapas))} · ~{minutosAquecimento(etapas)} min
            </Text>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Label>{PRONTOS[key].para}</Label>
            {PRONTOS[key].trechos.map((t, i) => (
              <Row key={i} style={{ gap: 14, backgroundColor: C.card, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 }}>
                <View style={{ width: 8, height: 36, borderRadius: 4, backgroundColor: FORCAS[t.forca].cor }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.white, fontWeight: '900', fontSize: 18 }}>{distText(t.dist)}</Text>
                  <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13 }}>{FORCAS[t.forca].dica}</Text>
                </View>
                {etapas[i]?.pace ? (
                  <Text style={[F.num, { color: FORCAS[t.forca].cor, fontSize: 22 }]}>
                    {paceText(etapas[i].pace)}
                    <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600' }}> /km</Text>
                  </Text>
                ) : (
                  <Text style={{ color: FORCAS[t.forca].cor, fontWeight: '800', fontSize: 17 }}>{FORCAS[t.forca].nome}</Text>
                )}
              </Row>
            ))}
            {PRONTOS[key].aceleracoes ? (
              <Row style={{ gap: 14, backgroundColor: C.card, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 }}>
                <View style={{ width: 8, height: 36, borderRadius: 4, backgroundColor: C.hr }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.white, fontWeight: '900', fontSize: 18 }}>{PRONTOS[key].aceleracoes} acelerações</Text>
                  <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13 }}>60 m crescendo e 40 m soltando o corpo</Text>
                </View>
              </Row>
            ) : null}
          </View>
        )}

        <View style={{ padding: 14, borderRadius: 16, backgroundColor: C.neonDim, gap: 3 }}>
          <Text style={{ color: C.neon, fontWeight: '800', fontSize: 15 }}>{limiar && origem ? 'Feito para o seu ritmo' : 'Vá pela sensação'}</Text>
          <Text style={{ color: C.white, opacity: 0.85, lineHeight: 20 }}>
            {limiar && origem
              ? `Calculado pelo seu melhor ${origem.label} (${fmtDuration(origem.time)}). Se você melhorar, ele acompanha.`
              : 'Grave uma corrida de pelo menos 1 km e o app passa a sugerir o pace certo para você.'}
          </Text>
        </View>
        <Text style={{ color: C.muted, fontWeight: '600', lineHeight: 20 }}>
          O app avisa cada trecho por voz e, no fim, segue com a sua corrida. O pace médio da corrida não conta o aquecimento.
        </Text>
      </ScrollView>
      <View style={{ padding: S.md, paddingBottom: insets.bottom + S.sm }}>
        <Button title="Usar este aquecimento" icon="flame.fill" onPress={usar} style={{ minHeight: 60 }} />
      </View>
    </View>
  );
}

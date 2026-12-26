// Personal → aluno: escolhe as fichas, o dia de cada uma e manda o link pelo WhatsApp.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActionSheetIOS, Alert, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button, Empty, Field, Icon, Row } from '@/components/ui';
import { apelidoFicha, DIAS, getSemana, listFichas, ORDEM_DIAS, tituloFicha } from '@/lib/academia';
import { planoAcademia } from '@/lib/plano-link';
import { enviarPlano, meuNome } from '@/lib/planos';
import { C, F, R, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

export default function Enviar() {
  const insets = useSafeAreaInsets();
  const { ficha } = useLocalSearchParams<{ ficha?: string }>();
  const fichas = useData(() => listFichas().filter((f) => f.items.length));
  // começa com a ficha escolhida, ou com a semana inteira como ela está
  const [dias, setDias] = useState<Record<string, { on: boolean; dia: number | null }>>(() => {
    const sem = getSemana();
    return Object.fromEntries(
      fichas.map((f) => {
        const dia = sem.findIndex((d) => d?.ficha === f.id);
        return [f.id, { on: ficha ? f.id === ficha : dia >= 0, dia: dia >= 0 ? dia : null }];
      }),
    );
  });
  const [nome, setNome] = useState('');
  const [de, setDe] = useState(meuNome);
  const [enviando, setEnviando] = useState(false);
  // ficha criada agora, para esse aluno: já entra marcada
  const estado = (id: string) => dias[id] ?? { on: true, dia: null };
  const escolhidas = fichas.filter((f) => estado(f.id).on);

  const mudarDia = (id: string) => {
    const ops = ORDEM_DIAS;
    ActionSheetIOS.showActionSheetWithOptions({ title: 'Em que dia o aluno faz?', options: ['Cancelar', 'Sem dia', ...ops.map((d) => DIAS[d])], cancelButtonIndex: 0, userInterfaceStyle: 'dark' }, (i) => {
      if (!i) return;
      const dia = i === 1 ? null : ops[i - 2];
      // um treino por dia: quem estava nesse dia fica sem dia
      setDias((o) => ({ ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.dia === dia && dia != null ? { ...v, dia: null } : v])), [id]: { on: true, dia } }));
    });
  };
  const enviar = async () => {
    setEnviando(true);
    try {
      const titulo = nome.trim() || (escolhidas.length === 1 ? tituloFicha(escolhidas[0]) : `Treino da semana · ${escolhidas.length} dias`);
      if (await enviarPlano(planoAcademia(titulo, de, escolhidas.map((f) => ({ dia: estado(f.id).dia, ficha: f }))))) router.back();
    } catch (e) {
      Alert.alert('Não enviou', (e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: 'Enviar treino' }} />
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Text style={{ color: C.muted, lineHeight: 21 }}>Escolha os treinos e o dia de cada um. Quem receber o link vê o treino e coloca no app com um toque.</Text>
        <Field label="Nome do treino" value={nome} onChangeText={setNome} placeholder="Ex.: Hipertrofia da Ana" maxLength={60} />
        <Field label="Quem está enviando" value={de} onChangeText={setDe} placeholder="Seu nome" maxLength={40} />
        <View style={{ gap: 8 }}>
          {fichas.map((f) => {
            const d = estado(f.id);
            return (
              <Row key={f.id} style={{ backgroundColor: C.card, borderRadius: R.md, borderWidth: 1.5, borderColor: d.on ? C.neon : C.card }}>
                <Pressable onPress={() => setDias((o) => ({ ...o, [f.id]: { ...d, on: !d.on } }))} accessibilityState={{ checked: d.on }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
                  <Icon name={d.on ? 'checkmark.circle.fill' : 'circle'} size={22} color={d.on ? C.neon : C.gray} />
                  <View style={{ flex: 1 }}>
                    <Text style={[F.h2, { color: C.white }]} numberOfLines={1}>
                      {tituloFicha(f)}
                    </Text>
                    <Text style={{ color: C.muted, fontSize: 13 }}>
                      {apelidoFicha(f) ? `${apelidoFicha(f)} · ` : ''}
                      {f.items.length} {f.items.length === 1 ? 'exercício' : 'exercícios'}
                    </Text>
                  </View>
                </Pressable>
                <Pressable onPress={() => mudarDia(f.id)} style={{ paddingHorizontal: 14, paddingVertical: 18 }} accessibilityLabel={`Mudar o dia de ${tituloFicha(f)}`}>
                  <Text style={{ color: C.neon, fontWeight: '700' }}>{d.dia == null ? 'Sem dia' : DIAS[d.dia]}</Text>
                </Pressable>
              </Row>
            );
          })}
        </View>
        {!fichas.length ? <Empty icon="dumbbell.fill" title="Nenhuma ficha ainda" text="Crie a primeira ficha do aluno no botão abaixo." /> : null}
        <Button title="Criar ficha para o aluno" icon="plus" variant="secondary" onPress={() => router.push('/academia/ficha/novo')} />
        <Text style={{ color: C.muted, fontSize: 13, lineHeight: 19 }}>Fichas novas ficam em &quot;Sem dia definido&quot; e não mexem na sua semana. Vão junto as séries, repetições, cargas e descansos dessas fichas. Seu histórico não é enviado.</Text>
      </ScrollView>
      <View style={{ padding: S.md, paddingBottom: Math.max(insets.bottom, S.md) }}>
        <Button title={enviando ? 'Criando o link…' : 'Enviar'} icon="paperplane.fill" disabled={!escolhidas.length || enviando} onPress={() => void enviar()} />
      </View>
    </View>
  );
}

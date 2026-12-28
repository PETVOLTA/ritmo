import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Button, Chip, Empty, Icon, Label } from '@/components/ui';
import { DIVISIONS, FORMATOS, hyroxWorkout, type Division, type Formato } from '@/lib/hyrox';
import { getProfile, kvGet } from '@/lib/db';
import { diaGarmin, enviarTreinoGarmin } from '@/lib/garmin';
import { planoCorrida } from '@/lib/plano-link';
import { enviarPlano, meuNome } from '@/lib/planos';
import { C, S } from '@/lib/theme';
import { useData } from '@/lib/useData';
import {
  KIND_COLOR,
  deleteWorkout,
  distText,
  exampleWorkout,
  flatten,
  listWorkouts,
  saveWorkout,
  selectWorkout,
  selectedWorkoutId,
  totals,
  type Workout,
} from '@/lib/workouts';

function timeText(s: number) {
  const m = Math.round(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min`;
}

export default function Treinos() {
  const insets = useSafeAreaInsets();
  const list = useData(listWorkouts);
  const selected = useData(selectedWorkoutId);
  const [hx, setHx] = useState(false);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [division, setDivision] = useState<Division>(getProfile().sex === 'F' ? 'open-f' : 'open-m');
  const [formato, setFormato] = useState<Formato>('completo');

  const use = (w: Workout) => {
    selectWorkout(w.id);
    router.back();
  };
  const garmin = (w: Workout) => {
    if (!kvGet<boolean>('garminConnected', false)) {
      Alert.alert('Conecte o Garmin primeiro', 'Em Perfil, toque em Conectar Garmin. Depois volte aqui e envie o treino.', [
        { text: 'Agora não', style: 'cancel' },
        { text: 'Abrir Perfil', onPress: () => router.push('/perfil') },
      ]);
      return;
    }
    const dias: (string | null)[] = [diaGarmin(0), diaGarmin(1), null];
    ActionSheetIOS.showActionSheetWithOptions({ title: `Enviar "${w.name}" para o Garmin`, message: 'Quando você vai fazer?', options: ['Cancelar', 'Hoje', 'Amanhã', 'Só guardar na lista de treinos'], cancelButtonIndex: 0, userInterfaceStyle: 'dark' }, (i) => {
      if (!i) return;
      setEnviando(w.id);
      enviarTreinoGarmin(w, dias[i - 1])
        .then(({ semCalendario }) =>
          Alert.alert(
            'Treino enviado!',
            `Agora sincronize o relógio com o app Garmin Connect. No relógio, abra Corrida e procure em Treinos.${semCalendario ? ' Não deu para marcar o dia no calendário, mas ele está na sua lista de treinos.' : ''}${w.blocks.some((b) => b.type === 'step' && b.step.kind === 'station') ? '\n\nAperte LAP no relógio para fechar cada etapa.' : ''}`,
          ),
        )
        .catch((e: Error) => Alert.alert('Não enviou', e.message))
        .finally(() => setEnviando(null));
    });
  };
  const compartilhar = (w: Workout) =>
    ActionSheetIOS.showActionSheetWithOptions({ title: w.name, options: ['Cancelar', 'Enviar para o Garmin', 'Enviar o treino por link', 'Fazer imagem para postar'], cancelButtonIndex: 0, userInterfaceStyle: 'dark' }, (i) => {
      if (i === 1) setTimeout(() => garmin(w), 350); // espera este menu fechar para abrir o próximo
      if (i === 2) void enviarPlano(planoCorrida(w, meuNome())).catch((e: Error) => Alert.alert('Não enviou', e.message));
      if (i === 3) router.push(`/share/treino/${w.id}`);
    });
  const remove = (w: Workout) =>
    Alert.alert(`Apagar "${w.name}"?`, undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: () => deleteWorkout(w.id) },
    ]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: insets.bottom + 40 }}>
      <Stack.Screen options={{ title: 'Treinos guiados' }} />
      <Text style={{ color: C.muted, fontWeight: '600', lineHeight: 20 }}>
        Monte o treino (ex.: 7 tiros de 400 m a 3:50 com descanso de 1 km a 7:00). Na corrida o app avisa por voz cada etapa, se você está fora do pace e mostra a evolução do treino.
      </Text>
      <Button title="Criar treino" icon="plus" onPress={() => router.push('/treinos/novo')} />
      <Button title="Importar treino recebido" icon="square.and.arrow.down" variant="secondary" onPress={() => router.push('/importar')} />
      <Button title="Montar treino HYROX" icon="figure.strengthtraining.functional" variant="secondary" onPress={() => setHx((v) => !v)} />
      {hx ? (
        <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 14, gap: 10, borderWidth: 1, borderColor: '#FFC24D' }}>
          <Text style={{ color: C.white, fontWeight: '800' }}>
            Grave como Corrida: o GPS conta cada km e as estações terminam no toque em TERMINEI. No fim você vê o tempo de cada trecho e as calorias estimadas. Na esteira ou indoor, use Pular para fechar cada corrida.
          </Text>
          <Label>Divisão</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {DIVISIONS.map((d) => (
              <Chip key={d.key} label={d.label} active={division === d.key} onPress={() => setDivision(d.key)} />
            ))}
          </View>
          <Label>Formato</Label>
          {FORMATOS.map((f) => (
            <Pressable
              key={f.key}
              onPress={() => setFormato(f.key)}
              style={{ borderRadius: 12, padding: 10, borderWidth: 1, borderColor: formato === f.key ? '#FFC24D' : C.graphite, backgroundColor: formato === f.key ? 'rgba(255,194,77,0.10)' : 'transparent' }}>
              <Text style={{ color: C.white, fontWeight: '800' }}>{f.label}</Text>
              <Text style={{ color: C.muted, fontSize: 13 }}>{f.desc}</Text>
            </Pressable>
          ))}
          <Button
            title="Criar e usar na próxima gravação"
            icon="checkmark"
            onPress={() => {
              const w = hyroxWorkout(division, formato);
              saveWorkout(w);
              selectWorkout(w.id);
              setHx(false);
              router.back();
            }}
          />
          <Text style={{ color: C.gray, fontSize: 12 }}>Vem com as estações e pesos da prova oficial. Para prova não oficial ou treino diferente, toque no treino criado: dá para trocar o exercício, a quantidade, e adicionar ou tirar corridas e estações.</Text>
        </View>
      ) : null}

      {list.length === 0 ? (
        <View style={{ gap: S.sm }}>
          <Empty icon="list.bullet.rectangle" title="Nenhum treino ainda" text="Crie o seu ou comece pelo exemplo abaixo." />
          <Button
            title="Usar exemplo: 7 tiros de 400 m"
            variant="secondary"
            onPress={() => {
              const w = exampleWorkout();
              saveWorkout(w);
              router.push(`/treinos/${w.id}`);
            }}
          />
        </View>
      ) : null}

      {list.map((w) => {
        const tot = totals(w);
        const steps = flatten(w);
        const on = selected === w.id;
        return (
          <Pressable
            key={w.id}
            onPress={() => router.push(`/treinos/${w.id}`)}
            onLongPress={() => remove(w)}
            style={{ backgroundColor: C.card, borderRadius: 18, padding: 14, gap: 10, borderWidth: on ? 2 : 0, borderColor: C.neon }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.white, fontWeight: '800', fontSize: 17 }}>{w.name}</Text>
                <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13 }}>
                  {distText(tot.meters)} · ~{timeText(tot.seconds)} · {tot.steps} etapas
                </Text>
              </View>
              <Pressable disabled={enviando === w.id} onPress={() => compartilhar(w)} hitSlop={8} accessibilityLabel={`Compartilhar ${w.name}`}>
                {enviando === w.id ? <ActivityIndicator color={C.neon} /> : <Icon name="square.and.arrow.up" size={20} color={C.white} />}
              </Pressable>
              <Pressable
                onPress={() => use(w)}
                style={{ backgroundColor: on ? C.neonDim : C.neon, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 9 }}
                accessibilityLabel={`Usar ${w.name}`}>
                <Text style={{ color: on ? C.neon : C.bg, fontWeight: '900' }}>{on ? 'Escolhido' : 'Usar'}</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 2, height: 8 }}>
              {steps.map((s, i) => (
                <View key={i} style={{ flex: Math.max(1, (s.dist ?? 0) / 100 + (s.dur ?? s.est ?? 0) / 30), backgroundColor: KIND_COLOR[s.kind], borderRadius: 3 }} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name="hand.tap" size={12} color={C.gray} />
              <Text style={{ color: C.gray, fontSize: 12, fontWeight: '600' }}>Toque para editar · segure para apagar</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

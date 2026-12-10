import { router, Stack } from 'expo-router';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Empty, Icon } from '@/components/ui';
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

  const use = (w: Workout) => {
    selectWorkout(w.id);
    router.back();
  };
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
              <Pressable onPress={() => router.push(`/share/treino/${w.id}`)} hitSlop={8} accessibilityLabel={`Compartilhar ${w.name}`}>
                <Icon name="square.and.arrow.up" size={20} color={C.white} />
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
                <View key={i} style={{ flex: Math.max(1, (s.dist ?? 0) / 100 + (s.dur ?? 0) / 30), backgroundColor: KIND_COLOR[s.kind], borderRadius: 3 }} />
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

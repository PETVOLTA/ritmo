import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActivityCard } from '@/components/ActivityCard';
import { Card, Chip, Empty, Icon, Label, ProgressBar, Row, Stat } from '@/components/ui';
import { listActivities, listGoals } from '@/lib/db';
import { fmtHuman, fmtKm } from '@/lib/geo';
import { C, S } from '@/lib/theme';
import { ACTIVITY_TYPES, type ActivityType } from '@/lib/types';
import { startOfWeek, useData } from '@/lib/useData';

export default function Feed() {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<ActivityType | null>(null);
  const all = useData(() => listActivities());
  const goals = useData(listGoals);
  const items = useMemo(() => (filter ? all.filter((a) => a.type === filter) : all), [all, filter]);

  const week = useMemo(() => {
    const from = startOfWeek().getTime();
    const list = all.filter((a) => a.start_ts >= from);
    return {
      km: list.reduce((s, a) => s + a.distance, 0),
      time: list.reduce((s, a) => s + a.moving_time, 0),
      count: list.length,
      runKm: list.filter((a) => a.type === 'run' || a.type === 'treadmill').reduce((s, a) => s + a.distance, 0),
      rideKm: list.filter((a) => a.type === 'ride').reduce((s, a) => s + a.distance, 0),
    };
  }, [all]);
  const weekGoal = goals.find((g) => g.period === 'week');
  const goalDone = weekGoal ? (weekGoal.scope === 'run' ? week.runKm : weekGoal.scope === 'ride' ? week.rideKm : week.km) / 1000 : 0;

  const header = (
    <View style={{ gap: S.md, paddingBottom: S.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ color: C.white, fontSize: 34, fontWeight: '900', letterSpacing: -1 }}>
          RIT<Text style={{ color: C.neon }}>MO</Text>
        </Text>
        <Pressable onPress={() => router.push('/manual')} hitSlop={12} style={{ padding: 6 }}>
          <Icon name="plus.circle.fill" size={30} color={C.neon} />
        </Pressable>
      </Row>

      <Card style={{ gap: S.md }}>
        <Label color={C.neon}>Esta semana</Label>
        <Row style={{ justifyContent: 'space-between' }}>
          <Stat label="Distância" value={fmtKm(week.km, 1)} unit="km" size="big" />
          <Stat label="Tempo" value={fmtHuman(week.time)} />
          <Stat label="Treinos" value={String(week.count)} />
        </Row>
        {weekGoal ? (
          <View style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ color: C.muted, fontWeight: '700' }}>Meta semanal</Text>
              <Text style={{ color: C.white, fontWeight: '800' }}>
                {goalDone.toFixed(1).replace('.', ',')} / {weekGoal.target_km} km
              </Text>
            </Row>
            <ProgressBar value={goalDone / weekGoal.target_km} />
          </View>
        ) : (
          <Pressable onPress={() => router.push('/goals')}>
            <Text style={{ color: C.neon, fontWeight: '700' }}>+ Definir meta semanal</Text>
          </Pressable>
        )}
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
        <Chip label="Todas" active={!filter} onPress={() => setFilter(null)} />
        {ACTIVITY_TYPES.map((t) => (
          <Chip key={t.key} label={t.label} icon={t.icon} active={filter === t.key} onPress={() => setFilter(t.key)} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ padding: S.md, paddingTop: insets.top + S.sm, paddingBottom: 120, gap: S.md }}
      data={items}
      keyExtractor={(a) => String(a.id)}
      ListHeaderComponent={header}
      renderItem={({ item }) => <ActivityCard a={item} />}
      ListEmptyComponent={
        <Empty
          icon="figure.run"
          title="Nenhuma atividade ainda"
          text={'Toque em "Gravar" lá embaixo para registrar sua primeira corrida.'}
        />
      }
      initialNumToRender={6}
      windowSize={7}
    />
  );
}

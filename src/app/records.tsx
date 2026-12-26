import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, Chip, Empty, Row } from '@/components/ui';
import { listActivities, personalRecords } from '@/lib/db';
import { fmtDuration, fmtKm, fmtPace, fmtSpeed } from '@/lib/geo';
import { C, F, S } from '@/lib/theme';
import { fmtDateShort, useData } from '@/lib/useData';

export default function Records() {
  const [type, setType] = useState<'run' | 'ride'>('run');
  const prs = useData(() => personalRecords(type), [type]);
  const acts = useData(() => listActivities(type));
  const longest = acts.reduce<(typeof acts)[number] | null>((m, a) => (!m || a.distance > m.distance ? a : m), null);
  const climb = acts.reduce<(typeof acts)[number] | null>((m, a) => (!m || a.elev_gain > m.elev_gain ? a : m), null);

  const fast = acts.reduce<(typeof acts)[number] | null>((m, a) => (a.max_speed > (m?.max_speed ?? 0) ? a : m), null);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      <Row style={{ gap: S.sm }}>
        <Chip label="Corrida" icon="figure.run" active={type === 'run'} onPress={() => setType('run')} />
        <Chip label="Pedal" icon="bicycle" active={type === 'ride'} onPress={() => setType('ride')} />
      </Row>

      {prs.length === 0 ? (
        <Empty icon="trophy" title="Sem recordes ainda" text="Grave atividades com GPS e seus melhores tempos aparecem aqui." />
      ) : (
        <Card style={{ gap: 0 }}>
          {prs.map((p, i) => (
            <Pressable key={p.label} onPress={() => router.push(`/activity/${p.activity_id}`)}>
              <Row style={{ justifyContent: 'space-between', paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: C.graphite }}>
                <View>
                  <Text style={[F.h2, { color: C.white }]}>{p.label}</Text>
                  <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600' }}>
                    {fmtDateShort(p.start_ts)} · {fmtPace(p.time / (p.meters / 1000))} /km
                  </Text>
                </View>
                <Text style={[F.num, { color: C.neon }]}>{fmtDuration(p.time)}</Text>
              </Row>
            </Pressable>
          ))}
        </Card>
      )}

      {longest && longest.distance > 0 ? (
        <Card>
          <Text style={{ color: C.muted, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>MAIS LONGA</Text>
          <Pressable onPress={() => router.push(`/activity/${longest.id}`)}>
            <Text style={[F.big, { color: C.white }]}>{fmtKm(longest.distance)} km</Text>
            <Text style={{ color: C.muted }}>{longest.title} · {fmtDateShort(longest.start_ts)}</Text>
          </Pressable>
        </Card>
      ) : null}
      {fast ? (
        <Card>
          <Text style={{ color: C.muted, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>VELOCIDADE MÁXIMA</Text>
          <Pressable onPress={() => router.push(`/activity/${fast.id}`)}>
            <Text style={[F.big, { color: C.white }]}>{fmtSpeed(fast.max_speed)} km/h</Text>
            <Text style={{ color: C.muted }}>{fast.title} · {fmtDateShort(fast.start_ts)}</Text>
          </Pressable>
        </Card>
      ) : null}
      {climb && climb.elev_gain > 0 ? (
        <Card>
          <Text style={{ color: C.muted, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>MAIOR SUBIDA</Text>
          <Pressable onPress={() => router.push(`/activity/${climb.id}`)}>
            <Text style={[F.big, { color: C.white }]}>{Math.round(climb.elev_gain)} m</Text>
            <Text style={{ color: C.muted }}>{climb.title} · {fmtDateShort(climb.start_ts)}</Text>
          </Pressable>
        </Card>
      ) : null}
    </ScrollView>
  );
}

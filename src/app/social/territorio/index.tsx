// Território: trajetos criados pela matilha, do mais perto para o mais longe.
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { RouteSvg } from '@/components/charts';
import { Button, Empty, Icon, Row, styles as ui } from '@/components/ui';
import { fmtKm, haversine } from '@/lib/geo';
import { listSegments, useAsync } from '@/lib/social';
import { C, F, S } from '@/lib/theme';

export default function Territorio() {
  const data = useAsync(async () => {
    const [segs, pos] = await Promise.all([listSegments(), Location.getLastKnownPositionAsync().catch(() => null)]);
    const here = pos?.coords;
    return segs
      .map((s) => ({ s, dist: here ? haversine(here.latitude, here.longitude, s.line[0][0], s.line[0][1]) : null }))
      .sort((a, b) => (a.dist ?? 0) - (b.dist ?? 0));
  }, []);
  useFocusEffect(
    useCallback(() => {
      data.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      <View style={[ui.card, { gap: S.sm }]}>
        <Row style={{ gap: S.sm }}>
          <Icon name="crown.fill" size={26} color={C.warn} />
          <Text style={[F.title, { color: C.white }]}>Alfa do Trajeto</Text>
        </Row>
        <Text style={{ color: C.muted, lineHeight: 20 }}>
          Desenhe um trajeto no mapa. Quem passar pela largada e pela chegada, sem sair da linha, entra no ranking — o mais rápido é o Alfa. Velocidade impossível (carro ou bike) não vale.
        </Text>
        <Button title="Desenhar trajeto" icon="pencil.and.outline" onPress={() => router.push('/social/territorio/novo')} />
      </View>

      {data.loading && !data.data ? <ActivityIndicator color={C.neon} /> : null}
      {data.data && !data.data.length ? <Empty icon="map" title="Nenhum trajeto ainda" text="Seja o primeiro a marcar território!" /> : null}
      {(data.data ?? []).map(({ s, dist }) => (
        <Pressable key={s.id} onPress={() => router.push(`/social/territorio/${s.id}`)} style={[ui.card, { flexDirection: 'row', gap: S.md, alignItems: 'center' }]}>
          <View style={{ width: 72, height: 72, borderRadius: 12, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
            <RouteSvg coords={s.line} width={68} height={68} strokeWidth={3} padding={8} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[F.h2, { color: C.white }]} numberOfLines={1}>
              {s.name}
            </Text>
            <Text style={{ color: C.muted }}>
              {fmtKm(s.length_m, 2)} km · {s.type === 'ride' ? 'Pedal' : s.type === 'walk' ? 'Caminhada' : 'Corrida'}
              {dist != null ? ` · a ${dist < 1000 ? `${Math.round(dist)} m` : `${fmtKm(dist, 1)} km`}` : ''}
            </Text>
          </View>
          <Icon name="chevron.right" size={14} color={C.gray} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

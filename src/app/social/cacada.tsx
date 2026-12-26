// Caçada 100 m: os 100 m mais rápidos de cada um em trecho plano (tempo aproximado).
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { Avatar } from '@/components/social';
import { Card, Icon, Label, Row } from '@/components/ui';
import { myId, sprintBoard, useAsync } from '@/lib/social';
import { C, F, S } from '@/lib/theme';
import { fmtDate } from '@/lib/useData';

export default function Cacada() {
  const data = useAsync(async () => ({ board: await sprintBoard(), me: await myId() }), []);
  const board = data.data?.board ?? [];
  const me = data.data?.me;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      <Card style={{ gap: S.sm }}>
        <Row style={{ gap: S.sm }}>
          <Icon name="bolt.fill" size={26} color={C.warn} />
          <Text style={[F.title, { color: C.white }]}>Caçada 100 m</Text>
        </Row>
        <Text style={{ color: C.muted, lineHeight: 20 }}>
          O app procura sozinho, em cada corrida, os 100 m mais rápidos num trecho plano. Não precisa fazer nada: é só dar um tiro forte no meio da corrida.
        </Text>
        <Text style={{ color: C.warn, lineHeight: 20, fontWeight: '600' }}>
          É um tempo aproximado: o GPS do celular erra alguns metros, e em 100 m isso dá diferença de décimos de segundo. Só conta trecho plano (até 1,5 m de desnível).
        </Text>
      </Card>

      <Label>Ranking da matilha</Label>
      {data.loading && !data.data ? <ActivityIndicator color={C.neon} /> : null}
      {data.data && !board.length ? <Text style={{ color: C.muted }}>Ninguém tem tempo ainda. Faça uma corrida com um tiro de 100 m no plano!</Text> : null}
      {board.map((r, i) => (
        <Pressable key={r.user_id} onPress={() => router.push(`/social/treino/${r.activity_id}`)}>
          <Row style={{ gap: S.sm, paddingVertical: 6 }}>
            <Text style={{ color: i === 0 ? C.warn : C.muted, fontWeight: '900', width: 28, textAlign: 'center' }}>{i + 1}</Text>
            <Avatar athlete={r.athlete} size={36} ring={i === 0} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: r.user_id === me ? C.neon : C.white, fontWeight: '800' }} numberOfLines={1}>
                {r.athlete?.name ?? 'Atleta'}
              </Text>
              <Text style={{ color: C.muted, fontSize: 12 }}>{fmtDate(r.start_ts)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[F.num, { color: C.white }]}>~{r.time.toFixed(1)} s</Text>
              <Text style={{ color: C.muted, fontSize: 12 }}>{((100 / r.time) * 3.6).toFixed(1)} km/h</Text>
            </View>
          </Row>
        </Pressable>
      ))}
    </ScrollView>
  );
}

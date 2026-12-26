// Trajeto do Território: mapa, Alfa e ranking.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { RouteMap } from '@/components/RouteMap';
import { Avatar } from '@/components/social';
import { Button, Card, Icon, Label, Row } from '@/components/ui';
import { fmtDuration, fmtKm, fmtPace, fmtSpeed } from '@/lib/geo';
import { deleteSegment, getSegment, leaderboard, myId, useAsync } from '@/lib/social';
import { SEGMENT_RULES } from '@/lib/social-geo';
import { C, F, S } from '@/lib/theme';

export default function Trajeto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(async () => {
    const [seg, board, me] = await Promise.all([getSegment(id), leaderboard(id), myId()]);
    return { seg, board, me };
  }, [id]);

  if (data.loading && !data.data) return <ActivityIndicator color={C.neon} style={{ flex: 1, backgroundColor: C.bg }} />;
  const seg = data.data?.seg;
  if (!seg) return <Text style={{ flex: 1, backgroundColor: C.bg, color: C.muted, padding: S.md }}>Trajeto não encontrado.</Text>;
  const { board, me } = data.data!;
  const alpha = board[0];
  const myPos = board.findIndex((e) => e.user_id === me);
  const fmtEffort = (t: number) => (seg.type === 'ride' ? `${fmtSpeed(seg.length_m / t)} km/h` : `${fmtPace(t / (seg.length_m / 1000))} /km`);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 60, gap: S.md }}>
      <Stack.Screen options={{ title: seg.name }} />
      <RouteMap segments={[seg.line]} height={300} showKm={seg.length_m >= 2000} />
      <View style={{ paddingHorizontal: S.md, gap: S.md }}>
        <Text style={[F.title, { color: C.white, fontSize: 26 }]}>{seg.name}</Text>
        <Text style={{ color: C.muted, fontWeight: '600' }}>
          {fmtKm(seg.length_m, 2)} km · {seg.type === 'ride' ? 'Pedal' : seg.type === 'walk' ? 'Caminhada' : 'Corrida'} · {board.length} atleta{board.length === 1 ? '' : 's'}
        </Text>

        <Card style={{ gap: S.sm, alignItems: 'center' }}>
          <Icon name="crown.fill" size={30} color={C.warn} />
          <Label color={C.warn}>Alfa do trajeto</Label>
          {alpha ? (
            <>
              <Avatar athlete={alpha.athlete ?? null} size={64} ring />
              <Text style={[F.h2, { color: C.white }]}>{alpha.athlete?.name ?? 'Atleta'}</Text>
              <Text style={[F.big, { color: C.neon }]}>{fmtDuration(alpha.time_s)}</Text>
              <Text style={{ color: C.muted }}>{fmtEffort(alpha.time_s)}</Text>
            </>
          ) : (
            <Text style={{ color: C.muted, textAlign: 'center' }}>Ninguém completou ainda. Corra o trajeto gravando no FLOWRITMO e vire o Alfa!</Text>
          )}
        </Card>

        {myPos >= 0 ? (
          <Text style={{ color: C.neon, fontWeight: '800', textAlign: 'center' }}>
            Você está em {myPos + 1}º {myPos === 0 ? '— é o Alfa! 🐺' : `· faltam ${fmtDuration(board[myPos].time_s - alpha.time_s)} para o Alfa`}
          </Text>
        ) : null}

        {board.length ? <Label>Ranking</Label> : null}
        {board.map((e, i) => (
          <Pressable key={e.id} onPress={() => router.push(`/social/treino/${e.activity_id}`)}>
            <Row style={{ gap: S.sm, paddingVertical: 6 }}>
              <Text style={{ color: i === 0 ? C.warn : C.muted, fontWeight: '900', width: 28, textAlign: 'center' }}>{i + 1}</Text>
              <Avatar athlete={e.athlete ?? null} size={34} />
              <Text style={{ color: e.user_id === me ? C.neon : C.white, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                {e.athlete?.name ?? 'Atleta'}
              </Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[F.h2, { color: C.white, fontVariant: ['tabular-nums'] }]}>{fmtDuration(e.time_s)}</Text>
                <Text style={{ color: C.muted, fontSize: 12 }}>{fmtEffort(e.time_s)}</Text>
              </View>
            </Row>
          </Pressable>
        ))}

        <Card style={{ gap: 6 }}>
          <Label>Como vale</Label>
          <Text style={{ color: C.white }}>• Passar a até {SEGMENT_RULES.endpointM} m da largada e depois da chegada</Text>
          <Text style={{ color: C.white }}>• Ficar a até {SEGMENT_RULES.corridorM} m da linha em pelo menos {SEGMENT_RULES.coverage * 100}% do caminho, sem cortar</Text>
          <Text style={{ color: C.white }}>• Sem pausar no meio e sem velocidade impossível (carro/bike)</Text>
          <Text style={{ color: C.white }}>• Só vale treino gravado pelo FLOWRITMO, com GPS</Text>
        </Card>

        <Button title="Desafiar alguém neste trajeto (X1)" icon="figure.run.square.stack.fill" variant="secondary" onPress={() => router.push(`/social/x1/novo?segment=${seg.id}`)} />
        {seg.creator === me ? (
          <Button
            title="Apagar trajeto"
            variant="ghost"
            onPress={() =>
              Alert.alert('Apagar trajeto?', 'O ranking também some.', [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Apagar', style: 'destructive', onPress: () => void deleteSegment(seg.id).then(() => router.back()) },
              ])
            }
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

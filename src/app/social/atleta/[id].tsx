// Perfil de um atleta da Matilha: desempenho, rotas e treinos.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { Avatar, FeedCard, FollowButton } from '@/components/social';
import { Button, Card, Icon, Label, Row, Stat } from '@/components/ui';
import { fmtDuration, fmtKm, fmtPace } from '@/lib/geo';
import { alphaCount, athleteActivities, athletesByIds, followers, following, myId, useAsync } from '@/lib/social';
import { C, F, S } from '@/lib/theme';

export default function Atleta() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useAsync(async () => {
    const [me, athletes, acts, fol, ing, myFollowing, alphas] = await Promise.all([
      myId(),
      athletesByIds([id]),
      athleteActivities(id, 40),
      followers(id),
      following(id),
      following(),
      alphaCount(id),
    ]);
    return { me, athlete: athletes.get(id) ?? null, acts, followers: fol.length, following: ing.length, iFollow: myFollowing.includes(id), alphas };
  }, [id]);

  if (data.loading && !data.data) return <ActivityIndicator color={C.neon} style={{ flex: 1, backgroundColor: C.bg }} />;
  const d = data.data;
  if (!d) return <Text style={{ color: C.muted, padding: S.md, backgroundColor: C.bg, flex: 1 }}>{data.error ?? 'Atleta não encontrado'}</Text>;

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const runs = d.acts.filter((a) => a.type === 'run');
  const month = d.acts.filter((a) => a.start_ts >= monthStart.getTime());
  const monthKm = month.reduce((s, a) => s + a.distance, 0);
  const monthTime = month.reduce((s, a) => s + a.moving_time, 0);
  const runKm = runs.reduce((s, a) => s + a.distance, 0);
  const runTime = runs.reduce((s, a) => s + a.moving_time, 0);
  const best100 = d.acts.map((a) => a.sprint100).filter((x): x is number => x != null).sort((a, b) => a - b)[0];
  const isMe = d.me === id;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: d.athlete?.name ?? '' }} />
      <Row style={{ gap: S.md }}>
        <Avatar athlete={d.athlete} size={76} ring />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[F.title, { color: C.white }]}>{d.athlete?.name ?? 'Atleta'}</Text>
          {d.athlete?.username ? <Text style={{ color: C.muted }}>@{d.athlete.username}</Text> : null}
          <Text style={{ color: C.muted, fontWeight: '600' }}>
            {d.followers} seguidores · segue {d.following}
          </Text>
        </View>
      </Row>
      {isMe ? null : (
        <Row style={{ gap: S.sm }}>
          <FollowButton id={id} initial={d.iFollow} onChange={() => data.reload()} />
          <Button title="Desafiar no X1" icon="figure.run.square.stack.fill" variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/social/x1/novo?opponent=${id}`)} />
        </Row>
      )}

      <Card style={{ gap: S.md }}>
        <Label color={C.neon}>Este mês</Label>
        <Row style={{ justifyContent: 'space-between' }}>
          <Stat label="Distância" value={fmtKm(monthKm, 1)} unit="km" />
          <Stat label="Tempo" value={fmtDuration(monthTime)} />
          <Stat label="Treinos" value={String(month.length)} />
        </Row>
      </Card>

      <Card style={{ gap: S.md }}>
        <Label color={C.neon}>Desempenho na corrida</Label>
        <Row style={{ justifyContent: 'space-between' }}>
          <Stat label="Pace médio" value={fmtPace(runKm > 0 ? runTime / (runKm / 1000) : null)} unit="/km" />
          <Stat label="Caçada 100 m" value={best100 ? `~${best100.toFixed(1)}` : '—'} unit={best100 ? 's' : undefined} />
          <View style={{ alignItems: 'flex-start', gap: 2 }}>
            <Label>Alfa</Label>
            <Row style={{ gap: 6 }}>
              <Icon name="crown.fill" size={20} color={C.warn} />
              <Text style={[F.num, { color: C.white }]}>{d.alphas}</Text>
            </Row>
          </View>
        </Row>
      </Card>

      <Label>Treinos e rotas</Label>
      {d.acts.length ? (
        d.acts.map((a) => <FeedCard key={a.id} item={a} />)
      ) : (
        <Text style={{ color: C.muted }}>{d.iFollow || isMe ? 'Nenhum treino ainda.' : 'Siga para ver os treinos que são só para a matilha.'}</Text>
      )}
    </ScrollView>
  );
}

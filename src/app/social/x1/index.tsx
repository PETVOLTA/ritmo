// X1: lista de desafios (convites, em andamento e encerrados).
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { Avatar, challengeTitle, challengeWhen } from '@/components/social';
import { Button, Empty, Icon, Label, Row, styles as ui } from '@/components/ui';
import { athletesByIds, type Athlete, type Challenge, listChallenges, myId, useAsync } from '@/lib/social';
import { C, F, S } from '@/lib/theme';

function phase(c: Challenge): 'convite' | 'andamento' | 'encerrado' {
  if (c.status === 'pending' && Date.parse(c.ends_at) > Date.now()) return 'convite';
  if (c.status === 'accepted' && Date.parse(c.ends_at) > Date.now()) return 'andamento';
  return 'encerrado';
}

export default function X1Lista() {
  const data = useAsync(async () => {
    const [list, me] = await Promise.all([listChallenges(), myId()]);
    const athletes = await athletesByIds(list.flatMap((c) => [c.creator, c.opponent]));
    return { list, me, athletes };
  }, []);
  useFocusEffect(
    useCallback(() => {
      data.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const d = data.data;
  const groups: { key: ReturnType<typeof phase>; title: string }[] = [
    { key: 'convite', title: 'Convites' },
    { key: 'andamento', title: 'Valendo' },
    { key: 'encerrado', title: 'Encerrados' },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      <View style={[ui.card, { gap: S.sm }]}>
        <Row style={{ gap: S.sm }}>
          <Icon name="figure.run.square.stack.fill" size={26} color={C.neon} />
          <Text style={[F.title, { color: C.white }]}>Desafio X1</Text>
        </Row>
        <Text style={{ color: C.muted, lineHeight: 20 }}>
          Combine distância (ou um trajeto do Território), o dia e o horário. Só vale treino gravado pelo FLOWRITMO dentro do prazo. Ganha quem fizer o menor tempo.
        </Text>
        <Button title="Novo X1" icon="plus" onPress={() => router.push('/social/x1/novo')} />
      </View>

      {data.loading && !d ? <ActivityIndicator color={C.neon} /> : null}
      {d && !d.list.length ? <Empty icon="flag.2.crossed.fill" title="Nenhum X1 ainda" text="Desafie alguém da matilha!" /> : null}
      {d
        ? groups.map((g) => {
            const items = d.list.filter((c) => phase(c) === g.key);
            if (!items.length) return null;
            return (
              <View key={g.key} style={{ gap: S.sm }}>
                <Label>{g.title}</Label>
                {items.map((c) => {
                  const other: Athlete | undefined = d.athletes.get(c.creator === d.me ? c.opponent : c.creator);
                  const waitingMe = c.status === 'pending' && c.opponent === d.me;
                  return (
                    <Pressable key={c.id} onPress={() => router.push(`/social/x1/${c.id}`)} style={[ui.card, { flexDirection: 'row', alignItems: 'center', gap: S.sm }]}>
                      <Avatar athlete={other ?? null} />
                      <View style={{ flex: 1 }}>
                        <Text style={[F.h2, { color: C.white }]}>vs {other?.name ?? 'Atleta'}</Text>
                        <Text style={{ color: C.muted, fontSize: 13 }}>
                          {challengeTitle(c)} · {challengeWhen(c)}
                        </Text>
                      </View>
                      {waitingMe ? (
                        <View style={{ backgroundColor: C.neon, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}>
                          <Text style={{ color: C.bg, fontWeight: '900', fontSize: 12 }}>RESPONDER</Text>
                        </View>
                      ) : (
                        <Icon name="chevron.right" size={14} color={C.gray} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            );
          })
        : null}
    </ScrollView>
  );
}

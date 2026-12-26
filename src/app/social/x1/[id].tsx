// Detalhe do X1: aceitar/recusar, placar e vencedor.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { Avatar, challengeTitle, challengeWhen } from '@/components/social';
import { Button, Card, Icon, Label, Row } from '@/components/ui';
import { fmtDuration, fmtPace } from '@/lib/geo';
import { athletesByIds, getChallenge, getSegment, myId, setChallengeStatus, useAsync } from '@/lib/social';
import { C, F, S } from '@/lib/theme';

export default function X1Detalhe() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [busy, setBusy] = useState(false);
  const data = useAsync(async () => {
    const r = await getChallenge(id);
    if (!r) return null;
    const [me, athletes, seg] = await Promise.all([myId(), athletesByIds([r.c.creator, r.c.opponent]), r.c.segment_id ? getSegment(r.c.segment_id) : null]);
    return { ...r, me, athletes, seg, now: Date.now() };
  }, [id]);

  if (data.loading && !data.data) return <ActivityIndicator color={C.neon} style={{ flex: 1, backgroundColor: C.bg }} />;
  const d = data.data;
  if (!d) return <Text style={{ flex: 1, backgroundColor: C.bg, color: C.muted, padding: S.md }}>Desafio não encontrado.</Text>;
  const { c, entries, me, athletes, seg, now } = d;
  const ended = Date.parse(c.ends_at) <= now;
  const started = Date.parse(c.starts_at) <= now;
  const meters = c.distance_m ?? seg?.length_m ?? 0;
  const players = [c.creator, c.opponent].map((uid) => ({ uid, athlete: athletes.get(uid) ?? null, entry: entries.find((e) => e.user_id === uid) ?? null }));
  const both = players.every((p) => p.entry);
  const winner = ended && both ? [...players].sort((a, b) => a.entry!.time_s - b.entry!.time_s)[0] : ended && players.some((p) => p.entry) ? players.find((p) => p.entry) : null;

  const act = async (status: 'accepted' | 'declined' | 'cancelled') => {
    setBusy(true);
    try {
      await setChallengeStatus(c.id, status);
      data.reload();
    } catch (e) {
      Alert.alert('Erro', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const statusText =
    c.status === 'pending'
      ? c.opponent === me
        ? 'Você foi desafiado!'
        : 'Esperando o adversário aceitar'
      : c.status === 'declined'
        ? 'Recusado'
        : c.status === 'cancelled'
          ? 'Cancelado'
          : ended
            ? 'Encerrado'
            : started
              ? 'Valendo agora! Grave seu treino no FLOWRITMO.'
              : 'Aceito — começa no horário combinado';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: `X1 · ${challengeTitle(c, seg?.name)}` }} />
      <Card style={{ gap: S.md, alignItems: 'center' }}>
        <Text style={{ color: C.neon, fontWeight: '900', letterSpacing: 1 }}>{statusText.toUpperCase()}</Text>
        <Row style={{ gap: S.lg, alignItems: 'flex-start' }}>
          {players.map((p) => (
            <View key={p.uid} style={{ alignItems: 'center', gap: 6, width: 120 }}>
              <View>
                <Avatar athlete={p.athlete} size={64} ring={winner?.uid === p.uid} />
                {winner?.uid === p.uid ? (
                  <View style={{ position: 'absolute', top: -14, alignSelf: 'center' }}>
                    <Icon name="crown.fill" size={22} color={C.warn} />
                  </View>
                ) : null}
              </View>
              <Text style={{ color: C.white, fontWeight: '800', textAlign: 'center' }} numberOfLines={2}>
                {p.athlete?.name ?? 'Atleta'}
              </Text>
              <Text style={[F.num, { color: p.entry ? C.white : C.gray }]}>{p.entry ? fmtDuration(p.entry.time_s) : '—'}</Text>
              {p.entry && meters ? <Text style={{ color: C.muted, fontSize: 12 }}>{fmtPace(p.entry.time_s / (meters / 1000))} /km</Text> : null}
              {p.entry ? (
                <Pressable onPress={() => router.push(`/social/treino/${p.entry!.activity_id}`)}>
                  <Text style={{ color: C.neon, fontSize: 12, fontWeight: '700' }}>ver treino</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </Row>
        <Text style={{ color: C.muted, fontWeight: '900' }}>VS</Text>
      </Card>

      <Card style={{ gap: 6 }}>
        <Label>Regras</Label>
        <Text style={{ color: C.white }}>• {seg ? `Trajeto "${seg.name}" (largada → chegada, sem cortar caminho)` : `Melhor trecho de ${challengeTitle(c)} numa corrida`}</Text>
        <Text style={{ color: C.white }}>• Quando: {challengeWhen(c)}</Text>
        <Text style={{ color: C.white }}>• Só vale treino gravado pelo FLOWRITMO, com GPS</Text>
        <Text style={{ color: C.white }}>• Velocidade impossível (carro/bike) é descartada</Text>
        {c.message ? <Text style={{ color: C.muted, marginTop: 6 }}>{`"${c.message}"`}</Text> : null}
      </Card>

      {ended && c.status === 'accepted' ? (
        <Card>
          <Text style={[F.h2, { color: C.white, textAlign: 'center' }]}>
            {winner ? `${winner.uid === me ? 'Você venceu! 🐺' : `${winner.athlete?.name ?? 'Adversário'} venceu`}${both ? '' : ' (o outro não gravou)'}` : 'Ninguém gravou no prazo'}
          </Text>
        </Card>
      ) : null}

      {c.status === 'pending' && c.opponent === me && !ended ? (
        <Row style={{ gap: S.sm }}>
          <Button title="Recusar" variant="secondary" style={{ flex: 1 }} onPress={() => act('declined')} disabled={busy} />
          <Button title="Aceitar" icon="checkmark" style={{ flex: 1 }} onPress={() => act('accepted')} disabled={busy} />
        </Row>
      ) : null}
      {c.status === 'pending' && c.creator === me ? <Button title="Cancelar desafio" variant="ghost" onPress={() => act('cancelled')} disabled={busy} /> : null}
      {c.status === 'accepted' && started && !ended ? <Button title="Gravar agora" icon="record.circle" onPress={() => router.push('/record')} /> : null}
    </ScrollView>
  );
}

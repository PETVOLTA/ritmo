// Criar um X1: adversário, distância ou trajeto, dia e horário.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { AthleteRow } from '@/components/social';
import { Button, Chip, Field, Icon, Label } from '@/components/ui';
import { fmtKm } from '@/lib/geo';
import { athletesByIds, createChallenge, following, listSegments, useAsync } from '@/lib/social';
import { C, F, S } from '@/lib/theme';

const DISTANCES = [100, 400, 1000, 3000, 5000, 10000, 21097];
const DAYS = [
  { key: 'hoje', label: 'Hoje' },
  { key: 'amanha', label: 'Amanhã' },
  { key: 'fds', label: 'Fim de semana' },
  { key: 'semana', label: 'Próximos 7 dias' },
] as const;
const HOURS = [
  { key: 'dia', label: 'O dia todo', from: 0, to: 24 },
  { key: 'manha', label: 'Manhã (5h–12h)', from: 5, to: 12 },
  { key: 'tarde', label: 'Tarde (12h–18h)', from: 12, to: 18 },
  { key: 'noite', label: 'Noite (18h–23h)', from: 18, to: 23 },
] as const;

function window(day: (typeof DAYS)[number]['key'], hour: (typeof HOURS)[number]): [Date, Date] {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  const at = (d: Date, h: number) => {
    const x = new Date(d);
    x.setHours(h, 0, 0, 0);
    return x;
  };
  const addDays = (n: number) => new Date(base.getTime() + n * 86400000);
  if (day === 'semana') return [new Date(), at(addDays(7), 0)];
  if (day === 'fds') {
    const dow = base.getDay(); // 0 dom, 6 sáb
    const sat = addDays(dow === 0 ? -1 : (6 - dow + 7) % 7);
    return [new Date(Math.max(Date.now(), at(sat, hour.from).getTime())), at(new Date(sat.getTime() + 86400000), hour.to)];
  }
  const d = day === 'hoje' ? base : addDays(1);
  return [new Date(Math.max(Date.now(), at(d, hour.from).getTime())), at(d, hour.to)];
}

export default function NovoX1() {
  const params = useLocalSearchParams<{ opponent?: string; segment?: string }>();
  const [opponent, setOpponent] = useState<string | null>(params.opponent ?? null);
  const [mode, setMode] = useState<'distancia' | 'trajeto'>(params.segment ? 'trajeto' : 'distancia');
  const [distance, setDistance] = useState(5000);
  const [segment, setSegment] = useState<string | null>(params.segment ?? null);
  const [day, setDay] = useState<(typeof DAYS)[number]['key']>('hoje');
  const [hour, setHour] = useState<(typeof HOURS)[number]>(HOURS[0]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const friends = useAsync(async () => [...(await athletesByIds(await following())).values()], []);
  const segments = useAsync(listSegments, []);
  const [from, to] = window(day, hour);
  const [now] = useState(Date.now);
  const expired = to.getTime() <= now;

  const create = async () => {
    if (!opponent) return Alert.alert('Escolha o adversário');
    if (mode === 'trajeto' && !segment) return Alert.alert('Escolha o trajeto');
    if (expired) return Alert.alert('Horário já passou', 'Escolha outro dia ou horário.');
    setBusy(true);
    try {
      const id = await createChallenge({
        opponent,
        distance_m: mode === 'distancia' ? distance : null,
        segment_id: mode === 'trajeto' ? segment : null,
        starts_at: from,
        ends_at: to,
        message: msg,
      });
      router.replace(`/social/x1/${id}`);
    } catch (e) {
      Alert.alert('Não foi possível criar', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <View style={{ gap: S.sm }}>
        <Label>Adversário</Label>
        {friends.loading ? <ActivityIndicator color={C.neon} /> : null}
        {friends.data && !friends.data.length ? <Text style={{ color: C.muted }}>Siga alguém na Matilha para desafiar.</Text> : null}
        {(friends.data ?? []).map((a) => (
          <AthleteRow
            key={a.id}
            athlete={a}
            onPress={() => setOpponent(a.id)}
            right={<Icon name={opponent === a.id ? 'checkmark.circle.fill' : 'circle'} size={24} color={opponent === a.id ? C.neon : C.gray} />}
          />
        ))}
      </View>

      <View style={{ gap: S.sm }}>
        <Label>Valendo</Label>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Chip label="Distância" icon="ruler" active={mode === 'distancia'} onPress={() => setMode('distancia')} />
          <Chip label="Trajeto do Território" icon="crown.fill" active={mode === 'trajeto'} onPress={() => setMode('trajeto')} />
        </View>
        {mode === 'distancia' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {DISTANCES.map((d) => (
              <Chip key={d} label={d < 1000 ? `${d} m` : d === 21097 ? 'Meia (21 km)' : `${fmtKm(d, 0)} km`} active={distance === d} onPress={() => setDistance(d)} />
            ))}
          </View>
        ) : (
          <View style={{ gap: S.sm }}>
            {(segments.data ?? []).map((s) => (
              <Chip key={s.id} label={`${s.name} · ${fmtKm(s.length_m, 1)} km`} active={segment === s.id} onPress={() => setSegment(s.id)} />
            ))}
            {segments.data && !segments.data.length ? <Text style={{ color: C.muted }}>Nenhum trajeto ainda. Crie um em Território.</Text> : null}
          </View>
        )}
        {mode === 'distancia' ? (
          <Text style={{ color: C.muted, fontSize: 13 }}>Vale o melhor trecho de {distance < 1000 ? `${distance} m` : `${fmtKm(distance, 0)} km`} dentro de uma corrida gravada no app.</Text>
        ) : null}
      </View>

      <View style={{ gap: S.sm }}>
        <Label>Dia</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {DAYS.map((d) => (
            <Chip key={d.key} label={d.label} active={day === d.key} onPress={() => setDay(d.key)} />
          ))}
        </View>
        {day !== 'semana' ? (
          <>
            <Label>Horário</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
              {HOURS.map((h) => (
                <Chip key={h.key} label={h.label} active={hour.key === h.key} onPress={() => setHour(h)} />
              ))}
            </View>
          </>
        ) : null}
        <Text style={{ color: expired ? C.danger : C.neon, fontWeight: '700' }}>
          {expired
            ? 'Esse horário já passou'
            : `De ${from.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} até ${to.toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`}
        </Text>
      </View>

      <Field label="Recado (opcional)" value={msg} onChangeText={setMsg} placeholder="Bora ver quem é o lobo alfa 🐺" maxLength={200} />

      <Button title={busy ? 'Enviando…' : 'Desafiar'} icon="paperplane.fill" onPress={create} disabled={busy} />
      <Text style={[F.body, { color: C.muted, fontSize: 13, textAlign: 'center' }]}>O desafio só começa a valer quando o adversário aceitar.</Text>
    </ScrollView>
  );
}

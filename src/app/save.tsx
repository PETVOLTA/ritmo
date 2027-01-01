import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { ActivityForm, type FormValue } from '@/components/ActivityForm';
import { RouteSvg } from '@/components/charts';
import { Text } from '@/components/Text';
import { Button, Card, Row, Stat } from '@/components/ui';
import { buildFromTrack } from '@/lib/compute';
import { getActivity, getProfile, insertActivity, kvGet } from '@/lib/db';
import type { GuidedResult } from '@/lib/guided';
import { paceSemAquecimento } from '@/lib/warmup';
import { hyroxCalories } from '@/lib/hyrox';
import { fmtDuration, fmtKm, fmtPace, fmtSpeed, paceFrom, tempoSemGps } from '@/lib/geo';
import { saveToHealth, syncActivityHeartRate } from '@/lib/health';
import { syncActivity } from '@/lib/social';
import * as rec from '@/lib/recorder';
import { C, S } from '@/lib/theme';
import { HYROX_LIVRE, ACTIVITY_TYPES, isPaceType } from '@/lib/types';
import { autoTitle } from '@/lib/useData';

export default function Save() {
  'use no memo'; // valores ao vivo (tempo, GPS) mudam fora do React
  const r = rec.useRecorder();
  const points = rec.getPoints();
  const endTs = r.endedAt ?? r.startedAt;
  const active = rec.activeSeconds();
  const gps = points.length > 1;

  const [form, setForm] = useState<FormValue>(() => {
    const base = buildFromTrack(points, r.type, r.startedAt, endTs, active);
    return { title: r.hyrox ? HYROX_LIVRE : autoTitle(r.type, r.startedAt), description: '', type: r.type, gear_id: base.gear_id, effort: null, photo_uri: null };
  });
  const pending = useMemo(() => kvGet<GuidedResult | null>('pendingGuided', null), []);
  const stats = useMemo(() => {
    const base = buildFromTrack(points, form.type, r.startedAt, endTs, active);
    // HYROX: as estações não têm distância — soma corrida + estações (MET × peso × tempo)
    if (pending?.laps?.some((l) => l.kind === 'station')) return { ...base, calories: hyroxCalories(pending.laps, getProfile().weight).total };
    return base;
  }, [points, form.type, r.startedAt, endTs, active, pending]);

  const semAquec = paceSemAquecimento(pending);
  const semGps = useMemo(() => tempoSemGps(points), [points]);
  // trocou de corrida para pedal: o nome automático acompanha (o que a pessoa escreveu fica)
  const mudar = (v: FormValue) => setForm(v.type !== form.type && v.title === autoTitle(form.type, r.startedAt) ? { ...v, title: autoTitle(v.type, r.startedAt) } : v);

  const onSave = () => {
    const id = insertActivity(
      {
        ...stats,
        title: form.title.trim() || (r.hyrox && form.type === 'workout' ? HYROX_LIVRE : autoTitle(form.type, r.startedAt)),
        description: form.description,
        gear_id: form.gear_id,
        effort: form.effort,
        photo_uri: form.photo_uri,
        visibility: form.visibility ?? null,
        source: 'gps',
        guided: pending ? JSON.stringify(pending) : null,
      },
      gps ? points : null,
    );
    rec.discard();
    // FC do relógio (via app Saúde) — tenta agora; se ainda não sincronizou, dá para buscar depois na atividade
    void (async () => {
      await syncActivityHeartRate(id, r.startedAt, endTs);
      const saved = getActivity(id);
      if (saved) await saveToHealth(saved);
      await syncActivity(id).catch(() => null); // Matilha: feed, Território, X1 e Caçada
    })();
    router.replace(`/activity/${id}`);
  };

  const onDiscard = () =>
    Alert.alert('Descartar atividade?', 'Essa gravação será apagada.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => {
          rec.discard();
          router.back();
        },
      },
    ]);

  const coords = useMemo(() => points.map((p) => [p[1], p[2]] as [number, number]), [points]);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.lg, paddingBottom: 60 }} keyboardDismissMode="interactive">
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            {stats.distance > 0 ? <Stat label="Distância" value={fmtKm(stats.distance)} unit="km" size="big" color={C.neon} /> : null}
            <Stat label="Tempo" value={fmtDuration(stats.moving_time)} size="big" />
          </Row>
          {stats.distance > 0 ? (
            <Row style={{ justifyContent: 'space-between' }}>
              {isPaceType(form.type) ? (
                <Stat label="Pace" value={fmtPace(paceFrom(stats.distance, stats.moving_time))} unit="/km" />
              ) : (
                <Stat label="Velocidade" value={fmtSpeed(stats.distance / Math.max(1, stats.moving_time))} unit="km/h" />
              )}
              <Stat label="Elevação" value={String(Math.round(stats.elev_gain))} unit="m" />
              <Stat label="Calorias" value={String(Math.round(stats.calories))} />
            </Row>
          ) : null}
          {stats.max_speed > 0 ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <Stat label="Vel. máxima" value={fmtSpeed(stats.max_speed)} unit="km/h" />
              {isPaceType(form.type) && semAquec ? <Stat label="Pace sem aquecimento" value={fmtPace(semAquec)} unit="/km" /> : null}
            </Row>
          ) : null}
          {semGps > 60 ? (
            <Text style={{ color: C.warn, fontWeight: '600', lineHeight: 20 }}>
              O GPS ficou uns {Math.round(semGps / 60)} min sem sinal. Nesse trecho o mapa vira linha reta e a distância pode sair menor que a real.
            </Text>
          ) : null}
          {coords.length > 1 ? (
            <View style={{ alignItems: 'center', paddingTop: S.sm }}>
              <RouteSvg coords={coords} width={320} height={160} />
            </View>
          ) : null}
        </Card>

        <ActivityForm
          value={form}
          onChange={mudar}
          types={ACTIVITY_TYPES.filter((t) => t.gps === gps).map((t) => t.key)}
        />

        <View style={{ gap: S.sm }}>
          <Button title="Salvar atividade" icon="checkmark" onPress={onSave} />
          <Button title="Descartar" variant="ghost" onPress={onDiscard} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

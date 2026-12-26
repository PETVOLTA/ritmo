// Registro manual: esteira, funcional/Hyrox, ou qualquer treino sem GPS.
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { ActivityForm, type FormValue } from '@/components/ActivityForm';
import { Button, Field, Row } from '@/components/ui';
import { defaultGearFor, getProfile, insertActivity } from '@/lib/db';
import { estimateCalories } from '@/lib/geo';
import { syncActivityHeartRate } from '@/lib/health';
import { C, S } from '@/lib/theme';
import { autoTitle } from '@/lib/useData';

const pad = (n: number) => String(n).padStart(2, '0');

export default function Manual() {
  const now = new Date();
  const [form, setForm] = useState<FormValue>({
    title: '',
    description: '',
    type: 'workout',
    gear_id: defaultGearFor('shoe'),
    effort: null,
    photo_uri: null,
  });
  const [date, setDate] = useState(`${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`);
  const [time, setTime] = useState(`${pad(now.getHours())}:${pad(now.getMinutes())}`);
  const [duration, setDuration] = useState('');
  const [km, setKm] = useState('');

  const onSave = () => {
    const [d, m, y] = date.split('/').map(Number);
    const [hh, mm] = time.split(':').map(Number);
    const start = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0).getTime();
    // duração aceita "45", "45:30" ou "1:05:00"
    const parts = duration.split(':').map((x) => Number(x.trim()));
    let secs = 0;
    if (parts.length === 1) secs = (parts[0] || 0) * 60;
    else if (parts.length === 2) secs = parts[0] * 60 + parts[1];
    else secs = parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (!isFinite(start) || !secs) {
      Alert.alert('Confira os dados', 'Preencha a data e a duração (ex.: 45 ou 1:05:00).');
      return;
    }
    const distance = (Number(km.replace(',', '.')) || 0) * 1000;
    const id = insertActivity(
      {
        type: form.type,
        title: form.title.trim() || autoTitle(form.type, start),
        description: form.description,
        start_ts: start,
        end_ts: start + secs * 1000,
        distance,
        moving_time: secs,
        elapsed_time: secs,
        elev_gain: 0,
        max_speed: 0,
        calories: estimateCalories(form.type, distance, secs, getProfile().weight),
        gear_id: form.gear_id,
        effort: form.effort,
        photo_uri: form.photo_uri,
        avg_hr: null,
        max_hr: null,
        manual: 1,
        preview: null,
      },
      null,
    );
    void syncActivityHeartRate(id, start, start + secs * 1000);
    router.replace(`/activity/${id}`);
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.lg, paddingBottom: 60 }} keyboardDismissMode="interactive">
        <Row style={{ gap: S.sm }}>
          <View style={{ flex: 1 }}>
            <Field label="Data" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" placeholder="dd/mm/aaaa" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Hora de início" value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" placeholder="hh:mm" />
          </View>
        </Row>
        <Row style={{ gap: S.sm }}>
          <View style={{ flex: 1 }}>
            <Field label="Duração" value={duration} onChangeText={setDuration} keyboardType="numbers-and-punctuation" placeholder="min ou h:mm:ss" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Distância (km)" value={km} onChangeText={setKm} keyboardType="decimal-pad" placeholder="opcional" />
          </View>
        </Row>
        <Text style={{ color: C.muted, marginTop: -8 }}>Se você usou o relógio, a FC é puxada do app Saúde automaticamente.</Text>
        <ActivityForm value={form} onChange={setForm} />
        <Button title="Salvar" icon="checkmark" onPress={onSave} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

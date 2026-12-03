import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { ActivityForm, type FormValue } from '@/components/ActivityForm';
import { Button } from '@/components/ui';
import { getActivity, getProfile, refreshEfforts, updateActivity } from '@/lib/db';
import { syncActivity } from '@/lib/social';
import { estimateCalories } from '@/lib/geo';
import { C, S } from '@/lib/theme';
import { ACTIVITY_TYPES } from '@/lib/types';

export default function Edit() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const a = getActivity(id);
  const [form, setForm] = useState<FormValue | null>(() =>
    a ? { title: a.title, description: a.description, type: a.type, gear_id: a.gear_id, effort: a.effort, photo_uri: a.photo_uri, visibility: a.visibility } : null,
  );
  if (!a || !form) return null;
  const gps = !!a.preview;

  const onSave = () => {
    const typeChanged = form.type !== a.type;
    updateActivity(id, {
      ...form,
      title: form.title.trim() || a.title,
      calories: typeChanged ? estimateCalories(form.type, a.distance, a.moving_time, getProfile().weight) : a.calories,
    });
    if (typeChanged) refreshEfforts(id);
    void syncActivity(id).catch(() => null);
    router.back();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.lg, paddingBottom: 60 }}>
        <ActivityForm value={form} onChange={setForm} types={ACTIVITY_TYPES.filter((t) => t.gps === gps).map((t) => t.key)} />
        <View style={{ gap: S.sm }}>
          <Button title="Salvar alterações" icon="checkmark" onPress={onSave} />
          <Button title="Cancelar" variant="ghost" onPress={() => router.back()} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

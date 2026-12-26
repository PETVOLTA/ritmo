import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Card, Chip, Field, Label, Row } from '@/components/ui';
import { listGoals, saveGoal } from '@/lib/db';
import { C, S } from '@/lib/theme';
import type { Goal } from '@/lib/types';
import { useData } from '@/lib/useData';

const PERIODS: { key: Goal['period']; label: string }[] = [
  { key: 'week', label: 'Semanal' },
  { key: 'month', label: 'Mensal' },
  { key: 'year', label: 'Anual' },
];

export default function Goals() {
  const goals = useData(listGoals);
  const [scope, setScope] = useState<Goal['scope']>('run');
  const [values, setValues] = useState<Record<string, string>>({});
  const current = (p: Goal['period']) => goals.find((g) => g.period === p && g.scope === scope)?.target_km;

  const save = () => {
    for (const p of PERIODS) {
      const raw = values[`${scope}:${p.key}`];
      if (raw === undefined) continue;
      saveGoal({ period: p.key, scope, target_km: Number(raw.replace(',', '.')) || 0 });
    }
    setValues({});
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.lg, paddingBottom: 60 }}>
      <Text style={{ color: C.muted }}>Defina quantos km quer fazer. O progresso aparece no Início e em Progresso. Deixe vazio ou 0 para remover.</Text>
      <View style={{ gap: S.sm }}>
        <Label>Modalidade</Label>
        <Row style={{ gap: S.sm }}>
          <Chip label="Corrida" icon="figure.run" active={scope === 'run'} onPress={() => setScope('run')} />
          <Chip label="Pedal" icon="bicycle" active={scope === 'ride'} onPress={() => setScope('ride')} />
          <Chip label="Tudo" active={scope === 'all'} onPress={() => setScope('all')} />
        </Row>
      </View>
      <Card style={{ gap: S.md }}>
        {PERIODS.map((p) => (
          <Field
            key={p.key}
            label={`${p.label} (km)`}
            keyboardType="decimal-pad"
            placeholder="sem meta"
            value={values[`${scope}:${p.key}`] ?? (current(p.key) ? String(current(p.key)) : '')}
            onChangeText={(t) => setValues((v) => ({ ...v, [`${scope}:${p.key}`]: t }))}
          />
        ))}
      </Card>
      <Button title="Salvar metas" icon="checkmark" onPress={save} />
    </ScrollView>
  );
}

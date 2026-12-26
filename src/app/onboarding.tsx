// Cadastro do atleta (primeiro acesso): peso, altura, nascimento e sexo.
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { Wordmark } from '@/components/Brand';
import { Button, Chip, Field, Label, Row } from '@/components/ui';
import { pushProfile } from '@/lib/auth';
import { getProfile, saveProfile } from '@/lib/db';
import { connectHealth, fetchBody } from '@/lib/health';
import { C, F, S } from '@/lib/theme';

const pad = (n: number) => String(n).padStart(2, '0');

export default function Onboarding() {
  const p = getProfile();
  const [name, setName] = useState(p.name === 'Atleta' ? '' : p.name);
  const [weight, setWeight] = useState(p.weight ? String(p.weight).replace('.', ',') : '');
  const [height, setHeight] = useState(p.heightCm ? String(p.heightCm) : '');
  const [birth, setBirth] = useState(p.birthDate ? p.birthDate.split('-').reverse().join('/') : '');
  const [sex, setSex] = useState<'M' | 'F' | null>(p.sex);
  const [busy, setBusy] = useState(false);

  // tenta trazer peso e altura do app Saúde
  useEffect(() => {
    void (async () => {
      if (!(await connectHealth())) return;
      const b = await fetchBody();
      if (b.weight && !weight) setWeight(String(b.weight).replace('.', ','));
      if (b.heightCm && !height) setHeight(String(b.heightCm));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSave = async () => {
    const w = Number(weight.replace(',', '.'));
    const h = Number(height.replace(',', '.'));
    const [d, m, y] = birth.split('/').map(Number);
    const now = new Date().getFullYear();
    if (name.trim().length < 2) return Alert.alert('Nome', 'Digite seu nome.');
    if (!(w >= 30 && w <= 250)) return Alert.alert('Peso', 'Digite seu peso em kg (ex.: 78,5).');
    if (!(h >= 120 && h <= 230)) return Alert.alert('Altura', 'Digite sua altura em centímetros (ex.: 175).');
    if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 1920 && y <= now - 12)) return Alert.alert('Nascimento', 'Digite a data no formato dd/mm/aaaa.');
    if (!sex) return Alert.alert('Sexo', 'Escolha uma opção (usamos para calcular calorias e zonas).');
    const birthDate = `${y}-${pad(m)}-${pad(d)}`;
    saveProfile({ name: name.trim(), weight: w, heightCm: Math.round(h), birthDate, birthYear: y, sex });
    setBusy(true);
    try {
      await pushProfile();
    } catch {
      // sem internet: fica salvo no aparelho e sobe depois
    } finally {
      setBusy(false);
    }
    router.replace('/');
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Wordmark size={30} />
        <Text style={[F.body, { color: C.muted, marginTop: -8, lineHeight: 22 }]}>
          Precisamos de alguns dados para calcular calorias, zonas de batimento e previsões com precisão.
        </Text>
        <Field label="Nome" value={name} onChangeText={setName} autoComplete="name" />
        <Row style={{ gap: S.sm }}>
          <View style={{ flex: 1 }}>
            <Field label="Peso (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="78,5" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Altura (cm)" value={height} onChangeText={setHeight} keyboardType="number-pad" placeholder="175" />
          </View>
        </Row>
        <Field label="Data de nascimento" value={birth} onChangeText={setBirth} keyboardType="numbers-and-punctuation" placeholder="dd/mm/aaaa" />
        <View style={{ gap: S.sm }}>
          <Label>Sexo</Label>
          <Row style={{ gap: S.sm }}>
            <Chip label="Masculino" active={sex === 'M'} onPress={() => setSex('M')} />
            <Chip label="Feminino" active={sex === 'F'} onPress={() => setSex('F')} />
          </Row>
        </View>
        <Button title={busy ? 'Salvando…' : 'Começar'} icon="arrow.right" onPress={onSave} disabled={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

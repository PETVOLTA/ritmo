import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/Text';
import { Button, Field, Icon, Label } from '@/components/ui';
import { C, S } from '@/lib/theme';
import { EXTRA_EXERCISES, STATIONS, stationByName } from '@/lib/hyrox';
import { comAquecimento, PRONTOS, semAquecimento, temAquecimento } from '@/lib/warmup';
import {
  KIND_COLOR,
  KIND_LABEL,
  distText,
  etapasDoAquecimento,
  getWorkout,
  newStep,
  paceText,
  parsePace,
  saveWorkout,
  selectWorkout,
  totals,
  uid,
  type Block,
  type Step,
  type StepKind,
  type Workout,
} from '@/lib/workouts';

const KINDS: StepKind[] = ['warmup', 'work', 'rest', 'cooldown'];

/** "400" → 400 m · "1 km", "1,5", "2" → km · "5:00" → tempo */
function parseAmount(t: string, mode: 'dist' | 'dur'): number | null {
  const s = t.trim().toLowerCase().replace(',', '.');
  if (!s) return null;
  if (mode === 'dur') {
    const m = s.match(/^(\d{1,3})(?::(\d{2}))?$/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2] ?? 0) || null;
  }
  const n = parseFloat(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (s.includes('km') || s.includes('.') || n <= 42) return Math.round(n * 1000);
  return Math.round(n);
}
const amountText = (s: Step) => (s.dist ? (s.dist >= 1000 ? `${String(s.dist / 1000).replace('.', ',')} km` : `${s.dist}`) : s.dur ? `${Math.floor(s.dur / 60)}:${String(s.dur % 60).padStart(2, '0')}` : '');

function StepEditor({ step, onChange, onRemove }: { step: Step; onChange: (s: Step) => void; onRemove: () => void }) {
  const mode: 'dist' | 'dur' = step.dur && !step.dist ? 'dur' : 'dist';
  const [amount, setAmount] = useState(amountText(step));
  const [pace, setPace] = useState(step.pace ? paceText(step.pace) : '');

  const commitAmount = (m = mode, txt = amount) => {
    const v = parseAmount(txt, m);
    if (v == null) {
      setAmount(amountText(step));
      return;
    }
    onChange(m === 'dist' ? { ...step, dist: v, dur: null } : { ...step, dur: v, dist: null });
  };
  const commitPace = () => {
    if (!pace.trim()) return onChange({ ...step, pace: null });
    const p = parsePace(pace);
    if (p == null) {
      Alert.alert('Pace inválido', 'Digite assim: 3:50 (minutos:segundos por km). Deixe vazio para ritmo livre.');
      setPace(step.pace ? paceText(step.pace) : '');
      return;
    }
    onChange({ ...step, pace: p });
    setPace(paceText(p));
  };

  if (step.kind === 'station') {
    return (
      <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, gap: 8, borderLeftWidth: 5, borderLeftColor: KIND_COLOR.station }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: KIND_COLOR.station, fontWeight: '900', fontSize: 12, letterSpacing: 1, flex: 1 }}>ESTAÇÃO</Text>
          <Pressable onPress={onRemove} hitSlop={10} accessibilityLabel="Remover estação">
            <Icon name="trash" size={16} color={C.muted} />
          </Pressable>
        </View>
        <Label>Exercício</Label>
        <TextInput
          key={`n-${step.name}`}
          defaultValue={step.name ?? ''}
          onEndEditing={(e) => {
            const name = e.nativeEvent.text.trim() || 'Estação';
            onChange({ ...step, name, st: stationByName(name)?.key });
          }}
          keyboardAppearance="dark"
          placeholder="ex.: Bike Erg, Thruster…"
          placeholderTextColor={C.gray}
          style={{ height: 44, borderRadius: 10, backgroundColor: C.bg, color: KIND_COLOR.station, paddingHorizontal: 10, fontWeight: '900', fontSize: 17 }}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {[...STATIONS.map((x) => x.name), ...EXTRA_EXERCISES.map((x) => x.name)].map((n) => (
            <Pressable
              key={n}
              onPress={() => onChange({ ...step, name: n, st: stationByName(n)?.key })}
              style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, backgroundColor: step.name === n ? KIND_COLOR.station : C.graphite }}>
              <Text style={{ color: step.name === n ? C.bg : C.white, fontWeight: '700', fontSize: 13 }}>{n}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Label>Quantidade / carga (termina quando tocar em Terminei)</Label>
        <TextInput
          key={`a-${step.id}`}
          defaultValue={step.amount ?? ''}
          onEndEditing={(e) => onChange({ ...step, amount: e.nativeEvent.text.trim() })}
          keyboardAppearance="dark"
          placeholder="ex.: 100 reps · 6 kg"
          placeholderTextColor={C.gray}
          style={{ height: 44, borderRadius: 10, backgroundColor: C.bg, color: C.white, paddingHorizontal: 10, fontWeight: '800', fontSize: 17 }}
        />
      </View>
    );
  }

  return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, gap: 10, borderLeftWidth: 5, borderLeftColor: KIND_COLOR[step.kind] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        {(step.kind === 'run' ? [...KINDS, 'run' as const] : KINDS).map((k) => (
          <Pressable
            key={k}
            onPress={() => onChange({ ...step, kind: k })}
            style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, backgroundColor: step.kind === k ? KIND_COLOR[k] : C.graphite }}>
            <Text style={{ color: step.kind === k ? C.bg : C.white, fontWeight: '800', fontSize: 12 }}>{KIND_LABEL[k]}</Text>
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        <Pressable onPress={onRemove} hitSlop={10} accessibilityLabel="Remover etapa">
          <Icon name="trash" size={16} color={C.muted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
        <View style={{ gap: 4 }}>
          <Label>Termina por</Label>
          <View style={{ flexDirection: 'row', backgroundColor: C.graphite, borderRadius: 10, padding: 2 }}>
            {(['dist', 'dur'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => {
                  if (m === mode) return;
                  const txt = m === 'dist' ? '400' : '5:00';
                  setAmount(txt);
                  commitAmount(m, txt);
                }}
                style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: m === mode ? C.bg : 'transparent' }}>
                <Text style={{ color: C.white, fontWeight: '800', fontSize: 13 }}>{m === 'dist' ? 'Distância' : 'Tempo'}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Label>{mode === 'dist' ? 'm ou km' : 'min:seg'}</Label>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            onEndEditing={() => commitAmount()}
            keyboardType="numbers-and-punctuation"
            keyboardAppearance="dark"
            placeholder={mode === 'dist' ? '400' : '5:00'}
            placeholderTextColor={C.gray}
            style={{ height: 44, borderRadius: 10, backgroundColor: C.bg, color: C.white, paddingHorizontal: 10, fontWeight: '800', fontSize: 17 }}
          />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Label>Pace alvo</Label>
          <TextInput
            value={pace}
            onChangeText={setPace}
            onEndEditing={commitPace}
            keyboardType="numbers-and-punctuation"
            keyboardAppearance="dark"
            placeholder="livre"
            placeholderTextColor={C.gray}
            style={{ height: 44, borderRadius: 10, backgroundColor: C.bg, color: C.white, paddingHorizontal: 10, fontWeight: '800', fontSize: 17 }}
          />
        </View>
      </View>
    </View>
  );
}

export default function EditWorkout() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const existing = id && id !== 'novo' ? getWorkout(id) : null;
  const [w, setW] = useState<Workout>(
    () =>
      existing ?? {
        id: uid(),
        name: '',
        tolerance: 5,
        createdAt: Date.now(),
        blocks: [{ id: uid(), type: 'repeat', times: 6, skipLastRest: true, steps: [newStep('work'), newStep('rest')] }],
      },
  );
  const tot = totals(w);

  const setBlock = (bid: string, fn: (b: Block) => Block | null) =>
    setW((x) => ({ ...x, blocks: x.blocks.map((b) => (b.id === bid ? fn(b) : b)).filter((b): b is Block => !!b) }));

  const save = () => {
    const name = w.name.trim() || (tot.steps ? `Treino de ${distText(tot.meters)}` : '');
    if (!tot.steps) {
      Alert.alert('Treino vazio', 'Adicione pelo menos uma etapa.');
      return;
    }
    const final = { ...w, name };
    saveWorkout(final);
    selectWorkout(final.id);
    router.back();
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: existing ? 'Editar treino' : 'Novo treino' }} />
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: insets.bottom + 120 }} keyboardShouldPersistTaps="handled">
        <Field label="Nome do treino" value={w.name} onChangeText={(name) => setW({ ...w, name })} placeholder="Ex.: 7 tiros de 400 m" />

        {w.hyrox ? null : (
          <View style={{ gap: 6 }}>
            <Label>{temAquecimento(w) ? 'Trocar o aquecimento' : 'Aquecimento no seu ritmo'}</Label>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['500', '1k', '2k'] as const).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => setW((x) => comAquecimento(x, etapasDoAquecimento(k)))}
                  style={{ flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.graphite }}>
                  <Text style={{ color: C.white, fontWeight: '800' }}>{PRONTOS[k].nome}</Text>
                </Pressable>
              ))}
              {temAquecimento(w) ? (
                <Pressable onPress={() => setW((x) => semAquecimento(x))} style={{ flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.gray }}>
                  <Text style={{ color: C.muted, fontWeight: '800' }}>Tirar</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}

        {w.blocks.map((b) =>
          b.type === 'step' ? (
            <StepEditor
              key={b.id}
              step={b.step}
              onChange={(step) => setBlock(b.id, () => ({ ...b, step }))}
              onRemove={() => setBlock(b.id, () => null)}
            />
          ) : (
            <View key={b.id} style={{ borderWidth: 2, borderColor: C.neon, borderRadius: 20, padding: 10, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ color: C.neon, fontWeight: '900', letterSpacing: 2, flex: 1 }}>REPETIR</Text>
                <Pressable
                  onPress={() => setBlock(b.id, () => ({ ...b, times: Math.max(1, b.times - 1) }))}
                  accessibilityLabel="Menos repetições"
                  style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="minus" size={16} />
                </Pressable>
                <Text style={{ color: C.white, fontWeight: '900', fontSize: 24, minWidth: 44, textAlign: 'center' }}>{b.times}×</Text>
                <Pressable
                  onPress={() => setBlock(b.id, () => ({ ...b, times: Math.min(50, b.times + 1) }))}
                  accessibilityLabel="Mais repetições"
                  style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="plus" size={16} />
                </Pressable>
                <Pressable onPress={() => setBlock(b.id, () => null)} hitSlop={10} accessibilityLabel="Remover repetição">
                  <Icon name="trash" size={16} color={C.muted} />
                </Pressable>
              </View>
              {b.steps.map((s) => (
                <StepEditor
                  key={s.id}
                  step={s}
                  onChange={(ns) => setBlock(b.id, () => ({ ...b, steps: b.steps.map((x) => (x.id === s.id ? ns : x)) }))}
                  onRemove={() => setBlock(b.id, () => ({ ...b, steps: b.steps.filter((x) => x.id !== s.id) }))}
                />
              ))}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Pressable onPress={() => setBlock(b.id, () => ({ ...b, steps: [...b.steps, newStep('rest')] }))} style={{ flex: 1, padding: 10 }}>
                  <Text style={{ color: C.neon, fontWeight: '800' }}>+ Etapa no bloco</Text>
                </Pressable>
                <Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>Sem descanso no último</Text>
                <Switch value={b.skipLastRest} onValueChange={(v) => setBlock(b.id, () => ({ ...b, skipLastRest: v }))} trackColor={{ true: C.neon }} />
              </View>
            </View>
          ),
        )}

        {w.hyrox || w.blocks.some((b) => b.type === 'step' && b.step.kind === 'station') ? (
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Button
              title="Corrida"
              icon="plus"
              variant="ghost"
              style={{ flex: 1 }}
              onPress={() =>
                setW((x) => ({
                  ...x,
                  blocks: [...x.blocks, { id: uid(), type: 'step', step: newStep('run', { name: `Corrida ${x.blocks.filter((b) => b.type === 'step' && b.step.kind === 'run').length + 1}` }) }],
                }))
              }
            />
            <Button
              title="Estação"
              icon="plus"
              variant="ghost"
              style={{ flex: 1 }}
              onPress={() => setW((x) => ({ ...x, blocks: [...x.blocks, { id: uid(), type: 'step', step: newStep('station', { name: 'Nova estação', amount: '' }) }] }))}
            />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Button
            title="Etapa"
            icon="plus"
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() => setW((x) => ({ ...x, blocks: [...x.blocks, { id: uid(), type: 'step', step: newStep(x.blocks.length ? 'cooldown' : 'warmup') }] }))}
          />
          <Button
            title="Repetição"
            icon="repeat"
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() => setW((x) => ({ ...x, blocks: [...x.blocks, { id: uid(), type: 'repeat', times: 4, skipLastRest: true, steps: [newStep('work'), newStep('rest')] }] }))}
          />
        </View>

        <View style={{ gap: 6 }}>
          <Label>Avisar quando o pace sair do alvo por mais de</Label>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[3, 5, 10, 15].map((t) => (
              <Pressable
                key={t}
                onPress={() => setW({ ...w, tolerance: t })}
                style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: w.tolerance === t ? C.neon : C.card }}>
                <Text style={{ color: w.tolerance === t ? C.bg : C.white, fontWeight: '900' }}>±{t} s</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: C.card, borderRadius: 16, padding: 14 }}>
          <View>
            <Label>Distância</Label>
            <Text style={{ color: C.white, fontWeight: '900', fontSize: 20 }}>{distText(tot.meters)}</Text>
          </View>
          <View>
            <Label>Tempo</Label>
            <Text style={{ color: C.white, fontWeight: '900', fontSize: 20 }}>~{Math.round(tot.seconds / 60)} min</Text>
          </View>
          <View>
            <Label>Etapas</Label>
            <Text style={{ color: C.white, fontWeight: '900', fontSize: 20 }}>{tot.steps}</Text>
          </View>
        </View>
        <Button title="Salvar e usar" icon="checkmark" onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Editor de ficha: nome, exercícios (da biblioteca ou digitados), séries, repetições, carga e descanso.
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/Text';
import { comecarFicha } from '@/components/academia';
import { Button, Field, Icon, Label } from '@/components/ui';
import {
  apelidoFicha,
  DIAS,
  GRUPOS,
  ORDEM_DIAS,
  buscarExercicios,
  deleteFicha,
  exercicioByName,
  fmtKg,
  getFicha,
  getSemana,
  listFichas,
  novaFicha,
  novaFichaDoDia,
  novoItem,
  saveFicha,
  setDia,
  tituloFicha,
  type Ficha,
  type Grupo,
  type ItemFicha,
} from '@/lib/academia';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

const DESCANSOS = [30, 45, 60, 90, 120, 180];
const restText = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

const inputStyle = {
  backgroundColor: C.graphite,
  color: C.white,
  borderRadius: 10,
  paddingHorizontal: 10,
  paddingVertical: 8,
  fontSize: 16,
  fontWeight: '700' as const,
  textAlign: 'center' as const,
};

function Stepper({ value, onChange, min = 1, max = 10 }: { value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.graphite, borderRadius: 10 }}>
      <Pressable hitSlop={6} onPress={() => onChange(Math.max(min, value - 1))} style={{ paddingHorizontal: 10, paddingVertical: 8 }} accessibilityLabel="Menos uma série">
        <Text style={{ color: C.white, fontSize: 18, fontWeight: '900' }}>−</Text>
      </Pressable>
      <Text style={{ color: C.white, fontSize: 16, fontWeight: '900', minWidth: 18, textAlign: 'center' }}>{value}</Text>
      <Pressable hitSlop={6} onPress={() => onChange(Math.min(max, value + 1))} style={{ paddingHorizontal: 10, paddingVertical: 8 }} accessibilityLabel="Mais uma série">
        <Text style={{ color: C.white, fontSize: 18, fontWeight: '900' }}>+</Text>
      </Pressable>
    </View>
  );
}

function ItemEditor({
  item,
  index,
  total,
  onChange,
  onRemove,
  onMove,
}: {
  item: ItemFicha;
  index: number;
  total: number;
  onChange: (i: ItemFicha) => void;
  onRemove: () => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const [kg, setKg] = useState(item.kg != null ? fmtKg(item.kg) : '');
  const commitKg = () => {
    const n = parseFloat(kg.replace(',', '.'));
    const v = Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
    onChange({ ...item, kg: v });
    setKg(v != null ? fmtKg(v) : '');
  };
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 16, padding: 12, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ color: C.neon, fontWeight: '900', width: 22 }}>{index + 1}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[F.h2, { color: C.white }]}>{item.name}</Text>
          {item.group ? <Text style={{ color: C.muted, fontSize: 12, fontWeight: '600' }}>{item.group}</Text> : null}
        </View>
        <Pressable hitSlop={8} disabled={index === 0} onPress={() => onMove(-1)} accessibilityLabel="Subir exercício">
          <Icon name="chevron.up" size={16} color={index === 0 ? C.graphite : C.muted} />
        </Pressable>
        <Pressable hitSlop={8} disabled={index === total - 1} onPress={() => onMove(1)} accessibilityLabel="Descer exercício">
          <Icon name="chevron.down" size={16} color={index === total - 1 ? C.graphite : C.muted} />
        </Pressable>
        <Pressable hitSlop={8} onPress={onRemove} accessibilityLabel={`Remover ${item.name}`}>
          <Icon name="trash" size={16} color={C.muted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
        <View style={{ gap: 4 }}>
          <Label>Séries</Label>
          <Stepper value={item.sets} onChange={(sets) => onChange({ ...item, sets })} />
        </View>
        <View style={{ gap: 4, flex: 1 }}>
          <Label>Reps</Label>
          <TextInput
            value={item.reps}
            onChangeText={(reps) => onChange({ ...item, reps })}
            placeholder="10"
            placeholderTextColor={C.gray}
            keyboardAppearance="dark"
            style={inputStyle}
          />
        </View>
        <View style={{ gap: 4, flex: 1 }}>
          <Label>Carga kg</Label>
          <TextInput
            value={kg}
            onChangeText={setKg}
            onEndEditing={commitKg}
            placeholder="—"
            placeholderTextColor={C.gray}
            keyboardType="decimal-pad"
            keyboardAppearance="dark"
            style={inputStyle}
          />
        </View>
      </View>
      <View style={{ gap: 4 }}>
        <Label>Descanso</Label>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {DESCANSOS.map((s) => (
            <Pressable
              key={s}
              onPress={() => onChange({ ...item, rest: s })}
              style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: item.rest === s ? '#FFC24D' : C.graphite }}>
              <Text style={{ color: item.rest === s ? C.bg : C.white, fontWeight: '800' }}>{restText(s)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

function Biblioteca({ onPick, onClose }: { onPick: (name: string, group: Grupo | null) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [grupo, setGrupo] = useState<Grupo | null>(null);
  const lista = buscarExercicios(q, grupo);
  const digitado = q.trim();
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 12, gap: 10, borderWidth: 1, borderColor: C.neon }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={[F.h2, { color: C.white, flex: 1 }]}>Adicionar exercício</Text>
        <Pressable hitSlop={10} onPress={onClose} accessibilityLabel="Fechar biblioteca">
          <Icon name="xmark.circle.fill" size={24} color={C.muted} />
        </Pressable>
      </View>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Buscar ou digitar o nome"
        placeholderTextColor={C.gray}
        keyboardAppearance="dark"
        autoCorrect={false}
        style={{ backgroundColor: C.graphite, color: C.white, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 }}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {[null, ...GRUPOS].map((g) => (
          <Pressable
            key={g ?? 'todos'}
            onPress={() => setGrupo(g)}
            style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: grupo === g ? C.neon : C.graphite }}>
            <Text style={{ color: grupo === g ? C.bg : C.white, fontWeight: '800' }}>{g ?? 'Todos'}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {digitado && !exercicioByName(digitado) ? (
        <Pressable onPress={() => onPick(digitado, grupo)} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 8 }}>
          <Icon name="plus.circle.fill" size={20} color={C.neon} />
          <Text style={{ color: C.neon, fontWeight: '800', flex: 1 }}>Usar &quot;{digitado}&quot;</Text>
        </Pressable>
      ) : null}
      <View>
        {lista.slice(0, 40).map((e, i) => (
          <Pressable
            key={e.name}
            onPress={() => onPick(e.name, e.group)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 10,
              borderTopWidth: i ? 1 : 0,
              borderTopColor: C.graphite,
              opacity: pressed ? 0.6 : 1,
            })}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.white, fontWeight: '700' }}>{e.name}</Text>
              <Text style={{ color: C.muted, fontSize: 12 }}>
                {e.group} · {e.equip}
              </Text>
            </View>
            <Icon name="plus" size={16} color={C.neon} />
          </Pressable>
        ))}
        {!lista.length && !digitado ? <Text style={{ color: C.muted }}>Nenhum exercício nesse grupo.</Text> : null}
      </View>
    </View>
  );
}

export default function FichaEditor() {
  const insets = useSafeAreaInsets();
  const { id, dia } = useLocalSearchParams<{ id: string; dia?: string }>();
  const diaNovo = dia && /^[0-6]$/.test(dia) ? Number(dia) : null;
  const existente = getFicha(id);
  const [f, setF] = useState<Ficha>(() => existente ?? (diaNovo != null ? novaFichaDoDia(diaNovo) : novaFicha(listFichas())));
  const [picker, setPicker] = useState(!existente);
  const [salva, setSalva] = useState(!!existente);
  const semana = useData(getSemana);

  // salva a cada mudança (ficha nova só entra na lista quando ganha o primeiro exercício)
  const update = (next: Ficha) => {
    setF(next);
    if (salva || next.items.length) {
      saveFicha(next);
      if (!salva && diaNovo != null) setDia(diaNovo, next.id);
      setSalva(true);
    }
  };
  const setItem = (i: number, it: ItemFicha) => update({ ...f, items: f.items.map((x, j) => (j === i ? it : x)) });
  const move = (i: number, dir: -1 | 1) => {
    const items = [...f.items];
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    update({ ...f, items });
  };
  const remove = () =>
    Alert.alert(`Apagar "${f.name}"?`, 'O histórico de cargas continua guardado.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          deleteFicha(f.id);
          router.back();
        },
      },
    ]);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: diaNovo != null && !existente ? DIAS[diaNovo] : apelidoFicha(f) ?? tituloFicha(f) }} />
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: insets.bottom + 40 }} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Field label="Nome" value={f.name} onChangeText={(name) => update({ ...f, name })} placeholder="Treino de segunda" />
          </View>
          <View style={{ flex: 1.2 }}>
            <Field label="O que treina" value={f.focus} onChangeText={(focus) => update({ ...f, focus })} placeholder="peito e tríceps" />
          </View>
        </View>

        {salva ? (
          <View style={{ gap: 6 }}>
            <Label>Dias da semana</Label>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {ORDEM_DIAS.map((d) => {
                const on = semana[d]?.ficha === f.id;
                const outra = !on && semana[d] ? listFichas().find((x) => x.id === semana[d]?.ficha) : null;
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={DIAS[d]}
                    onPress={() => {
                      if (!outra) return setDia(d, on ? null : f.id);
                      Alert.alert(`${DIAS[d]} já tem treino`, `Trocar "${tituloFicha(outra)}" por este?`, [
                        { text: 'Cancelar', style: 'cancel' },
                        { text: 'Trocar', onPress: () => setDia(d, f.id) },
                      ]);
                    }}
                    style={{ flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.neon : C.card, borderWidth: 1, borderColor: on ? C.neon : outra ? C.gray : C.card }}>
                    <Text style={{ color: on ? C.bg : outra ? C.muted : C.white, fontWeight: '800', fontSize: 13 }}>{DIAS[d].slice(0, 3)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {f.items.map((it, i) => (
          <ItemEditor
            key={it.id}
            item={it}
            index={i}
            total={f.items.length}
            onChange={(x) => setItem(i, x)}
            onRemove={() => update({ ...f, items: f.items.filter((_, j) => j !== i) })}
            onMove={(d) => move(i, d)}
          />
        ))}

        {picker ? (
          <Biblioteca
            onPick={(name, group) => {
              update({ ...f, items: [...f.items, novoItem(name, group)] });
              setPicker(false);
            }}
            onClose={() => setPicker(false)}
          />
        ) : (
          <Button title="Adicionar exercício" icon="plus" variant="secondary" onPress={() => setPicker(true)} />
        )}

        {f.items.length ? (
          <View style={{ gap: S.sm, marginTop: S.sm }}>
            <Button
              title="Começar treino"
              icon="play.fill"
              onPress={() => {
                router.back();
                setTimeout(() => comecarFicha(f), 350);
              }}
            />
            {salva ? <Button title="Enviar para alguém" icon="paperplane.fill" variant="secondary" onPress={() => router.push({ pathname: '/academia/enviar', params: { ficha: f.id } })} /> : null}
            {salva ? <Button title="Apagar ficha" variant="ghost" onPress={remove} /> : null}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

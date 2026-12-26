// Treino de academia em andamento: exercício por exercício, marca cada série, o descanso começa sozinho
// com o tempo daquele exercício (voz + vibração), mostra a carga da última vez e salva como atividade Academia.
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/Text';
import { Button, Empty, Icon, Label } from '@/components/ui';
import {
  addRegistro,
  caloriasAcademia,
  fmtKg,
  getSessao,
  haQuanto,
  historico,
  registroDaSessao,
  resumoTexto,
  seriesFeitas,
  seriesTotal,
  setSessao,
  ultimaVez,
  type Sessao,
} from '@/lib/academia';
import { emitDataChange, getActivity, getProfile, insertActivity } from '@/lib/db';
import { saveToHealth, syncActivityHeartRate } from '@/lib/health';
import { syncActivity } from '@/lib/social';
import { C, F, S } from '@/lib/theme';
import { say } from '@/lib/voice';

const GOLD = '#FFC24D';
const mmss = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const ss = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

function NumBox({ value, onCommit, decimal, width = 64 }: { value: number | null; onCommit: (n: number | null) => void; decimal?: boolean; width?: number }) {
  const show = (v: number | null) => (v == null ? '' : decimal ? fmtKg(v) : String(v));
  const [txt, setTxt] = useState(show(value));
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    setTxt(show(value));
  }
  return (
    <TextInput
      value={txt}
      onChangeText={setTxt}
      onEndEditing={() => {
        const n = parseFloat(txt.replace(',', '.'));
        onCommit(Number.isFinite(n) && n >= 0 ? (decimal ? Math.round(n * 10) / 10 : Math.round(n)) : null);
      }}
      placeholder="—"
      placeholderTextColor={C.gray}
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
      keyboardAppearance="dark"
      selectTextOnFocus
      style={{ width, backgroundColor: C.graphite, color: C.white, borderRadius: 10, paddingVertical: 8, fontSize: 17, fontWeight: '800', textAlign: 'center' }}
    />
  );
}

export default function TreinoAcademia() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const [s, setS] = useState<Sessao | null>(getSessao);
  const [agora, setAgora] = useState(() => Date.now());
  const [rest, setRestState] = useState<{ fim: number; total: number; msg: string } | null>(null);
  const restRef = useRef(rest);
  const setRest = (r: typeof rest) => {
    restRef.current = r;
    setRestState(r);
  };
  const avisou10 = useRef(false);
  const hist = useMemo(() => historico(), []);

  // relógio do treino e do descanso (avisos de voz fora do setState)
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      setAgora(now);
      const r = restRef.current;
      if (!r) return;
      const left = (r.fim - now) / 1000;
      if (left <= 10.2 && left > 9 && !avisou10.current && r.total > 20) {
        avisou10.current = true;
        void say('Faltam 10 segundos.', 1.02);
      }
      if (left <= 0) {
        restRef.current = null;
        setRestState(null);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => null);
        void say(r.msg, 1.02);
      }
    }, 250);
    return () => clearInterval(id);
  }, []);

  if (!s) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: S.md }}>
        <Stack.Screen options={{ title: 'Treino' }} />
        <Empty icon="dumbbell.fill" title="Nenhum treino em andamento" text="Escolha uma ficha na aba Academia e toque em Começar." />
        <Button title="Voltar" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const save = (next: Sessao) => {
    setS(next);
    setSessao(next);
  };
  const cur = Math.min(s.current, s.items.length - 1);
  const ex = s.items[cur];
  const prev = ultimaVez(hist, ex.name);
  const nextIdx = ex.series.findIndex((x) => !x.done);
  const elapsed = (agora - s.start) / 1000;

  const setSerie = (i: number, patch: Partial<Sessao['items'][number]['series'][number]>) => {
    const items = s.items.map((it, k) => (k === cur ? { ...it, series: it.series.map((x, j) => (j === i ? { ...x, ...patch } : x)) } : it));
    save({ ...s, items });
  };

  const marcar = (i: number) => {
    const serie = ex.series[i];
    if (serie.done) {
      setSerie(i, { done: false });
      return;
    }
    // a carga/reps digitadas valem também para as séries seguintes ainda não feitas
    const items = s.items.map((it, k) =>
      k === cur
        ? { ...it, series: it.series.map((x, j) => (j === i ? { ...x, done: true } : j > i && !x.done ? { ...x, kg: serie.kg ?? x.kg } : x)) }
        : it,
    );
    const acabouExercicio = items[cur].series.every((x) => x.done);
    const proxEx = acabouExercicio ? items.findIndex((it, k) => k > cur && it.series.some((x) => !x.done)) : cur;
    const acabouTudo = items.every((it) => it.series.every((x) => x.done));
    save({ ...s, items, current: acabouExercicio && proxEx >= 0 ? proxEx : cur });
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => null);
    if (acabouTudo) {
      setRest(null);
      void say('Treino completo! Toque em finalizar para salvar.', 1.02);
      return;
    }
    const nSerie = items[cur].series.findIndex((x) => !x.done) + 1;
    const msg = acabouExercicio && proxEx >= 0 ? `Descanso acabou. Bora, ${items[proxEx].name}!` : `Descanso acabou. Bora, série ${nSerie}!`;
    avisou10.current = false;
    setRest({ fim: Date.now() + ex.rest * 1000, total: ex.rest, msg });
  };

  const ajustarKg = (d: number) => {
    const alvo = nextIdx >= 0 ? nextIdx : ex.series.length - 1;
    const base = ex.series[alvo].kg ?? 0;
    const kg = Math.max(0, Math.round((base + d) * 10) / 10);
    const items = s.items.map((it, k) => (k === cur ? { ...it, series: it.series.map((x, j) => (j >= alvo && !x.done ? { ...x, kg } : x)) } : it));
    save({ ...s, items });
    void Haptics.selectionAsync().catch(() => null);
  };

  const addSerie = () => {
    const last = ex.series[ex.series.length - 1];
    const items = s.items.map((it, k) => (k === cur ? { ...it, series: [...it.series, { reps: last.reps, kg: last.kg, done: false }] } : it));
    save({ ...s, items });
  };

  const descartar = () =>
    Alert.alert('Descartar treino?', 'As séries marcadas não serão salvas.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => {
          setSessao(null);
          emitDataChange();
          router.back();
        },
      },
    ]);

  const finalizar = () => {
    if (!seriesFeitas(s)) {
      descartar();
      return;
    }
    const salvar = () => {
      const end = Date.now();
      const secs = Math.round((end - s.start) / 1000);
      const reg = registroDaSessao(s, null, s.start);
      const id = insertActivity(
        {
          type: 'gym',
          title: `Academia · ${s.fichaName}`,
          description: resumoTexto(reg),
          start_ts: s.start,
          end_ts: end,
          distance: 0,
          moving_time: secs,
          elapsed_time: secs,
          elev_gain: 0,
          max_speed: 0,
          calories: caloriasAcademia(secs, getProfile().weight),
          gear_id: null,
          effort: null,
          photo_uri: null,
          avg_hr: null,
          max_hr: null,
          manual: 0,
          preview: null,
          source: 'gps',
        },
        null,
      );
      addRegistro({ ...reg, activityId: id });
      setSessao(null);
      setRest(null);
      void (async () => {
        await syncActivityHeartRate(id, s.start, end);
        const saved = getActivity(id);
        if (saved) await saveToHealth(saved);
        await syncActivity(id).catch(() => null);
      })();
      router.dismissAll();
      router.push(`/activity/${id}`);
    };
    const faltam = seriesTotal(s) - seriesFeitas(s);
    if (faltam > 0)
      Alert.alert('Finalizar treino?', `Ainda faltam ${faltam} ${faltam === 1 ? 'série' : 'séries'}. Salvo só o que foi feito.`, [
        { text: 'Continuar treinando', style: 'cancel' },
        { text: 'Finalizar', onPress: salvar },
      ]);
    else salvar();
  };

  const restLeft = rest ? Math.max(0, (rest.fim - agora) / 1000) : 0;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: s.fichaName }} />
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: insets.bottom + 40 }} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: C.muted, fontWeight: '700' }}>
            Exercício {cur + 1} de {s.items.length}
          </Text>
          <Text style={{ color: C.white, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
            <Icon name="clock" size={13} color={C.muted} /> {mmss(elapsed)}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable hitSlop={10} disabled={cur === 0} onPress={() => save({ ...s, current: cur - 1 })} accessibilityLabel="Exercício anterior">
            <Icon name="chevron.left" size={22} color={cur === 0 ? C.graphite : C.white} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[F.title, { color: C.white }]}>{ex.name}</Text>
            <Text style={{ color: C.muted, fontWeight: '600' }}>
              {ex.plan} · descanso {ex.rest < 60 ? `${ex.rest} s` : mmss(ex.rest)}
            </Text>
          </View>
          <Pressable
            hitSlop={10}
            disabled={cur === s.items.length - 1}
            onPress={() => save({ ...s, current: cur + 1 })}
            accessibilityLabel="Próximo exercício">
            <Icon name="chevron.right" size={22} color={cur === s.items.length - 1 ? C.graphite : C.white} />
          </Pressable>
        </View>

        {prev ? (
          <Text style={{ color: GOLD, fontWeight: '700' }}>
            Última vez ({haQuanto(prev.ts)}): {prev.series.length}×{prev.series[0].reps}
            {prev.series.some((x) => x.kg) ? ` com ${fmtKg(Math.max(...prev.series.map((x) => x.kg ?? 0)))} kg` : ''}
          </Text>
        ) : (
          <Text style={{ color: C.muted }}>Primeira vez desse exercício no app.</Text>
        )}

        <View style={{ backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 12 }}>
          <View style={{ flexDirection: 'row', paddingVertical: 8, gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Label>Série</Label>
            </View>
            <View style={{ width: 64, alignItems: 'center' }}>
              <Label>Reps</Label>
            </View>
            <View style={{ width: 72, alignItems: 'center' }}>
              <Label>Kg</Label>
            </View>
            <View style={{ width: 40 }} />
          </View>
          {ex.series.map((x, i) => (
            <View
              key={i}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingVertical: 8,
                borderTopWidth: 1,
                borderTopColor: C.graphite,
                opacity: x.done ? 0.7 : 1,
              }}>
              <Text style={{ flex: 1, color: x.done ? C.neon : i === nextIdx ? C.white : C.muted, fontWeight: '800', fontSize: 16 }}>
                {i + 1}
              </Text>
              <NumBox value={x.reps} onCommit={(n) => setSerie(i, { reps: n ?? x.reps })} />
              <NumBox value={x.kg} decimal width={72} onCommit={(n) => setSerie(i, { kg: n })} />
              <Pressable
                onPress={() => marcar(i)}
                hitSlop={6}
                accessibilityLabel={x.done ? `Desmarcar série ${i + 1}` : `Marcar série ${i + 1} como feita`}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: x.done ? C.neon : C.graphite,
                }}>
                <Icon name="checkmark" size={18} color={x.done ? C.bg : C.white} />
              </Pressable>
            </View>
          ))}
          <Pressable onPress={addSerie} style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.graphite }}>
            <Text style={{ color: C.neon, fontWeight: '800' }}>+ série</Text>
          </Pressable>
        </View>

        {rest ? (
          <View style={{ backgroundColor: '#2A2108', borderRadius: 20, padding: 14, gap: 10, borderWidth: 1, borderColor: GOLD }}>
            <Text style={{ color: GOLD, fontWeight: '900', letterSpacing: 1.5 }}>DESCANSO</Text>
            <Text style={{ color: C.white, fontSize: 64, fontWeight: '900', textAlign: 'center', fontVariant: ['tabular-nums'], letterSpacing: -2 }}>
              {mmss(Math.ceil(restLeft))}
            </Text>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: C.graphite, overflow: 'hidden' }}>
              <View style={{ width: `${Math.round((restLeft / Math.max(1, rest.total)) * 100)}%`, height: '100%', backgroundColor: GOLD }} />
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => rest && setRest({ ...rest, fim: rest.fim + 15000, total: rest.total + 15 })} style={{ flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: GOLD }}>
                <Text style={{ color: GOLD, fontWeight: '900', fontSize: 17 }}>+15 s</Text>
              </Pressable>
              <Pressable onPress={() => setRest(null)} style={{ flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center', backgroundColor: GOLD }}>
                <Text style={{ color: C.bg, fontWeight: '900', fontSize: 17 }}>Pular</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable onPress={() => ajustarKg(-2.5)} style={{ flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: C.gray }}>
              <Text style={{ color: C.white, fontWeight: '900', fontSize: 17 }}>− 2,5 kg</Text>
            </Pressable>
            <Pressable onPress={() => ajustarKg(2.5)} style={{ flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: C.gray }}>
              <Text style={{ color: C.white, fontWeight: '900', fontSize: 17 }}>+ 2,5 kg</Text>
            </Pressable>
          </View>
        )}

        <View style={{ gap: S.sm }}>
          <Label>Exercícios</Label>
          {s.items.map((it, k) => {
            const feitas = it.series.filter((x) => x.done).length;
            const ok = feitas === it.series.length;
            return (
              <Pressable
                key={`${it.name}-${k}`}
                onPress={() => save({ ...s, current: k })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: k === cur ? C.graphite : C.card,
                }}>
                <Icon name={ok ? 'checkmark.circle.fill' : 'circle'} size={20} color={ok ? C.neon : C.gray} />
                <Text style={{ color: C.white, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                  {it.name}
                </Text>
                <Text style={{ color: C.muted, fontWeight: '700' }}>
                  {feitas}/{it.series.length}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: S.sm, marginTop: S.sm }}>
          <Button title="Finalizar treino" icon="flag.checkered" onPress={finalizar} />
          <Button title="Descartar" variant="ghost" onPress={descartar} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

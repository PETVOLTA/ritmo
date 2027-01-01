import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Linking, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Marker, Polyline } from 'react-native-maps';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Countdown } from '@/components/Countdown';
import { GuidedPanel } from '@/components/GuidedPanel';
import { RestTimer } from '@/components/RestTimer';
import { LiveMap } from '@/components/LiveMap';
import { Button, Icon, Label, Row } from '@/components/ui';
import { getProfile, saveProfile } from '@/lib/db';
import { useData } from '@/lib/useData';
import { comAquecimento, livreComAquecimento, metrosAquecimento, temAquecimento } from '@/lib/warmup';
import { aquecimentoEscolhido, distText, escolherAquecimento, etapasDoAquecimento, getWorkout, listWorkouts, selectWorkout, selectedWorkoutId, totals } from '@/lib/workouts';
import { estimateCalories, fmtDuration, fmtKm, fmtPace, fmtSpeed, maxSpeed } from '@/lib/geo';
import * as rec from '@/lib/recorder';
import { C, F, S } from '@/lib/theme';
import { ACTIVITY_TYPES, isPaceType, typeLabel, type ActivityType } from '@/lib/types';

function useTick(active: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      rec.guidedTick(); // etapas por tempo e tela bloqueada andam mesmo sem GPS
      set((x) => x + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [active]);
}

const AZUL = '#5C9EFF';
/** Aparecem direto na tela; o resto fica em "Mais". */
const PRINCIPAIS: ActivityType[] = ['run', 'walk', 'ride'];

function Opcao({ label, active, onPress, accessibilityHint }: { label: string; active: boolean; onPress: () => void; accessibilityHint?: string }) {
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityHint={accessibilityHint}
      style={{
        flex: 1,
        height: 46,
        paddingHorizontal: 4,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? C.neonDim : C.card,
        borderWidth: 1.5,
        borderColor: active ? C.neon : C.card,
      }}>
      <Text style={{ color: active ? C.neon : C.white, fontWeight: '700', fontSize: 14 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Tela antes de começar: livre é o padrão; treino montado é uma escolha à parte (e fica azul). */
function Inicio() {
  'use no memo'; // o sinal do GPS muda fora do React
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const r = rec.useRecorder();
  const [voice, setVoice] = useState(getProfile().voice);
  const [aba, setAba] = useState<'livre' | 'montado'>('livre');
  const [counting, setCounting] = useState(false);
  const workout = useData(() => getWorkout(selectedWorkoutId()));
  const lista = useData(listWorkouts);
  const aquecKey = useData(aquecimentoEscolhido);
  const gpsType = ACTIVITY_TYPES.find((t) => t.key === r.type)?.gps ?? true;
  const montado = !!workout || aba === 'montado';

  // treino montado é por GPS e pace: se estava em pedal, esteira ou academia, volta para corrida
  useEffect(() => {
    if (montado && !['run', 'walk', 'hike'].includes(r.type)) rec.setType('run');
  }, [montado, r.type]);

  // aquecimento: só na corrida, e nunca duas vezes (treino que já tem o dele, HYROX)
  const podeAquecer = r.type === 'run' && !(workout && (temAquecimento(workout) || workout.hyrox));
  const aquec = useData(() => (aquecKey && podeAquecer ? etapasDoAquecimento(aquecKey) : null), [aquecKey, podeAquecer]);
  const aquecTexto = aquec ? distText(metrosAquecimento(aquec)) : null;

  // liga o GPS ao abrir a aba (só para mostrar o sinal) e desliga ao sair
  useFocusEffect(
    useCallback(() => {
      if (rec.getSnapshot().status === 'idle') void rec.warmUp();
      return () => void rec.coolDown();
    }, []),
  );

  const semGps = () =>
    Alert.alert('Localização bloqueada', 'Libere a localização para o FLOWRITMO em Ajustes > FLOWRITMO > Localização > "Sempre".', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Abrir Ajustes', onPress: () => Linking.openURL('app-settings:') },
    ]);

  // 1) pede a permissão de localização; 2) contagem 3, 2, 1, Já!; 3) começa a gravar
  const onStart = async () => {
    const perm = await rec.prepare(gpsType);
    if (perm === 'denied') return semGps();
    setCounting(true);
  };

  const begin = async () => {
    setCounting(false);
    const plano = workout ? (aquec ? comAquecimento(workout, aquec) : workout) : aquec ? livreComAquecimento(aquec) : null;
    const res = await rec.start(r.type, gpsType, plano);
    if (res === 'denied') return semGps();
    // da próxima vez a tela volta para "Livre"
    selectWorkout(null);
    escolherAquecimento(null);
    if (res === 'foreground') {
      Alert.alert(
        'Mantenha o app aberto',
        'Sem a permissão "Sempre", o GPS pode parar com a tela apagada. Para gravar no bolso, vá em Ajustes > FLOWRITMO > Localização > "Sempre".',
        [
          { text: 'Ok' },
          { text: 'Abrir Ajustes', onPress: () => Linking.openURL('app-settings:') },
        ],
      );
    }
  };

  const mais = ACTIVITY_TYPES.filter((t) => !PRINCIPAIS.includes(t.key));
  const outra = mais.find((t) => t.key === r.type);
  const abrirMais = () =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: 'Modalidade',
        message: 'HYROX livre marca só o tempo. Para marcar cada estação, use Treino montado.',
        options: ['Cancelar', 'HYROX livre', ...mais.map((t) => (t.key === 'workout' ? 'Funcional' : t.label))],
        cancelButtonIndex: 0,
        userInterfaceStyle: 'dark',
      },
      (i) => {
        if (i === 1) rec.setType('workout', true);
        if (i > 1) rec.setType(mais[i - 2].key);
      },
    );

  const acc = r.gpsAccuracy;
  const gpsOk = acc != null && acc <= 20;
  const cor = workout ? AZUL : C.neon;
  const nome = r.type === 'gym' ? 'Academia' : r.hyrox ? 'HYROX livre' : r.type === 'workout' ? 'Funcional' : `${typeLabel(r.type)} livre`;
  const falta = montado && !workout;
  const alturaMapa = Math.max(170, win.height - insets.top - insets.bottom - (podeAquecer ? 366 : workout ? 330 : 298));

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="never"
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ padding: S.md, paddingTop: insets.top + S.sm, gap: 14, paddingBottom: insets.bottom + 16 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={[F.title, { color: C.white, fontSize: 30 }]}>Gravar</Text>
        <Row style={{ gap: 14 }}>
          {gpsType ? (
            <Row style={{ gap: 7 }}>
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: gpsOk ? C.neon : acc != null ? C.warn : C.gray }} />
              <Text style={{ color: gpsOk ? C.neon : C.muted, fontWeight: '700', fontSize: 14 }}>
                {gpsOk ? 'GPS pronto' : acc != null ? `Buscando (±${Math.round(acc)} m)` : 'Ligando GPS…'}
              </Text>
            </Row>
          ) : (
            <Text style={{ color: C.muted, fontWeight: '700', fontSize: 14 }}>Sem GPS</Text>
          )}
          <Pressable
            hitSlop={10}
            accessibilityRole="switch"
            accessibilityState={{ checked: voice }}
            accessibilityLabel="Aviso por voz a cada quilômetro"
            onPress={() => {
              setVoice(!voice);
              saveProfile({ voice: !voice });
              void Haptics.selectionAsync();
            }}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={voice ? 'speaker.wave.2.fill' : 'speaker.slash.fill'} size={18} color={voice ? C.neon : C.muted} />
          </Pressable>
        </Row>
      </Row>

      <Row style={{ backgroundColor: C.card, borderRadius: 16, padding: 4 }}>
        {(['livre', 'montado'] as const).map((k) => {
          const on = (k === 'montado') === montado;
          return (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                void Haptics.selectionAsync();
                setAba(k);
                if (k === 'livre') selectWorkout(null);
              }}
              style={{ flex: 1, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? (k === 'livre' ? C.neon : AZUL) : 'transparent' }}>
              <Text style={{ color: on ? C.bg : C.muted, fontWeight: on ? '900' : '700', fontSize: 16 }}>{k === 'livre' ? 'Livre' : 'Treino montado'}</Text>
            </Pressable>
          );
        })}
      </Row>

      {montado ? (
        workout ? (
          <Row style={{ gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 14, borderWidth: 2, borderColor: AZUL }}>
            <Pressable style={{ flex: 1 }} onPress={() => router.push(`/treinos/${workout.id}`)} accessibilityHint="Abre o treino para ver ou editar">
              <Text style={{ color: C.white, fontWeight: '900', fontSize: 18 }} numberOfLines={1}>
                {workout.name}
              </Text>
              <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13 }}>
                {distText(totals(workout).meters)} · {totals(workout).steps} etapas · avisa tudo por voz
              </Text>
            </Pressable>
            <Pressable onPress={() => selectWorkout(null)} hitSlop={12} accessibilityLabel="Tirar este treino">
              <Icon name="xmark.circle.fill" size={24} color={C.muted} />
            </Pressable>
          </Row>
        ) : (
          <View style={{ gap: 8 }}>
            {lista.slice(0, 4).map((w) => (
              <Pressable
                key={w.id}
                onPress={() => {
                  void Haptics.selectionAsync();
                  selectWorkout(w.id);
                }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed ? C.graphite : C.card, borderRadius: 16, padding: 14 })}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.white, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>
                    {w.name}
                  </Text>
                  <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13 }}>
                    {distText(totals(w).meters)} · {totals(w).steps} etapas
                  </Text>
                </View>
                <Text style={{ color: AZUL, fontWeight: '800' }}>Escolher</Text>
              </Pressable>
            ))}
            <Button title={lista.length ? 'Ver todos ou criar' : 'Criar meu primeiro treino'} icon="plus" variant="secondary" onPress={() => router.push('/treinos')} />
          </View>
        )
      ) : (
        <Row style={{ gap: 8 }}>
          {PRINCIPAIS.map((k) => (
            <Opcao key={k} label={typeLabel(k)} active={r.type === k} onPress={() => rec.setType(k)} />
          ))}
          <Opcao label={r.hyrox ? 'HYROX' : outra ? outra.label.replace('Funcional / Hyrox', 'Funcional') : 'Mais'} active={!!outra} onPress={abrirMais} accessibilityHint="HYROX livre, trilha, esteira, funcional e academia" />
        </Row>
      )}

      {falta ? null : (
        <Pressable
          onPress={() => void onStart()}
          accessibilityRole="button"
          style={({ pressed }) => ({
            minHeight: 80,
            borderRadius: 24,
            backgroundColor: cor,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            paddingHorizontal: 16,
            transform: [{ scale: pressed ? 0.97 : 1 }],
            shadowColor: cor,
            shadowOpacity: 0.45,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 2 },
          })}>
          <Icon name="play.fill" size={26} color={C.bg} />
          <View style={{ flexShrink: 1 }}>
            <Text style={{ color: C.bg, fontSize: 25, fontWeight: '900', letterSpacing: 0.5 }}>{workout ? 'INICIAR TREINO' : 'INICIAR'}</Text>
            <Text style={{ color: C.bg, fontWeight: '700', opacity: 0.75, fontSize: 14 }} numberOfLines={1}>
              {workout ? workout.name : nome}
              {aquecTexto ? ` · aquecimento ${aquecTexto}` : ''}
            </Text>
          </View>
        </Pressable>
      )}

      {podeAquecer && !falta ? (
        <Pressable
          onPress={() => router.push('/aquecimento')}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed ? C.graphite : C.card, borderRadius: 16, paddingHorizontal: 14, minHeight: 54 })}>
          <Icon name="flame.fill" size={20} color={aquec ? C.warn : C.muted} />
          <Text style={{ color: C.white, fontWeight: '700', fontSize: 15, flex: 1 }}>{aquec ? `Aquecimento de ${aquecTexto}` : 'Aquecer antes?'}</Text>
          {aquec ? (
            <Pressable onPress={() => escolherAquecimento(null)} hitSlop={12} accessibilityLabel="Tirar o aquecimento">
              <Icon name="xmark.circle.fill" size={22} color={C.muted} />
            </Pressable>
          ) : (
            <>
              <Text style={{ color: C.muted, fontWeight: '600', fontSize: 14 }}>Escolher</Text>
              <Icon name="chevron.right" size={13} color={C.gray} />
            </>
          )}
        </Pressable>
      ) : null}

      {gpsType && !falta ? (
        <View style={{ height: alturaMapa, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: C.graphite }}>
          <LiveMap />
        </View>
      ) : null}
      {!gpsType && !falta ? <Text style={{ color: C.muted, textAlign: 'center', fontWeight: '600', paddingTop: 8 }}>{r.hyrox ? 'Só o tempo do treino, sem marcar estações. No fim, a imagem sai pronta para postar.' : 'Grava só o tempo, sem mapa nem distância.'}</Text> : null}

      {counting ? <Countdown subtitle={workout ? workout.name : nome} onDone={() => void begin()} onCancel={() => setCounting(false)} /> : null}
    </ScrollView>
  );
}

export default function Record() {
  'use no memo'; // valores ao vivo (tempo, GPS) mudam fora do React
  const r = rec.useRecorder();
  useTick(r.status === 'recording' || r.status === 'paused');

  useEffect(() => {
    if (r.status === 'finished') router.push('/save');
  }, [r.status]);

  const onFinish = () => {
    Alert.alert('Finalizar atividade?', undefined, [
      { text: 'Continuar treinando', style: 'cancel' },
      { text: 'Finalizar', style: 'destructive', onPress: () => void rec.finish() },
    ]);
  };

  if (r.status === 'idle') return <Inicio />;
  return <LiveView onFinish={onFinish} gpsType={ACTIVITY_TYPES.find((t) => t.key === r.type)?.gps ?? true} />;
}

function LiveView({ onFinish, gpsType }: { onFinish: () => void; gpsType: boolean }) {
  'use no memo'; // valores ao vivo (tempo, GPS) mudam fora do React
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const r = rec.useRecorder();
  const t = rec.activeSeconds();
  const speed = rec.currentSpeed();
  const paceType = isPaceType(r.type);
  // depois do aquecimento, o pace médio é só o da corrida
  const livre = rec.depoisDoAquecimento();
  const base = livre && livre.distance > 20 ? livre : { distance: r.distance, t };
  const avgPace = base.distance > 20 ? base.t / (base.distance / 1000) : null;
  const paused = r.status === 'paused';
  const [bigMap, setBigMap] = useState(false);
  const gv = rec.currentGuided();

  // a linha do mapa é atualizada a cada 5 pontos para economizar bateria
  const step = Math.floor(r.pointsCount / 5);
  const coords = useMemo(
    () => rec.getPoints().map((p) => ({ latitude: p[1], longitude: p[2] })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const vmax = useMemo(() => maxSpeed(rec.getPoints(), r.type), [step, r.type]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      {gpsType ? (
        <View style={{ height: bigMap ? '62%' : gv ? (win.height < 860 ? 150 : 180) : win.height < 860 ? 250 : 275 }}>
          <LiveMap>
            {coords.length > 1 ? <Polyline coordinates={coords} strokeColor="rgba(0,0,0,0.75)" strokeWidth={9} lineJoin="round" lineCap="round" /> : null}
            {coords.length > 1 ? <Polyline coordinates={coords} strokeColor={C.neon} strokeWidth={5} lineJoin="round" lineCap="round" /> : null}
            {coords.length ? (
              <Marker coordinate={coords[0]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: C.neon, borderWidth: 3, borderColor: C.white }} />
              </Marker>
            ) : null}
          </LiveMap>
          <Pressable
            onPress={() => setBigMap(!bigMap)}
            hitSlop={8}
            style={{ position: 'absolute', right: 12, top: 12, backgroundColor: 'rgba(8,8,8,0.85)', borderRadius: 99, padding: 10, borderWidth: 1, borderColor: C.graphite }}>
            <Icon name={bigMap ? 'arrow.down.right.and.arrow.up.left' : 'arrow.up.left.and.arrow.down.right'} size={18} color={C.neon} />
          </Pressable>
          {r.foregroundOnly ? (
            <View style={{ position: 'absolute', top: 8, left: 8, right: 8, backgroundColor: C.warn, borderRadius: 8, padding: 8 }}>
              <Text style={{ color: C.bg, fontWeight: '800', textAlign: 'center' }}>{'Mantenha o app aberto (sem permissão "Sempre")'}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {gv && !bigMap ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: S.md, gap: S.md }}>
          {paused ? (
            <View style={{ alignSelf: 'center', backgroundColor: C.warn, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 99 }}>
              <Text style={{ color: C.bg, fontWeight: '900', letterSpacing: 1 }}>PAUSADO</Text>
            </View>
          ) : null}
          <GuidedPanel v={gv} pace={speed && speed > 0.3 ? 1000 / speed : null} onSkip={rec.skipGuidedStep} />
          <Row style={{ justifyContent: 'space-around' }}>
            <View style={{ alignItems: 'center' }}>
              <Label>Tempo</Label>
              <Text style={[F.num, { color: paused ? C.muted : C.neon }]}>{fmtDuration(t)}</Text>
            </View>
            {gpsType ? (
              <View style={{ alignItems: 'center' }}>
                <Label>Distância</Label>
                <Text style={[F.num, { color: C.white }]}>{fmtKm(r.distance)} km</Text>
              </View>
            ) : null}
            {gpsType ? (
              <View style={{ alignItems: 'center' }}>
                <Label>Pace médio</Label>
                <Text style={[F.num, { color: C.white }]}>{fmtPace(avgPace)}</Text>
              </View>
            ) : null}
          </Row>
        </ScrollView>
      ) : (
      <View style={{ flex: 1, padding: S.md, justifyContent: 'space-evenly' }}>
        {paused ? (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={{ alignSelf: 'center', backgroundColor: C.warn, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 99 }}>
            <Text style={{ color: C.bg, fontWeight: '900', letterSpacing: 1 }}>PAUSADO</Text>
          </Animated.View>
        ) : null}

        <View style={{ alignItems: 'center' }}>
          <Label>{r.hyrox ? 'HYROX livre' : 'Tempo'}</Label>
          <Text style={[F.hero, { color: paused ? C.muted : C.neon, fontSize: 84 }]} adjustsFontSizeToFit numberOfLines={1}>
            {fmtDuration(t)}
          </Text>
        </View>

        {gpsType ? (
          <>
            <View style={{ alignItems: 'center' }}>
              <Label>Distância (km)</Label>
              <Text style={[F.hero, { color: C.white }]}>{fmtKm(r.distance)}</Text>
            </View>
            <Row style={{ justifyContent: 'space-around' }}>
              <View style={{ alignItems: 'center' }}>
                <Label>{paceType ? 'Pace atual' : 'Velocidade'}</Label>
                <Text style={[F.big, { color: C.white }]}>
                  {paceType ? fmtPace(speed ? 1000 / speed : null) : fmtSpeed(speed ?? 0)}
                </Text>
                <Text style={{ color: C.muted, fontWeight: '700' }}>{paceType ? '/km' : 'km/h'}</Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                <Label>{paceType ? (livre ? 'Pace da corrida' : 'Pace médio') : 'Vel. média'}</Label>
                <Text style={[F.big, { color: C.white }]}>
                  {paceType ? fmtPace(avgPace) : fmtSpeed(base.t > 0 ? base.distance / base.t : 0)}
                </Text>
                <Text style={{ color: C.muted, fontWeight: '700' }}>{paceType ? '/km' : 'km/h'}</Text>
              </View>
            </Row>
            {vmax > 0 ? (
              <Text style={{ color: C.muted, fontWeight: '600', textAlign: 'center', fontSize: 15 }}>
                Vel. máxima <Text style={{ color: C.white, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{fmtSpeed(vmax)}</Text> km/h
              </Text>
            ) : null}
          </>
        ) : r.hyrox ? (
          <View style={{ alignItems: 'center' }}>
            <Text style={[F.big, { color: C.white }]}>{Math.round(estimateCalories('workout', 0, t, getProfile().weight))}</Text>
            <Text style={{ color: C.muted, fontWeight: '700' }}>kcal estimadas</Text>
          </View>
        ) : (
          <RestTimer />
        )}
      </View>
      )}

      <View style={{ padding: S.md, paddingBottom: insets.bottom + S.md, gap: S.sm }}>
        {paused ? (
          <Row style={{ gap: S.sm }}>
            <Button title="Continuar" icon="play.fill" onPress={rec.resume} style={{ flex: 1, minHeight: 68 }} />
            <Button title="Finalizar" icon="flag.checkered" variant="secondary" onPress={onFinish} style={{ flex: 1, minHeight: 68 }} />
          </Row>
        ) : (
          <Button title="Pausar" icon="pause.fill" variant="secondary" onPress={rec.pause} style={{ minHeight: 68 }} />
        )}
      </View>
    </View>
  );
}

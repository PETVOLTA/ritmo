import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Chip, Icon, Label, Row } from '@/components/ui';
import { getProfile, saveProfile } from '@/lib/db';
import { fmtDuration, fmtKm, fmtPace, fmtSpeed } from '@/lib/geo';
import * as rec from '@/lib/recorder';
import { C, F, S } from '@/lib/theme';
import { ACTIVITY_TYPES, isPaceType, typeLabel } from '@/lib/types';

function useTick(active: boolean) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => set((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [active]);
}

export default function Record() {
  'use no memo'; // valores ao vivo (tempo, GPS) mudam fora do React
  const insets = useSafeAreaInsets();
  const r = rec.useRecorder();
  const [voice, setVoice] = useState(getProfile().voice);
  useTick(r.status === 'recording' || r.status === 'paused');

  const gpsType = ACTIVITY_TYPES.find((t) => t.key === r.type)?.gps ?? true;

  // liga o GPS ao abrir a aba (só para mostrar o sinal) e desliga ao sair
  useFocusEffect(
    useCallback(() => {
      if (rec.getSnapshot().status === 'idle') void rec.warmUp();
      return () => void rec.coolDown();
    }, []),
  );

  useEffect(() => {
    if (r.status === 'finished') router.push('/save');
  }, [r.status]);

  const onStart = async () => {
    const res = await rec.start(r.type, gpsType);
    if (res === 'denied') {
      Alert.alert('Localização bloqueada', 'Libere a localização para o Ritmo em Ajustes > Ritmo > Localização > "Sempre".', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Abrir Ajustes', onPress: () => Linking.openURL('app-settings:') },
      ]);
    } else if (res === 'foreground') {
      Alert.alert(
        'Mantenha o app aberto',
        'Sem a permissão "Sempre", o GPS pode parar com a tela apagada. Para gravar no bolso, vá em Ajustes > Ritmo > Localização > "Sempre".',
        [
          { text: 'Ok' },
          { text: 'Abrir Ajustes', onPress: () => Linking.openURL('app-settings:') },
        ],
      );
    }
  };

  const onFinish = () => {
    Alert.alert('Finalizar atividade?', undefined, [
      { text: 'Continuar treinando', style: 'cancel' },
      { text: 'Finalizar', style: 'destructive', onPress: () => void rec.finish() },
    ]);
  };

  if (r.status === 'idle') {
    const acc = r.gpsAccuracy;
    const gpsOk = acc != null && acc <= 20;
    return (
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, paddingTop: insets.top + S.md, gap: S.lg, paddingBottom: 140 }}>
        <Text style={[F.title, { color: C.white, fontSize: 30 }]}>Gravar</Text>

        <View style={{ gap: S.sm }}>
          <Label>Modalidade</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {ACTIVITY_TYPES.map((t) => (
              <Chip key={t.key} label={t.label} icon={t.icon} active={r.type === t.key} onPress={() => rec.setType(t.key)} />
            ))}
          </View>
        </View>

        {gpsType ? (
          <Row style={{ gap: S.sm, alignSelf: 'center' }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: gpsOk ? C.neon : acc != null ? C.warn : C.gray }} />
            <Text style={{ color: gpsOk ? C.neon : C.muted, fontWeight: '800' }}>
              {gpsOk ? 'GPS pronto' : acc != null ? `Buscando sinal… (±${Math.round(acc)} m)` : 'Ligando o GPS…'}
            </Text>
          </Row>
        ) : (
          <Text style={{ color: C.muted, textAlign: 'center', fontWeight: '600' }}>Modo cronômetro — sem GPS</Text>
        )}

        {gpsType ? (
          <View style={{ height: 210, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: C.graphite }}>
            <MapView
              style={{ flex: 1 }}
              userInterfaceStyle="dark"
              mapType="mutedStandard"
              showsUserLocation
              followsUserLocation
              showsCompass={false}
              showsPointsOfInterests={false}
              pitchEnabled={false}
              scrollEnabled={false}
              zoomEnabled={false}
            />
          </View>
        ) : null}

        <Pressable
          onPress={onStart}
          style={({ pressed }) => ({
            alignSelf: 'center',
            width: 200,
            height: 200,
            borderRadius: 100,
            backgroundColor: C.neon,
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale: pressed ? 0.95 : 1 }],
            shadowColor: C.neon,
            shadowOpacity: 0.5,
            shadowRadius: 30,
          })}>
          <Text style={{ color: C.bg, fontSize: 34, fontWeight: '900', letterSpacing: 1 }}>INICIAR</Text>
          <Text style={{ color: C.bg, fontWeight: '800', opacity: 0.7 }}>{typeLabel(r.type)}</Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setVoice(!voice);
            saveProfile({ voice: !voice });
          }}
          style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 }}>
          <Icon name={voice ? 'speaker.wave.2.fill' : 'speaker.slash.fill'} size={20} color={voice ? C.neon : C.muted} />
          <Text style={{ color: voice ? C.white : C.muted, fontWeight: '700' }}>Aviso por voz a cada km {voice ? 'ligado' : 'desligado'}</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return <LiveView onFinish={onFinish} gpsType={gpsType} />;
}

function LiveView({ onFinish, gpsType }: { onFinish: () => void; gpsType: boolean }) {
  'use no memo'; // valores ao vivo (tempo, GPS) mudam fora do React
  const insets = useSafeAreaInsets();
  const r = rec.useRecorder();
  const t = rec.activeSeconds();
  const speed = rec.currentSpeed();
  const paceType = isPaceType(r.type);
  const avgPace = r.distance > 20 ? t / (r.distance / 1000) : null;
  const paused = r.status === 'paused';
  const [bigMap, setBigMap] = useState(false);

  // a linha do mapa é atualizada a cada 5 pontos para economizar bateria
  const step = Math.floor(r.pointsCount / 5);
  const coords = useMemo(
    () => rec.getPoints().map((p) => ({ latitude: p[1], longitude: p[2] })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [step],
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      {gpsType ? (
        <View style={{ height: bigMap ? '62%' : 230 }}>
          <MapView
            style={{ flex: 1 }}
            userInterfaceStyle="dark"
            mapType="mutedStandard"
            showsUserLocation
            followsUserLocation
            showsCompass={false}
            showsPointsOfInterests={false}
            pitchEnabled={false}>
            {coords.length > 1 ? <Polyline coordinates={coords} strokeColor="rgba(0,0,0,0.75)" strokeWidth={9} lineJoin="round" lineCap="round" /> : null}
            {coords.length > 1 ? <Polyline coordinates={coords} strokeColor={C.neon} strokeWidth={5} lineJoin="round" lineCap="round" /> : null}
            {coords.length ? (
              <Marker coordinate={coords[0]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: C.neon, borderWidth: 3, borderColor: C.white }} />
              </Marker>
            ) : null}
          </MapView>
          <Pressable
            onPress={() => setBigMap(!bigMap)}
            hitSlop={8}
            style={{ position: 'absolute', right: 12, bottom: 12, backgroundColor: 'rgba(8,8,8,0.85)', borderRadius: 99, padding: 10, borderWidth: 1, borderColor: C.graphite }}>
            <Icon name={bigMap ? 'arrow.down.right.and.arrow.up.left' : 'arrow.up.left.and.arrow.down.right'} size={18} color={C.neon} />
          </Pressable>
          {r.foregroundOnly ? (
            <View style={{ position: 'absolute', top: 8, left: 8, right: 8, backgroundColor: C.warn, borderRadius: 8, padding: 8 }}>
              <Text style={{ color: C.bg, fontWeight: '800', textAlign: 'center' }}>{'Mantenha o app aberto (sem permissão "Sempre")'}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ flex: 1, padding: S.md, justifyContent: 'space-evenly' }}>
        {paused ? (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={{ alignSelf: 'center', backgroundColor: C.warn, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 99 }}>
            <Text style={{ color: C.bg, fontWeight: '900', letterSpacing: 1 }}>PAUSADO</Text>
          </Animated.View>
        ) : null}

        <View style={{ alignItems: 'center' }}>
          <Label>Tempo</Label>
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
                <Label>{paceType ? 'Pace médio' : 'Vel. média'}</Label>
                <Text style={[F.big, { color: C.white }]}>
                  {paceType ? fmtPace(avgPace) : fmtSpeed(t > 0 ? r.distance / t : 0)}
                </Text>
                <Text style={{ color: C.muted, fontWeight: '700' }}>{paceType ? '/km' : 'km/h'}</Text>
              </View>
            </Row>
          </>
        ) : null}
      </View>

      <View style={{ padding: S.md, paddingBottom: insets.bottom + 90, gap: S.sm }}>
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

// Desenhar um trajeto do Território: toque no mapa para marcar o caminho
// (ou comece de um treino seu e corte o começo/fim).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text, TextInput } from '@/components/Text';
import { Button, Chip, Icon, Row } from '@/components/ui';
import { getTrack } from '@/lib/db';
import { fmtKm, simplify } from '@/lib/geo';
import { createSegment } from '@/lib/social';
import { type LatLon, lineLength } from '@/lib/social-geo';
import { C, R, S } from '@/lib/theme';

/** Corta `startM` metros do começo e `endM` do fim da linha. */
function trim(line: LatLon[], startM: number, endM: number): LatLon[] {
  const total = lineLength(line);
  const out: LatLon[] = [];
  let acc = 0;
  for (let i = 0; i < line.length; i++) {
    if (i > 0) acc += lineLength([line[i - 1], line[i]]);
    if (acc >= startM && acc <= total - endM) out.push(line[i]);
  }
  return out;
}

export default function NovoTrajeto() {
  const insets = useSafeAreaInsets();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const mapRef = useRef<MapView>(null);
  const base = useMemo<LatLon[]>(() => {
    if (!from) return [];
    const pts = getTrack(Number(from)).map((p) => [p[1], p[2]] as LatLon);
    return simplify(pts, 0.00003);
  }, [from]);
  const [points, setPoints] = useState<LatLon[]>([]);
  const [cutStart, setCutStart] = useState(0);
  const [cutEnd, setCutEnd] = useState(0);
  const [name, setName] = useState('');
  const [type, setType] = useState<'run' | 'ride' | 'walk'>('run');
  const [busy, setBusy] = useState(false);

  const line = base.length ? trim(base, cutStart, cutEnd) : points;
  const len = line.length > 1 ? lineLength(line) : 0;
  const coords = line.map(([a, b]) => ({ latitude: a, longitude: b }));

  const save = async () => {
    if (line.length < 2 || len < 80) return Alert.alert('Trajeto muito curto', 'Marque pelo menos 80 m de caminho.');
    if (name.trim().length < 2) return Alert.alert('Dê um nome ao trajeto', 'Ex.: "Subida da Rua 28" ou "Volta do Lago".');
    setBusy(true);
    try {
      const id = await createSegment(name, type, line.map(([a, b]) => [Math.round(a * 1e6) / 1e6, Math.round(b * 1e6) / 1e6]), len);
      router.replace(`/social/territorio/${id}`);
    } catch (e) {
      Alert.alert('Não foi possível salvar', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const step = (v: number, set: (n: number) => void, d: number) => set(Math.max(0, Math.min(v + d, Math.max(0, lineLength(base) - 100))));

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen
        options={{
          title: 'Desenhar trajeto',
          headerLeft: () => (
            <Pressable onPress={() => router.back()} hitSlop={10}>
              <Text style={{ color: C.neon, fontWeight: '700' }}>Cancelar</Text>
            </Pressable>
          ),
        }}
      />
      <View style={{ flex: 1 }}>
        <MapView
          ref={mapRef}
          style={{ flex: 1 }}
          userInterfaceStyle="dark"
          mapType="mutedStandard"
          showsUserLocation
          followsUserLocation={!base.length && points.length === 0}
          showsPointsOfInterests={false}
          onMapReady={() => base.length && mapRef.current?.fitToCoordinates(base.map(([a, b]) => ({ latitude: a, longitude: b })), { edgePadding: { top: 60, bottom: 60, left: 40, right: 40 }, animated: false })}
          onPress={(e) => {
            if (base.length) return;
            const { latitude, longitude } = e.nativeEvent.coordinate;
            setPoints((p) => [...p, [latitude, longitude]]);
          }}>
          {base.length ? <Polyline coordinates={base.map(([a, b]) => ({ latitude: a, longitude: b }))} strokeColor="rgba(255,255,255,0.35)" strokeWidth={4} /> : null}
          {coords.length > 1 ? <Polyline coordinates={coords} strokeColor="rgba(0,0,0,0.75)" strokeWidth={9} /> : null}
          {coords.length > 1 ? <Polyline coordinates={coords} strokeColor={C.neon} strokeWidth={5} /> : null}
          {coords[0] ? (
            <Marker coordinate={coords[0]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: C.neon, borderWidth: 3, borderColor: C.white }} />
            </Marker>
          ) : null}
          {coords.length > 1 ? (
            <Marker coordinate={coords[coords.length - 1]} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="flag.checkered" size={13} color={C.bg} />
              </View>
            </Marker>
          ) : null}
        </MapView>
        <View style={{ position: 'absolute', top: 12, left: 12, right: 12, backgroundColor: 'rgba(8,8,8,0.88)', borderRadius: R.md, padding: 12 }}>
          <Text style={{ color: C.white, fontWeight: '700', textAlign: 'center' }}>
            {base.length ? 'Corte o começo e o fim até sobrar só o trecho do trajeto' : 'Toque no mapa seguindo as ruas, da largada até a chegada'}
          </Text>
          <Text style={{ color: C.neon, fontWeight: '900', textAlign: 'center', fontSize: 18, marginTop: 4 }}>{len ? `${fmtKm(len, 2)} km` : '—'}</Text>
        </View>
      </View>

      <View style={{ padding: S.md, gap: S.sm, paddingBottom: insets.bottom + S.sm }}>
        {base.length ? (
          <Row style={{ gap: S.sm }}>
            <Text style={{ color: C.muted, width: 64 }}>Começo</Text>
            <Button title="−100 m" variant="secondary" style={{ flex: 1 }} onPress={() => step(cutStart, setCutStart, -100)} />
            <Button title="+100 m" variant="secondary" style={{ flex: 1 }} onPress={() => step(cutStart, setCutStart, 100)} />
          </Row>
        ) : null}
        {base.length ? (
          <Row style={{ gap: S.sm }}>
            <Text style={{ color: C.muted, width: 64 }}>Fim</Text>
            <Button title="−100 m" variant="secondary" style={{ flex: 1 }} onPress={() => step(cutEnd, setCutEnd, -100)} />
            <Button title="+100 m" variant="secondary" style={{ flex: 1 }} onPress={() => step(cutEnd, setCutEnd, 100)} />
          </Row>
        ) : (
          <Row style={{ gap: S.sm }}>
            <Button title="Desfazer" icon="arrow.uturn.backward" variant="secondary" style={{ flex: 1 }} onPress={() => setPoints((p) => p.slice(0, -1))} disabled={!points.length} />
            <Button title="Limpar" icon="trash" variant="secondary" style={{ flex: 1 }} onPress={() => setPoints([])} disabled={!points.length} />
          </Row>
        )}
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Nome do trajeto (ex.: Subida da Rua 28)"
          placeholderTextColor={C.muted}
          maxLength={60}
          style={{ backgroundColor: C.card, color: C.white, borderRadius: R.md, paddingHorizontal: 16, height: 50, fontSize: 16, borderWidth: 1, borderColor: C.graphite }}
        />
        <Row style={{ gap: S.sm }}>
          <Chip label="Corrida" icon="figure.run" active={type === 'run'} onPress={() => setType('run')} />
          <Chip label="Pedal" icon="bicycle" active={type === 'ride'} onPress={() => setType('ride')} />
          <Chip label="Caminhada" icon="figure.walk" active={type === 'walk'} onPress={() => setType('walk')} />
        </Row>
        <Button title={busy ? 'Salvando…' : 'Criar trajeto'} icon="crown.fill" onPress={save} disabled={busy} />
      </View>
    </KeyboardAvoidingView>
  );
}

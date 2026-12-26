// Mapa de rota estilo Strava: linha neon com contorno, largada, chegada quadriculada,
// marcação de cada km, botão satélite e tela cheia.
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

import { Text } from '@/components/Text';
import { Icon } from '@/components/ui';
import { haversine } from '@/lib/geo';
import type { LatLon } from '@/lib/social-geo';
import { C } from '@/lib/theme';

type LL = { latitude: number; longitude: number };
const ll = ([a, b]: LatLon): LL => ({ latitude: a, longitude: b });

/** Posição de cada km ao longo dos trechos. */
export function kmMarks(segments: LatLon[][], every = 1000): { km: number; at: LatLon }[] {
  const out: { km: number; at: LatLon }[] = [];
  let acc = 0;
  let next = every;
  for (const seg of segments) {
    for (let i = 1; i < seg.length; i++) {
      const [a, b] = [seg[i - 1], seg[i]];
      const d = haversine(a[0], a[1], b[0], b[1]);
      while (acc + d >= next && d > 0) {
        const t = (next - acc) / d;
        out.push({ km: Math.round(next / 1000), at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] });
        next += every;
      }
      acc += d;
    }
  }
  return out;
}

export function RouteMap({
  segments,
  overlay,
  height = 340,
  fullscreen,
  showKm = true,
  style,
  interactive = true,
}: {
  segments: LatLon[][];
  /** linha extra (ex.: trajeto do Território) desenhada em branco tracejado */
  overlay?: LatLon[];
  height?: number | '100%';
  /** rota para abrir em tela cheia (ex.: `/mapa/12`) */
  fullscreen?: string;
  showKm?: boolean;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
}) {
  const mapRef = useRef<MapView>(null);
  const [satellite, setSatellite] = useState(false);
  const all = useMemo(() => [...segments.flat(), ...(overlay ?? [])].map(ll), [segments, overlay]);
  const marks = useMemo(() => (showKm ? kmMarks(segments) : []), [segments, showKm]);
  // muitos km: mostra de 2 em 2, 5 em 5...
  const stepKm = marks.length > 40 ? 10 : marks.length > 20 ? 5 : marks.length > 10 ? 2 : 1;
  const first = segments[0]?.[0];
  const lastSeg = segments[segments.length - 1];
  const last = lastSeg?.[lastSeg.length - 1];

  if (all.length < 2) return null;
  const fit = () => mapRef.current?.fitToCoordinates(all, { edgePadding: { top: 50, right: 40, bottom: 50, left: 40 }, animated: false });

  return (
    <View style={[{ height }, style]}>
      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        userInterfaceStyle="dark"
        mapType={satellite ? 'hybrid' : 'mutedStandard'}
        showsPointsOfInterests={false}
        showsCompass={false}
        pitchEnabled={false}
        rotateEnabled={interactive}
        scrollEnabled={interactive}
        zoomEnabled={interactive}
        onMapReady={fit}
        onLayout={fit}>
        {overlay && overlay.length > 1 ? (
          <Polyline coordinates={overlay.map(ll)} strokeColor="rgba(255,255,255,0.9)" strokeWidth={4} lineDashPattern={[8, 6]} />
        ) : null}
        {segments.map((s, i) => (
          <Polyline key={`c${i}`} coordinates={s.map(ll)} strokeColor="rgba(0,0,0,0.75)" strokeWidth={9} lineJoin="round" lineCap="round" />
        ))}
        {segments.map((s, i) => (
          <Polyline key={`l${i}`} coordinates={s.map(ll)} strokeColor={C.neon} strokeWidth={5} lineJoin="round" lineCap="round" />
        ))}
        {marks
          .filter((m) => m.km % stepKm === 0)
          .map((m) => (
            <Marker key={`k${m.km}`} coordinate={ll(m.at)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
              <View style={{ minWidth: 22, height: 22, paddingHorizontal: 4, borderRadius: 11, backgroundColor: C.bg, borderWidth: 2, borderColor: C.neon, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: C.white, fontSize: 10, fontWeight: '900' }}>{m.km}</Text>
              </View>
            </Marker>
          ))}
        {first ? (
          <Marker coordinate={ll(first)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} title="Largada">
            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: C.neon, borderWidth: 3, borderColor: C.white }} />
          </Marker>
        ) : null}
        {last ? (
          <Marker coordinate={ll(last)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} title="Chegada">
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.bg }}>
              <Icon name="flag.checkered" size={14} color={C.bg} />
            </View>
          </Marker>
        ) : null}
      </MapView>
      <View style={{ position: 'absolute', right: 12, bottom: 12, gap: 10 }}>
        {fullscreen ? (
          <Pressable onPress={() => router.push(fullscreen as never)} style={mapBtn} hitSlop={6}>
            <Icon name="arrow.up.left.and.arrow.down.right" size={18} color={C.neon} />
          </Pressable>
        ) : null}
        <Pressable onPress={() => setSatellite(!satellite)} style={mapBtn} hitSlop={6}>
          <Icon name={satellite ? 'map' : 'globe.americas.fill'} size={18} color={C.neon} />
        </Pressable>
        <Pressable onPress={fit} style={mapBtn} hitSlop={6}>
          <Icon name="scope" size={18} color={C.neon} />
        </Pressable>
      </View>
    </View>
  );
}

const mapBtn: ViewStyle = { backgroundColor: 'rgba(8,8,8,0.85)', borderRadius: 99, padding: 10, borderWidth: 1, borderColor: C.graphite };

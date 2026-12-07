// Mapa que abre de perto (raio de ~300 m) e segue você, como no Strava.
// Arrastou o mapa? Ele para de seguir e aparece o botão de centralizar.
import * as Location from 'expo-location';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import MapView, { type LatLng } from 'react-native-maps';

import { Icon } from '@/components/ui';
import { C } from '@/lib/theme';

const ALTITUDE = 900; // altura da "câmera" em metros: ~300 m de raio na tela do iPhone
const ZOOM = 16.5;

export function LiveMap({ children, topRight, style }: { children?: ReactNode; topRight?: ReactNode; style?: object }) {
  const ref = useRef<MapView>(null);
  const [follow, setFollow] = useState(true);
  const followRef = useRef(true);
  const lastMove = useRef(0);
  const placed = useRef(false);

  const moveTo = (c: LatLng, instant = false) => {
    ref.current?.animateCamera({ center: c, altitude: ALTITUDE, zoom: ZOOM, heading: 0, pitch: 0 }, { duration: instant ? 0 : 600 });
    placed.current = true;
    lastMove.current = Date.now();
  };

  // abre já na sua última posição conhecida (sem mostrar o continente inteiro antes)
  useEffect(() => {
    void Location.getLastKnownPositionAsync()
      .then((p) => {
        if (p && !placed.current) moveTo({ latitude: p.coords.latitude, longitude: p.coords.longitude }, true);
      })
      .catch(() => null);
  }, []);

  const recenter = async () => {
    followRef.current = true;
    setFollow(true);
    const p = await Location.getLastKnownPositionAsync().catch(() => null);
    if (p) moveTo({ latitude: p.coords.latitude, longitude: p.coords.longitude });
  };

  return (
    <View style={[{ flex: 1 }, style]}>
      <MapView
        ref={ref}
        style={{ flex: 1 }}
        userInterfaceStyle="dark"
        mapType="mutedStandard"
        showsUserLocation
        showsCompass={false}
        showsPointsOfInterests={false}
        pitchEnabled={false}
        rotateEnabled={false}
        onPanDrag={() => {
          if (!followRef.current) return;
          followRef.current = false;
          setFollow(false);
        }}
        onUserLocationChange={(e) => {
          const c = e.nativeEvent.coordinate;
          if (!c || !followRef.current) return;
          if (placed.current && Date.now() - lastMove.current < 1500) return;
          moveTo({ latitude: c.latitude, longitude: c.longitude }, !placed.current);
        }}>
        {children}
      </MapView>
      {topRight ? <View style={{ position: 'absolute', right: 12, top: 12 }}>{topRight}</View> : null}
      {!follow ? (
        <Pressable
          onPress={() => void recenter()}
          accessibilityLabel="Centralizar em mim"
          hitSlop={8}
          style={{ position: 'absolute', right: 12, bottom: 12, backgroundColor: 'rgba(8,8,8,0.9)', borderRadius: 99, padding: 11, borderWidth: 1, borderColor: C.graphite }}>
          <Icon name="location.fill" size={18} color={C.neon} />
        </Pressable>
      ) : null}
    </View>
  );
}

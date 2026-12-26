// Privacidade da Matilha: zona perto de casa, quem vê meus treinos, @usuário.
import * as Location from 'expo-location';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { Text } from '@/components/Text';
import { Button, Card, Chip, Field, Label } from '@/components/ui';
import { getProfile, listActivities, saveProfile } from '@/lib/db';
import { ensureAthlete, setUsername, syncActivity } from '@/lib/social';
import { C, F, S } from '@/lib/theme';
import { VISIBILITY } from '@/lib/types';
import { useData } from '@/lib/useData';

const RADII = [200, 400, 800, 1600];
const TRIMS = [0, 200, 500];

export default function Privacidade() {
  const p = useData(getProfile);
  const [user, setUser] = useState(p.username ?? '');
  const [city, setCity] = useState(p.city ?? '');
  const [busy, setBusy] = useState(false);
  const zone = p.privacyZone;

  /** Reenvia os treinos para aplicar a nova zona/visibilidade nas rotas já publicadas. */
  const resync = () => {
    for (const a of listActivities().filter((x) => x.cloud_id).slice(0, 100)) void syncActivity(a.id).catch(() => null);
  };

  const setHome = async () => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return Alert.alert('Localização bloqueada', 'Libere a localização para marcar sua casa.');
    setBusy(true);
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      saveProfile({ privacyZone: { lat: pos.coords.latitude, lon: pos.coords.longitude, radius: zone?.radius ?? 400 } });
      resync();
    } finally {
      setBusy(false);
    }
  };

  const saveName = async () => {
    try {
      saveProfile({ city: city.trim() || null });
      await setUsername(user);
      await ensureAthlete();
      Alert.alert('Salvo', 'Seu perfil na Matilha foi atualizado.');
    } catch (e) {
      Alert.alert('Não foi possível salvar', (e as Error).message);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.lg, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: S.md }}>
        <Label color={C.neon}>Zona de privacidade</Label>
        <Text style={{ color: C.white, lineHeight: 20 }}>
          Para sua segurança, a rota some para os outros atletas dentro de um círculo em volta da sua casa. Você continua vendo a rota completa.
        </Text>
        {zone ? (
          <View style={{ height: 200, borderRadius: 14, overflow: 'hidden' }}>
            <MapView
              style={{ flex: 1 }}
              userInterfaceStyle="dark"
              mapType="mutedStandard"
              region={{ latitude: zone.lat, longitude: zone.lon, latitudeDelta: (zone.radius / 111000) * 3, longitudeDelta: (zone.radius / 111000) * 3 }}
              scrollEnabled={false}
              zoomEnabled={false}>
              <Circle center={{ latitude: zone.lat, longitude: zone.lon }} radius={zone.radius} fillColor="rgba(0,245,42,0.18)" strokeColor={C.neon} strokeWidth={2} />
              <Marker coordinate={{ latitude: zone.lat, longitude: zone.lon }} pinColor={C.neon} />
            </MapView>
          </View>
        ) : null}
        <Button title={busy ? 'Pegando sua posição…' : zone ? 'Mudar para onde estou agora' : 'Estou em casa — marcar aqui'} icon="house.fill" onPress={setHome} disabled={busy} />
        {zone ? (
          <>
            <Label>Tamanho do círculo</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
              {RADII.map((r) => (
                <Chip
                  key={r}
                  label={r < 1000 ? `${r} m` : `${r / 1000} km`}
                  active={zone.radius === r}
                  onPress={() => {
                    saveProfile({ privacyZone: { ...zone, radius: r } });
                    resync();
                  }}
                />
              ))}
            </View>
            <Button
              title="Remover zona"
              variant="ghost"
              onPress={() => {
                saveProfile({ privacyZone: null });
                resync();
              }}
            />
          </>
        ) : null}
        <Label>Esconder também o começo e o fim de toda rota</Label>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          {TRIMS.map((t) => (
            <Chip
              key={t}
              label={t ? `${t} m` : 'Não'}
              active={p.privacyTrimM === t}
              onPress={() => {
                saveProfile({ privacyTrimM: t });
                resync();
              }}
            />
          ))}
        </View>
      </Card>

      <Card style={{ gap: S.md }}>
        <Label color={C.neon}>Quem vê meus treinos (padrão)</Label>
        {VISIBILITY.map((v) => (
          <Chip key={v.key} icon={v.icon} label={`${v.label} — ${v.hint}`} active={p.defaultVisibility === v.key} onPress={() => saveProfile({ defaultVisibility: v.key })} />
        ))}
        <Text style={{ color: C.muted, fontSize: 13 }}>Dá para mudar em cada treino, na tela de salvar ou editar.</Text>
      </Card>

      <Card style={{ gap: S.md }}>
        <Label color={C.neon}>Meu perfil na Matilha</Label>
        <Field label="@usuário" value={user} onChangeText={setUser} autoCapitalize="none" autoCorrect={false} placeholder="paulorabelo" maxLength={20} />
        <Field label="Cidade" value={city} onChangeText={setCity} placeholder="Goianésia" maxLength={40} />
        <Button title="Salvar" onPress={saveName} />
        <Text style={[F.body, { color: C.muted, fontSize: 13 }]}>Seu nome, @ e cidade aparecem para os outros atletas. Peso, altura e idade nunca aparecem.</Text>
      </Card>
    </ScrollView>
  );
}

import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Chip, Field, Icon, Label, ListItem, Row } from '@/components/ui';
import { effectiveMaxHr, getProfile, listActivities, saveProfile } from '@/lib/db';
import { pickAndRestoreBackup, shareBackup } from '@/lib/files';
import { fmtKm } from '@/lib/geo';
import { connectHealth } from '@/lib/health';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

export default function Profile() {
  const insets = useSafeAreaInsets();
  const p = useData(getProfile);
  const acts = useData(() => listActivities());
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState({ name: '', weight: '', birthYear: '', maxHr: '' });

  const startEdit = () => {
    setDraft({ name: p.name, weight: String(p.weight), birthYear: p.birthYear ? String(p.birthYear) : '', maxHr: p.maxHr ? String(p.maxHr) : '' });
    setEdit(true);
  };
  const saveEdit = () => {
    saveProfile({
      name: draft.name.trim() || 'Atleta',
      weight: Number(draft.weight.replace(',', '.')) || p.weight,
      birthYear: Number(draft.birthYear) || null,
      maxHr: Number(draft.maxHr) || null,
    });
    setEdit(false);
  };

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]) return;
    try {
      const dest = new File(Paths.document, `avatar-${Date.now()}.jpg`);
      new File(res.assets[0].uri).copySync(dest);
      saveProfile({ photo: dest.uri });
    } catch {
      saveProfile({ photo: res.assets[0].uri });
    }
  };

  const totalKm = acts.reduce((s, a) => s + a.distance, 0);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, paddingTop: insets.top + S.md, gap: S.md, paddingBottom: 140 }}>
      <Row style={{ gap: S.md }}>
        <Pressable onPress={pickPhoto}>
          {p.photo ? (
            <Image source={{ uri: p.photo }} style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: C.neon }} />
          ) : (
            <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="camera.fill" size={26} color={C.muted} />
            </View>
          )}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[F.title, { color: C.white, fontSize: 26 }]}>{p.name}</Text>
          <Text style={{ color: C.muted, fontWeight: '700' }}>
            {acts.length} {acts.length === 1 ? 'atividade' : 'atividades'} · {fmtKm(totalKm, 0)} km
          </Text>
        </View>
      </Row>

      {edit ? (
        <Card style={{ gap: S.md }}>
          <Field label="Nome" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} />
          <Row style={{ gap: S.sm }}>
            <View style={{ flex: 1 }}>
              <Field label="Peso (kg)" keyboardType="decimal-pad" value={draft.weight} onChangeText={(weight) => setDraft({ ...draft, weight })} />
            </View>
            <View style={{ flex: 1 }}>
              <Field label="Ano de nasc." keyboardType="number-pad" value={draft.birthYear} onChangeText={(birthYear) => setDraft({ ...draft, birthYear })} />
            </View>
          </Row>
          <Field
            label="FC máxima (opcional)"
            keyboardType="number-pad"
            placeholder="calculada pela idade"
            value={draft.maxHr}
            onChangeText={(maxHr) => setDraft({ ...draft, maxHr })}
          />
          <Button title="Salvar" icon="checkmark" onPress={saveEdit} />
        </Card>
      ) : (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <Label>Peso</Label>
              <Text style={[F.h2, { color: C.white }]}>{p.weight} kg</Text>
            </View>
            <View>
              <Label>FC máx.</Label>
              <Text style={[F.h2, { color: C.white }]}>{effectiveMaxHr(p)} bpm</Text>
            </View>
            <Pressable onPress={startEdit} hitSlop={10}>
              <Text style={{ color: C.neon, fontWeight: '800' }}>Editar</Text>
            </Pressable>
          </Row>
        </Card>
      )}

      <Label>Relógio e saúde</Label>
      <ListItem
        icon="heart.fill"
        title={p.healthConnected ? 'App Saúde conectado' : 'Conectar app Saúde'}
        subtitle="Puxa os batimentos do Haylou (via Haylou Fun → Saúde)"
        right={p.healthConnected ? <Icon name="checkmark.circle.fill" size={22} color={C.neon} /> : undefined}
        onPress={async () => {
          const ok = await connectHealth();
          Alert.alert(
            ok ? 'Pronto!' : 'Não foi possível conectar',
            ok
              ? 'No app Haylou Fun, ative a sincronização com o app Saúde. Depois de cada treino, sincronize o relógio e a FC aparece na atividade.'
              : 'O acesso ao app Saúde não está disponível nesta instalação. O resto do app funciona normalmente.',
          );
        }}
      />

      <Label>Gravação</Label>
      <Card style={{ gap: S.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={[F.body, { color: C.white, fontWeight: '700' }]}>Aviso por voz</Text>
          <Switch value={p.voice} onValueChange={(voice) => saveProfile({ voice })} trackColor={{ true: C.neon, false: C.graphite }} />
        </Row>
        {p.voice ? (
          <Row style={{ gap: S.sm }}>
            {[0.5, 1, 2, 5].map((k) => (
              <Chip key={k} label={`${String(k).replace('.', ',')} km`} active={p.voiceEveryKm === k} onPress={() => saveProfile({ voiceEveryKm: k })} />
            ))}
          </Row>
        ) : null}
      </Card>

      <Label>Meus dados</Label>
      <ListItem icon="shoeprints.fill" title="Tênis e bikes" subtitle="Quilometragem de cada equipamento" onPress={() => router.push('/gear')} />
      <ListItem icon="target" title="Metas" onPress={() => router.push('/goals')} />
      <ListItem icon="trophy.fill" title="Recordes pessoais" onPress={() => router.push('/records')} />

      <Label>Backup</Label>
      <Card style={{ gap: S.sm }}>
        <Text style={{ color: C.muted }}>
          Seus treinos ficam só neste iPhone. Faça backup de vez em quando (salve no app Arquivos ou mande para o seu WhatsApp/e-mail).
        </Text>
        <Button title="Fazer backup" icon="square.and.arrow.up" variant="secondary" onPress={() => void shareBackup()} />
        <Button
          title="Restaurar backup"
          icon="square.and.arrow.down"
          variant="ghost"
          onPress={async () => {
            try {
              const n = await pickAndRestoreBackup();
              if (n != null) Alert.alert('Backup restaurado', `${n} atividades importadas.`);
            } catch (e) {
              Alert.alert('Erro ao restaurar', e instanceof Error ? e.message : 'Arquivo inválido.');
            }
          }}
        />
      </Card>

      <Text style={{ color: C.gray, textAlign: 'center', marginTop: S.md, fontWeight: '600' }}>Ritmo · v1.0</Text>
    </ScrollView>
  );
}

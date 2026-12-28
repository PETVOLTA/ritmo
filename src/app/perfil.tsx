import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Switch, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Card, Chip, Field, Icon, Label, ListItem, Row } from '@/components/ui';
import { effectiveMaxHr, getProfile, kvGet, listActivities, saveProfile } from '@/lib/db';
import { connectGarmin, disconnectGarmin, importGarmin } from '@/lib/garmin';
import { connectPolar, disconnectPolar, importPolar } from '@/lib/polar';
import { connectZepp, disconnectZepp, importZepp } from '@/lib/zepp';
import { pickAndRestoreBackup, shareBackup } from '@/lib/files';
import { fmtKm } from '@/lib/geo';
import { GPX_MSG, pickGpx } from '@/lib/gpx-import';
import { Wordmark } from '@/components/Brand';
import { currentEmail, deleteAccount, pushProfile, signOut, useAuth } from '@/lib/auth';
import { connectHealth, fetchFitness, importWatchWorkouts } from '@/lib/health';
import { ensureAthlete } from '@/lib/social';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

export default function Profile() {
  const p = useData(getProfile);
  const acts = useData(() => listActivities());
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState({ name: '', weight: '', height: '', maxHr: '' });
  const [fitness, setFitness] = useState<{ vo2max: number | null; restingHr: number | null }>({ vo2max: null, restingHr: null });
  const [importing, setImporting] = useState(false);
  const auth = useAuth();

  useEffect(() => {
    if (p.healthConnected) void fetchFitness().then(setFitness);
  }, [p.healthConnected]);

  const startEdit = () => {
    setDraft({
      name: p.name,
      weight: String(p.weight).replace('.', ','),
      height: p.heightCm ? String(p.heightCm) : '',
      maxHr: p.maxHr ? String(p.maxHr) : '',
    });
    setEdit(true);
  };
  const saveEdit = () => {
    saveProfile({
      name: draft.name.trim() || p.name,
      weight: Number(draft.weight.replace(',', '.')) || p.weight,
      heightCm: Number(draft.height) || p.heightCm,
      maxHr: Number(draft.maxHr) || null,
    });
    void pushProfile().catch(() => {});
    void ensureAthlete().catch(() => {});
    setEdit(false);
  };

  const onImport = async () => {
    setImporting(true);
    const r = await importWatchWorkouts(3650); // todo o histórico do app Saúde
    setImporting(false);
    const fontes = Object.entries(r.sources)
      .sort((a, b) => b[1] - a[1])
      .map(([n, c]) => `• ${n}: ${c}`)
      .join('\n');
    if (!r.found) {
      Alert.alert(
        'Nenhum treino no app Saúde',
        'O app Saúde não tem treinos de nenhum relógio. Alguns apps (como o Haylou Fun) só enviam passos, sono e batimentos, sem os treinos.\n\n' +
          'Confira no app do relógio: Perfil > Apple Saúde > deixe "Treinos/Exercícios" ligado. E no iPhone: Ajustes > Saúde > Acesso a Dados > FLOWRITMO > Ativar Tudo.',
      );
      return;
    }
    Alert.alert(
      r.added ? `${r.added} treino${r.added === 1 ? '' : 's'} importado${r.added === 1 ? '' : 's'}` : 'Tudo em dia',
      `Encontrei ${r.found} treino${r.found === 1 ? '' : 's'} no app Saúde:\n${fontes}\n\n` +
        `${r.withRoute ? `${r.withRoute} com rota GPS. ` : ''}${r.updated ? `${r.updated} já existiam e foram completados. ` : ''}${r.errors ? `${r.errors} não puderam ser lidos.` : ''}`,
    );
  };

  const onDelete = () =>
    Alert.alert('Excluir minha conta?', 'Sua conta e seu perfil na nuvem serão apagados para sempre. Os treinos neste iPhone continuam aqui.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir conta',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount();
          } catch (e) {
            Alert.alert('Erro', e instanceof Error ? e.message : 'Não foi possível excluir agora.');
          }
        },
      },
    ]);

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
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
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
              <Field label="Altura (cm)" keyboardType="number-pad" value={draft.height} onChangeText={(height) => setDraft({ ...draft, height })} />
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
              <Label>Altura</Label>
              <Text style={[F.h2, { color: C.white }]}>{p.heightCm ? `${p.heightCm} cm` : '—'}</Text>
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
        subtitle="Treinos, rotas, batimentos e calorias de qualquer relógio: Apple Watch, Garmin, Amazfit, Huawei, Polar, Haylou… (via app Saúde)"
        right={p.healthConnected ? <Icon name="checkmark.circle.fill" size={22} color={C.neon} /> : undefined}
        onPress={async () => {
          const ok = await connectHealth();
          if (ok) router.push('/relogios');
          else Alert.alert('Não foi possível conectar', 'O acesso ao app Saúde não está disponível nesta instalação. O resto do app funciona normalmente.');
        }}
      />
      <GarminItem />
      <PolarItem />
      <ZeppItem />
      <AmazfitItem />
      <ListItem
        icon="square.and.arrow.down"
        title="Importar arquivo GPX"
        subtitle="Treino com mapa exportado de outro app (ex.: Haylou Fun)"
        onPress={() =>
          void pickGpx()
            .then((r) => {
              if (!r) return;
              router.push(`/activity/${r.id}`);
              Alert.alert(...GPX_MSG[r.result]);
            })
            .catch((e) => Alert.alert('Não deu para importar', String((e as Error)?.message ?? e)))
        }
      />
      <ListItem icon="applewatch" title="Escolha seu relógio" subtitle="Passo a passo: Garmin, Amazfit (Zepp), Polar, Huawei, COROS, Haylou, Apple Watch" onPress={() => router.push('/relogios')} />
      {p.healthConnected ? (
        <Card style={{ gap: S.md }}>
          {fitness.vo2max || fitness.restingHr ? (
            <Row style={{ gap: S.xl }}>
              {fitness.vo2max ? (
                <View>
                  <Label>VO₂máx</Label>
                  <Text style={[F.h2, { color: C.neon }]}>{String(fitness.vo2max).replace('.', ',')}</Text>
                </View>
              ) : null}
              {fitness.restingHr ? (
                <View>
                  <Label>FC repouso</Label>
                  <Text style={[F.h2, { color: C.white }]}>{fitness.restingHr} bpm</Text>
                </View>
              ) : null}
            </Row>
          ) : null}
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[F.body, { color: C.white, fontWeight: '700', flex: 1 }]}>Salvar meus treinos no app Saúde</Text>
            <Switch value={p.saveToHealth} onValueChange={(saveToHealth) => saveProfile({ saveToHealth })} trackColor={{ true: C.neon, false: C.graphite }} />
          </Row>
          <Button title={importing ? 'Importando…' : 'Importar todo o histórico dos relógios'} icon="applewatch" variant="secondary" onPress={onImport} disabled={importing} />
        </Card>
      ) : null}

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

      <Label>Matilha</Label>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <ListItem icon="lock.shield.fill" title="Privacidade e zona de casa" subtitle="Esconder a rota perto de casa, quem vê seus treinos, @usuário" onPress={() => router.push('/privacidade')} />
      </Card>

      <Label>Meus dados</Label>
      <ListItem icon="shoeprints.fill" title="Tênis e bikes" subtitle="Quilometragem de cada equipamento" onPress={() => router.push('/gear')} />
      <ListItem icon="target" title="Metas" onPress={() => router.push('/goals')} />
      <ListItem icon="flame.fill" title="Metabolismo e calorias" subtitle="Seu metabolismo basal e quanto seu corpo gasta por dia" onPress={() => router.push('/metabolismo')} />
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

      {auth.enabled && auth.session ? (
        <>
          <Label>Conta</Label>
          <Card style={{ gap: S.sm }}>
            <Text style={{ color: C.muted }}>{currentEmail()}</Text>
            <Button title="Sair" icon="rectangle.portrait.and.arrow.right" variant="secondary" onPress={() => void signOut()} />
            <Button title="Excluir minha conta" variant="ghost" onPress={onDelete} />
            <Row style={{ gap: S.lg, justifyContent: 'center' }}>
              <Text onPress={() => Linking.openURL('https://easytime-henna.vercel.app/flowritmo/privacidade')} style={{ color: C.muted, fontSize: 13, padding: 4 }}>Privacidade</Text>
              <Text onPress={() => Linking.openURL('https://easytime-henna.vercel.app/flowritmo/termos')} style={{ color: C.muted, fontSize: 13, padding: 4 }}>Termos de uso</Text>
              <Text onPress={() => Linking.openURL('https://easytime-henna.vercel.app/flowritmo/suporte')} style={{ color: C.muted, fontSize: 13, padding: 4 }}>Suporte</Text>
            </Row>
          </Card>
        </>
      ) : null}

      <View style={{ alignItems: 'center', marginTop: S.lg, gap: 4 }}>
        <Wordmark size={18} />
        <Text style={{ color: C.gray, fontWeight: '600' }}>versão 1.0</Text>
      </View>
    </ScrollView>
  );
}

/** Garmin: conexão direta (os treinos do relógio chegam sozinhos, com mapa, FC e cadência). */
function GarminItem() {
  const connected = useData(() => kvGet<boolean>('garminConnected', false));
  const [busy, setBusy] = useState(false);
  const onPress = async () => {
    if (busy) return;
    if (connected) {
      Alert.alert('Garmin conectado', 'Os treinos novos do seu relógio chegam sozinhos. Quer desconectar?', [
        { text: 'Buscar treinos agora', onPress: () => void importGarmin().then((n) => Alert.alert(n ? `${n} treino(s) novo(s) do Garmin` : 'Nenhum treino novo do Garmin')) },
        { text: 'Desconectar', style: 'destructive', onPress: () => void disconnectGarmin().catch((e) => Alert.alert('Erro', String(e?.message ?? e))) },
        { text: 'Fechar', style: 'cancel' },
      ]);
      return;
    }
    setBusy(true);
    try {
      const ok = await connectGarmin();
      if (ok) Alert.alert('Garmin conectado!', 'A partir de agora, cada treino que o relógio sincronizar com o Garmin Connect aparece aqui sozinho (com mapa, FC e cadência). Treinos antigos: use "Importar todo o histórico dos relógios".');
    } catch (e) {
      Alert.alert('Não foi possível conectar', String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ListItem
      icon="link"
      title={busy ? 'Abrindo a Garmin…' : connected ? 'Garmin conectado' : 'Conectar Garmin'}
      subtitle={connected ? 'Treinos do relógio chegam sozinhos · toque para opções' : 'Conexão direta com o Garmin Connect: mapa, FC e cadência'}
      right={connected ? <Icon name="checkmark.circle.fill" size={22} color={C.neon} /> : undefined}
      onPress={() => void onPress()}
    />
  );
}

/** Polar: conexão direta (os treinos novos do relógio chegam sozinhos, com mapa e FC). */
function PolarItem() {
  const connected = useData(() => kvGet<boolean>('polarConnected', false));
  const [busy, setBusy] = useState(false);
  const onPress = async () => {
    if (busy) return;
    if (connected) {
      Alert.alert('Polar conectado', 'Os treinos novos do seu relógio chegam sozinhos. Quer desconectar?', [
        { text: 'Buscar treinos agora', onPress: () => void importPolar().then((n) => Alert.alert(n ? `${n} treino(s) novo(s) da Polar` : 'Nenhum treino novo da Polar')) },
        { text: 'Desconectar', style: 'destructive', onPress: () => void disconnectPolar().catch((e) => Alert.alert('Erro', String(e?.message ?? e))) },
        { text: 'Fechar', style: 'cancel' },
      ]);
      return;
    }
    setBusy(true);
    try {
      const ok = await connectPolar();
      if (ok) Alert.alert('Polar conectado!', 'A partir de agora, cada treino que o relógio sincronizar com o Polar Flow aparece aqui sozinho, com mapa e FC. A Polar só manda treinos feitos depois da conexão.');
    } catch (e) {
      Alert.alert('Não foi possível conectar', String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ListItem
      icon="link"
      title={busy ? 'Abrindo a Polar…' : connected ? 'Polar conectado' : 'Conectar Polar'}
      subtitle={connected ? 'Treinos do relógio chegam sozinhos · toque para opções' : 'Conexão direta com o Polar Flow: mapa e FC'}
      right={connected ? <Icon name="checkmark.circle.fill" size={22} color={C.neon} /> : undefined}
      onPress={() => void onPress()}
    />
  );
}

/** Página do FLOWRITMO dentro do treino do Amazfit: treinos montados aqui, no relógio. */
function AmazfitItem() {
  const ligado = useData(() => kvGet<boolean>('amazfitLigado', false));
  return (
    <ListItem
      icon="stopwatch"
      title="Treinos no Amazfit"
      subtitle={ligado ? 'Relógio ligado · seus treinos montados aparecem nele' : 'Leve seus tiros e o seu HYROX para o relógio'}
      right={ligado ? <Icon name="checkmark.circle.fill" size={22} color={C.neon} /> : undefined}
      onPress={() => router.push('/amazfit')}
    />
  );
}

/** Amazfit: conexão direta com a Zepp (os treinos do relógio chegam sozinhos, com mapa e FC). */
function ZeppItem() {
  const connected = useData(() => kvGet<boolean>('zeppConnected', false));
  const [busy, setBusy] = useState(false);
  const onPress = async () => {
    if (busy) return;
    if (connected) {
      Alert.alert('Amazfit conectado', 'Os treinos novos do seu relógio chegam sozinhos. Quer desconectar?', [
        { text: 'Buscar treinos agora', onPress: () => void importZepp().then((n) => Alert.alert(n ? `${n} treino(s) novo(s) do Amazfit` : 'Nenhum treino novo do Amazfit')) },
        { text: 'Desconectar', style: 'destructive', onPress: () => void disconnectZepp().catch((e) => Alert.alert('Erro', String(e?.message ?? e))) },
        { text: 'Fechar', style: 'cancel' },
      ]);
      return;
    }
    setBusy(true);
    try {
      const ok = await connectZepp();
      if (ok) Alert.alert('Amazfit conectado!', 'A partir de agora, cada treino que o relógio sincronizar com o app Zepp aparece aqui sozinho, com mapa e FC. Também pedimos os treinos dos últimos 30 dias, que podem demorar alguns minutos.');
    } catch (e) {
      Alert.alert('Não foi possível conectar', String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ListItem
      icon="link"
      title={busy ? 'Abrindo a Zepp…' : connected ? 'Amazfit conectado' : 'Conectar Amazfit'}
      subtitle={connected ? 'Treinos do relógio chegam sozinhos · toque para opções' : 'Conexão direta com o app Zepp: mapa e FC'}
      right={connected ? <Icon name="checkmark.circle.fill" size={22} color={C.neon} /> : undefined}
      onPress={() => void onPress()}
    />
  );
}

// Campos comuns de "salvar" e "editar" atividade.
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { Chip, Field, Icon, Label } from '@/components/ui';
import { getProfile, listGear } from '@/lib/db';
import { C, R, S } from '@/lib/theme';
import { ACTIVITY_TYPES, type ActivityType, VISIBILITY, type Visibility } from '@/lib/types';
import { useData } from '@/lib/useData';

export type FormValue = {
  title: string;
  description: string;
  type: ActivityType;
  gear_id: number | null;
  effort: number | null;
  photo_uri: string | null;
  visibility?: Visibility | null;
};

const EFFORT = ['Leve', 'Leve', 'Moderado', 'Moderado', 'Moderado', 'Forte', 'Forte', 'Muito forte', 'Muito forte', 'Máximo'];

/** Copia a foto escolhida para a pasta do app (a original da galeria pode sumir do cache). */
async function pickPhoto(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: false });
  if (res.canceled || !res.assets?.[0]) return null;
  try {
    const src = new File(res.assets[0].uri);
    const dest = new File(Paths.document, `photo-${Date.now()}.jpg`);
    src.copySync(dest);
    return dest.uri;
  } catch {
    return res.assets[0].uri;
  }
}

export function ActivityForm({
  value,
  onChange,
  types = ACTIVITY_TYPES.map((t) => t.key),
}: {
  value: FormValue;
  onChange: (v: FormValue) => void;
  types?: ActivityType[];
}) {
  const gear = useData(listGear).filter((g) => !g.retired && g.kind === (value.type === 'ride' ? 'bike' : 'shoe'));
  const set = (p: Partial<FormValue>) => onChange({ ...value, ...p });

  return (
    <View style={{ gap: S.lg }}>
      <Field label="Título" value={value.title} onChangeText={(title) => set({ title })} />
      <Field
        label="Como foi?"
        value={value.description}
        onChangeText={(description) => set({ description })}
        multiline
        placeholder="Anote sensações, clima, percurso…"
        style={{ minHeight: 90, textAlignVertical: 'top' }}
      />

      <View style={{ gap: S.sm }}>
        <Label>Modalidade</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {ACTIVITY_TYPES.filter((t) => types.includes(t.key)).map((t) => (
            <Chip key={t.key} label={t.label} icon={t.icon} active={value.type === t.key} onPress={() => set({ type: t.key })} />
          ))}
        </View>
      </View>

      <View style={{ gap: S.sm }}>
        <Label>Quem vê na Matilha</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
          {VISIBILITY.map((v) => (
            <Chip
              key={v.key}
              icon={v.icon}
              label={v.label}
              active={(value.visibility ?? getProfile().defaultVisibility) === v.key}
              onPress={() => set({ visibility: v.key })}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: S.sm }}>
        <Label>Esforço percebido {value.effort ? `· ${value.effort}/10 ${EFFORT[value.effort - 1]}` : ''}</Label>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <Pressable
              key={n}
              onPress={() => set({ effort: value.effort === n ? null : n })}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: value.effort && n <= value.effort ? (n >= 8 ? C.danger : n >= 6 ? C.warn : C.neon) : C.graphite,
              }}>
              <Text style={{ color: value.effort && n <= value.effort ? C.bg : C.muted, fontWeight: '900' }}>{n}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {gear.length ? (
        <View style={{ gap: S.sm }}>
          <Label>{value.type === 'ride' ? 'Bike' : 'Tênis'}</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
            <Chip label="Nenhum" active={!value.gear_id} onPress={() => set({ gear_id: null })} />
            {gear.map((g) => (
              <Chip key={g.id} label={g.name} active={value.gear_id === g.id} onPress={() => set({ gear_id: g.id })} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={{ gap: S.sm }}>
        <Label>Foto</Label>
        {value.photo_uri ? (
          <View>
            <Image source={{ uri: value.photo_uri }} style={{ width: '100%', height: 220, borderRadius: R.md }} contentFit="cover" />
            <Pressable onPress={() => set({ photo_uri: null })} style={{ position: 'absolute', top: 8, right: 8, backgroundColor: C.bg, borderRadius: 99, padding: 6 }}>
              <Icon name="xmark" size={16} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={async () => {
              const uri = await pickPhoto();
              if (uri) set({ photo_uri: uri });
            }}
            style={{ height: 90, borderRadius: R.md, borderWidth: 1, borderStyle: 'dashed', borderColor: C.gray, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Icon name="photo.badge.plus" size={26} color={C.neon} />
            <Text style={{ color: C.muted, fontWeight: '700' }}>Adicionar foto</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

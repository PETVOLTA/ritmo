import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Card, Chip, Empty, Field, Icon, ProgressBar, Row } from '@/components/ui';
import { deleteGear, listGear, saveGear } from '@/lib/db';
import { C, F, S } from '@/lib/theme';
import type { Gear } from '@/lib/types';
import { useData } from '@/lib/useData';

type Draft = { id?: number; name: string; kind: Gear['kind']; start_km: string; limit_km: string; retired: boolean; is_default: boolean };
const EMPTY: Draft = { name: '', kind: 'shoe', start_km: '0', limit_km: '700', retired: false, is_default: true };

export default function GearScreen() {
  const gear = useData(listGear);
  const [draft, setDraft] = useState<Draft | null>(null);

  const save = () => {
    if (!draft || !draft.name.trim()) return;
    saveGear({
      id: draft.id,
      name: draft.name.trim(),
      kind: draft.kind,
      start_km: Number(draft.start_km.replace(',', '.')) || 0,
      limit_km: Number(draft.limit_km.replace(',', '.')) || (draft.kind === 'shoe' ? 700 : 10000),
      retired: draft.retired ? 1 : 0,
      is_default: draft.is_default ? 1 : 0,
    });
    setDraft(null);
  };

  if (draft) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.lg }}>
        <Row style={{ gap: S.sm }}>
          <Chip label="Tênis" icon="shoeprints.fill" active={draft.kind === 'shoe'} onPress={() => setDraft({ ...draft, kind: 'shoe', limit_km: '700' })} />
          <Chip label="Bike" icon="bicycle" active={draft.kind === 'bike'} onPress={() => setDraft({ ...draft, kind: 'bike', limit_km: '10000' })} />
        </Row>
        <Field label="Nome" placeholder="Ex.: Olympikus Corre 5" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} />
        <Row style={{ gap: S.sm }}>
          <View style={{ flex: 1 }}>
            <Field label="Km que já tinha" keyboardType="decimal-pad" value={draft.start_km} onChangeText={(start_km) => setDraft({ ...draft, start_km })} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Avisar com (km)" keyboardType="decimal-pad" value={draft.limit_km} onChangeText={(limit_km) => setDraft({ ...draft, limit_km })} />
          </View>
        </Row>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ color: C.white, fontWeight: '700' }}>Usar por padrão nos treinos</Text>
            <Switch value={draft.is_default} onValueChange={(is_default) => setDraft({ ...draft, is_default })} trackColor={{ true: C.neon, false: C.graphite }} />
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ color: C.white, fontWeight: '700' }}>Aposentado</Text>
            <Switch value={draft.retired} onValueChange={(retired) => setDraft({ ...draft, retired })} trackColor={{ true: C.neon, false: C.graphite }} />
          </Row>
        </Card>
        <Button title="Salvar" icon="checkmark" onPress={save} />
        {draft.id ? (
          <Button
            title="Excluir"
            variant="danger"
            onPress={() =>
              Alert.alert('Excluir equipamento?', undefined, [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Excluir',
                  style: 'destructive',
                  onPress: () => {
                    deleteGear(draft.id!);
                    setDraft(null);
                  },
                },
              ])
            }
          />
        ) : null}
        <Button title="Cancelar" variant="ghost" onPress={() => setDraft(null)} />
      </ScrollView>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      {gear.length === 0 ? (
        <Empty icon="shoeprints.fill" title="Nenhum equipamento" text="Cadastre seu tênis para acompanhar quantos km ele já rodou." />
      ) : (
        gear.map((g) => {
          const f = g.used_km / g.limit_km;
          return (
            <Pressable
              key={g.id}
              onPress={() =>
                setDraft({
                  id: g.id,
                  name: g.name,
                  kind: g.kind,
                  start_km: String(g.start_km),
                  limit_km: String(g.limit_km),
                  retired: !!g.retired,
                  is_default: !!g.is_default,
                })
              }>
              <Card style={{ opacity: g.retired ? 0.5 : 1 }}>
                <Row style={{ gap: S.sm }}>
                  <Icon name={g.kind === 'bike' ? 'bicycle' : 'shoeprints.fill'} color={C.neon} />
                  <Text style={[F.h2, { color: C.white, flex: 1 }]}>{g.name}</Text>
                  {g.is_default ? <Text style={{ color: C.neon, fontWeight: '800', fontSize: 12 }}>PADRÃO</Text> : null}
                </Row>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={[F.num, { color: C.white }]}>{Math.round(g.used_km)} km</Text>
                  <Text style={{ color: f >= 1 ? C.danger : C.muted, fontWeight: '700' }}>
                    {f >= 1 ? 'Hora de trocar!' : `de ${g.limit_km} km`}
                  </Text>
                </Row>
                <ProgressBar value={f} color={f >= 1 ? C.danger : f > 0.85 ? C.warn : C.neon} />
              </Card>
            </Pressable>
          );
        })
      )}
      <Button title="Adicionar equipamento" icon="plus" onPress={() => setDraft({ ...EMPTY })} />
    </ScrollView>
  );
}

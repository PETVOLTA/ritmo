// Treinos no Amazfit: ligar o relógio com o código e mandar os treinos montados para a página do FLOWRITMO no relógio.
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Card, Field, Icon, Label, ListItem, Row } from '@/components/ui';
import { desligarAmazfit, enviarTreinosAmazfit, ligarAmazfit } from '@/lib/amazfit';
import { kvGet } from '@/lib/db';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';
import type { Workout } from '@/lib/workout-plan';

const PASSOS = [
  'No relógio, comece uma Corrida (ou outro treino) e passe as páginas até a do FLOWRITMO.',
  'Toque em Meus treinos. Vai aparecer um código de 6 números.',
  'Digite o código aqui embaixo.',
];

export default function Amazfit() {
  const ligado = useData(() => kvGet<boolean>('amazfitLigado', false));
  const total = useData(() => kvGet<Workout[]>('workouts', []).length);
  const [codigo, setCodigo] = useState('');
  const [busy, setBusy] = useState(false);
  const rodar = async (f: () => Promise<void>, ok?: [string, string]) => {
    if (busy) return;
    setBusy(true);
    try {
      await f();
      if (ok) Alert.alert(...ok);
    } catch (e) {
      Alert.alert('Não deu certo', String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  if (ligado) {
    return (
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.md, paddingBottom: 60 }}>
        <Card style={{ gap: S.sm }}>
          <Row style={{ gap: S.sm }}>
            <Icon name="checkmark.circle.fill" size={24} color={C.neon} />
            <Text style={[F.h2, { color: C.white }]}>Relógio ligado</Text>
          </Row>
          <Text style={[F.body, { color: C.muted }]}>
            {total ? `${total === 1 ? 'Seu treino montado aparece' : `Seus ${total} treinos montados aparecem`} no relógio, em Meus treinos. ` : ''}
            Mudou alguma coisa aqui? Abra Meus treinos no relógio com o celular por perto e ele se atualiza.
          </Text>
        </Card>
        <ListItem icon="list.bullet" title="Montar ou editar treinos" subtitle="Tiros, HYROX com as suas estações, cargas e distâncias" onPress={() => router.push('/treinos')} />
        <ListItem icon="arrow.triangle.2.circlepath" title={busy ? 'Enviando…' : 'Enviar treinos agora'} onPress={() => void rodar(enviarTreinosAmazfit, ['Treinos enviados', 'Abra Meus treinos no relógio, com o celular por perto.'])} />
        <Card>
          <Text style={[F.body, { color: C.muted }]}>
            Para o treino e o tempo de cada etapa chegarem aqui, deixe também o Amazfit conectado em Perfil → Conectar Amazfit.
          </Text>
        </Card>
        <Button
          title="Desligar relógio"
          variant="ghost"
          onPress={() =>
            Alert.alert('Desligar o relógio?', 'Os treinos montados saem do relógio. Os treinos já feitos continuam no app.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Desligar', style: 'destructive', onPress: () => void rodar(desligarAmazfit) },
            ])
          }
        />
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.md, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={[F.body, { color: C.muted }]}>Os treinos que você monta aqui aparecem no Amazfit, e o tempo de cada etapa volta para o app.</Text>
      <Card style={{ gap: S.md }}>
        {PASSOS.map((p, i) => (
          <Row key={p} style={{ gap: S.md, alignItems: 'flex-start' }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.neon, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.bg, fontWeight: '800' }}>{i + 1}</Text>
            </View>
            <Text style={[F.body, { color: C.white, flex: 1 }]}>{p}</Text>
          </Row>
        ))}
      </Card>
      <Field
        label="Código do relógio"
        value={codigo}
        onChangeText={(t) => {
          const n = t.replace(/\D/g, '').slice(0, 6);
          setCodigo(n.length > 3 ? `${n.slice(0, 3)} ${n.slice(3)}` : n);
        }}
        placeholder="000 000"
        keyboardType="number-pad"
        maxLength={7}
        style={{ fontSize: 34, textAlign: 'center', letterSpacing: 4 }}
      />
      <Button title={busy ? 'Ligando…' : 'Ligar relógio'} disabled={busy || codigo.length < 7} onPress={() => void rodar(() => ligarAmazfit(codigo), ['Relógio ligado!', 'Em alguns segundos os seus treinos aparecem nele.'])} />
      <Label>Funciona no Balance 2 e em outros Amazfit com Zepp OS 3.6 ou mais novo</Label>
    </ScrollView>
  );
}

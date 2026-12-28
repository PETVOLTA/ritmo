// Treino recebido por link (do personal ou de um amigo): confere antes de entrar no app.
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Opcao } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button, Card, Field, Icon, Row } from '@/components/ui';
import { DIAS, fmtKg, getSemana, ORDEM_DIAS, tituloFicha } from '@/lib/academia';
import { textoMov, tituloFormato } from '@/lib/cross-plan';
import { acharCodigo, type FichaPlano, type Plano } from '@/lib/plano-link';
import { emitDataChange, kvSet } from '@/lib/db';
import { buscarPlano, importarPlano } from '@/lib/planos';
import { C, F, S } from '@/lib/theme';
import { distText, flatten, KIND_COLOR, paceText, totals } from '@/lib/workouts';

function Linha({ f }: { f: FichaPlano }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Pressable onPress={() => setAberto((v) => !v)} style={{ borderBottomWidth: 1, borderBottomColor: C.graphite, paddingVertical: 13, gap: 8 }}>
      <Row style={{ gap: 10 }}>
        <Text style={{ color: C.muted, fontWeight: '700', width: 74, fontSize: 14 }}>{f.dia == null ? 'Sem dia' : DIAS[f.dia]}</Text>
        <Text style={{ color: C.white, fontWeight: '700', flex: 1, fontSize: 15 }}>{tituloFicha(f.ficha)}</Text>
        <Text style={{ color: C.muted, fontSize: 13 }}>{f.ficha.items.length} exerc.</Text>
        <Icon name={aberto ? 'chevron.up' : 'chevron.down'} size={12} color={C.muted} />
      </Row>
      {aberto
        ? f.ficha.items.map((i) => (
            <Text key={i.id} style={{ color: C.muted, fontSize: 13, marginLeft: 84 }}>
              {i.name} · {i.sets}×{i.reps}
              {i.kg ? ` · ${fmtKg(i.kg)} kg` : ''}
            </Text>
          ))
        : null}
    </Pressable>
  );
}

export default function Importar() {
  const insets = useSafeAreaInsets();
  const { c } = useLocalSearchParams<{ c?: string }>();
  const inicial = acharCodigo(c ?? '');
  const [texto, setTexto] = useState('');
  const [plano, setPlano] = useState<Plano | null>(null);
  const [buscando, setBuscando] = useState(!!inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [usar, setUsar] = useState(true);

  const buscar = useCallback(async (codigo: string) => {
    try {
      const p = await buscarPlano(codigo);
      if (p) setPlano(p);
      else setErro('Não achei esse treino. Confira o código ou peça um link novo.');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBuscando(false);
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (inicial) void buscar(inicial);
  }, [inicial, buscar]);

  const procurar = () => {
    const cod = acharCodigo(texto);
    if (!cod) return setErro('Cole o link que você recebeu ou digite o código de 10 letras e números.');
    setErro(null);
    setBuscando(true);
    void buscar(cod);
  };
  const temSemana = getSemana().some(Boolean);
  const importar = () => {
    if (!plano) return;
    importarPlano(plano, usar);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
    const corrida = plano.tipo === 'corrida';
    if (plano.tipo === 'cross') {
      kvSet('academiaAba', 'cross');
      emitDataChange();
      setTimeout(() => {
        router.navigate('/(tabs)/academia');
        Alert.alert('WOD importado', 'Está em Meus WODs, na Academia.');
      }, 400);
      return;
    }
    setTimeout(() => {
      router.navigate(corrida ? '/(tabs)/record' : '/(tabs)/academia');
      Alert.alert('Treino importado', corrida ? (usar ? 'Já está escolhido na página Gravar.' : 'Está guardado em Treinos guiados.') : usar ? 'Sua semana já está montada.' : 'As fichas estão em "Sem dia definido", na Academia.');
    }, 400);
  };

  const corrida = plano?.corrida ?? null;
  const ordenadas = plano ? [...plano.fichas].sort((a, b) => (a.dia == null ? 9 : ORDEM_DIAS.indexOf(a.dia)) - (b.dia == null ? 9 : ORDEM_DIAS.indexOf(b.dia))) : [];
  const etapas = corrida ? flatten(corrida) : [];
  const wod = plano?.wod ?? null;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: 'Importar treino' }} />
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        {!plano ? (
          <>
            <Text style={{ color: C.muted, lineHeight: 21 }}>Seu personal montou o treino no FLOWRITMO e mandou o link? É só tocar no link. Se não abriu, cole ele aqui.</Text>
            <Field label="Link ou código" value={texto} onChangeText={setTexto} placeholder="Cole aqui" autoCapitalize="none" autoCorrect={false} returnKeyType="go" onSubmitEditing={procurar} />
            {erro ? <Text style={{ color: C.warn }}>{erro}</Text> : null}
            {buscando ? <ActivityIndicator color={C.neon} size="large" /> : <Button title="Buscar treino" onPress={procurar} disabled={!texto.trim()} />}
          </>
        ) : (
          <>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.neonDim, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="person.fill" size={22} color={C.neon} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[F.h2, { color: C.white }]}>{plano.de || 'Alguém'}</Text>
                <Text style={{ color: C.muted }}>enviou um treino pra você</Text>
              </View>
            </Card>
            <View style={{ gap: 2 }}>
              <Text style={[F.title, { color: C.white }]}>{plano.nome}</Text>
              <Text style={{ color: C.muted }}>{wod ? `${tituloFormato(wod)} · ${wod.nivel}` : corrida ? `${distText(totals(corrida).meters)} · ${etapas.length} etapas` : 'Confira antes de colocar na sua semana'}</Text>
            </View>
            <View>
              {ordenadas.map((f) => (
                <Linha key={f.ficha.id} f={f} />
              ))}
              {wod?.movs.map((m) => (
                <Text key={m.id} style={{ color: C.white, fontWeight: '700', paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.graphite }}>
                  {textoMov(m)}
                </Text>
              ))}
              {etapas.slice(0, 40).map((e, i) => (
                <Row key={i} style={{ gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: C.graphite }}>
                  <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: KIND_COLOR[e.kind] }} />
                  <Text style={{ color: C.white, fontWeight: '700', flex: 1, fontSize: 14 }}>{e.label}</Text>
                  <Text style={{ color: C.muted, fontSize: 13 }}>
                    {e.dist ? distText(e.dist) : e.dur ? `${Math.round(e.dur / 6) / 10} min`.replace('.', ',') : (e.amount ?? '')}
                    {e.pace ? ` · ${paceText(e.pace)}/km` : ''}
                  </Text>
                </Row>
              ))}
            </View>
            {wod ? null : (
              <>
            <Opcao
              titulo={corrida ? 'Usar na próxima corrida' : temSemana ? 'Substituir minha semana' : 'Montar minha semana'}
              sub={corrida ? 'Fica escolhido na página Gravar' : temSemana ? 'Suas fichas de hoje continuam guardadas' : 'Cada treino entra no seu dia'}
              ativo={usar}
              onPress={() => setUsar(true)}
            />
            <Opcao titulo="Só guardar, uso depois" sub={corrida ? 'Vai para Treinos guiados' : 'Ficam em "Sem dia definido"'} ativo={!usar} onPress={() => setUsar(false)} />
              </>
            )}
            {!corrida ? <Text style={{ color: C.muted, fontSize: 13, lineHeight: 19 }}>Ajuste as cargas para o seu nível. Na dúvida, fale com quem montou o treino.</Text> : null}
          </>
        )}
      </ScrollView>
      {plano ? (
        <View style={{ padding: S.md, paddingBottom: Math.max(insets.bottom, S.md) }}>
          <Button title="Importar" onPress={importar} />
        </View>
      ) : null}
    </View>
  );
}

// Montar ou editar um WOD: nome, formato, tempo, movimentos, nível. Começar, guardar ou mandar por link.
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colocarWod } from '@/components/cross';
import { Text, TextInput } from '@/components/Text';
import { Button, Chip, Field, Icon, Label, Row } from '@/components/ui';
import { buscarMov, deleteWod, FORMATOS_CROSS, getWod, listWods, mmss, nomeWod, novoMov, novoWod, saveWod, type FormatoCross, type Mov, type Wod } from '@/lib/cross';
import { planoCross } from '@/lib/plano-link';
import { enviarPlano, meuNome } from '@/lib/planos';
import { C, F, S } from '@/lib/theme';

function Passo({ label, texto, onMenos, onMais }: { label: string; texto: string; onMenos: () => void; onMais: () => void }) {
  const bt = (t: string, f: () => void) => (
    <Pressable
      hitSlop={6}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => null);
        f();
      }}
      accessibilityLabel={`${t === '−' ? 'Diminuir' : 'Aumentar'} ${label.toLowerCase()}`}
      style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: C.neon, fontSize: 24, fontWeight: '900' }}>{t}</Text>
    </Pressable>
  );
  return (
    <Row style={{ backgroundColor: C.card, borderRadius: 14, paddingLeft: 14 }}>
      <Text style={{ color: C.white, fontWeight: '700', flex: 1 }}>{label}</Text>
      {bt('−', onMenos)}
      <Text style={{ color: C.white, fontWeight: '900', fontSize: 16, minWidth: 66, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{texto}</Text>
      {bt('+', onMais)}
    </Row>
  );
}

const caixa = { backgroundColor: C.graphite, color: C.white, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, fontSize: 15, fontWeight: '700' as const };

function Movimento({ m, onChange, onRemove, onSubir }: { m: Mov; onChange: (m: Mov) => void; onRemove: () => void; onSubir: (() => void) | null }) {
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, gap: 8 }}>
      <Row style={{ gap: 10 }}>
        <Text style={{ color: C.white, fontWeight: '800', fontSize: 16, flex: 1 }}>{m.nome}</Text>
        {onSubir ? (
          <Pressable hitSlop={8} onPress={onSubir} accessibilityLabel={`Subir ${m.nome}`}>
            <Icon name="chevron.up" size={16} color={C.muted} />
          </Pressable>
        ) : null}
        <Pressable hitSlop={8} onPress={onRemove} accessibilityLabel={`Remover ${m.nome}`}>
          <Icon name="trash" size={16} color={C.muted} />
        </Pressable>
      </Row>
      <Row style={{ gap: 10 }}>
        <TextInput value={m.qtd} onChangeText={(qtd) => onChange({ ...m, qtd })} maxLength={20} placeholder="10, 200 m, 21-15-9" placeholderTextColor={C.muted} keyboardAppearance="dark" accessibilityLabel={`Quantidade de ${m.nome}`} style={[caixa, { flex: 1 }]} />
        <TextInput value={m.carga} onChangeText={(carga) => onChange({ ...m, carga })} maxLength={20} placeholder="Carga (43 kg)" placeholderTextColor={C.muted} keyboardAppearance="dark" accessibilityLabel={`Carga de ${m.nome}`} style={[caixa, { flex: 1 }]} />
      </Row>
    </View>
  );
}

function Escolher({ onPick, onClose }: { onPick: (nome: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const achados = buscarMov(q);
  const digitado = q.trim();
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 18, padding: 12, gap: 10, borderWidth: 1, borderColor: C.neon }}>
      <Row>
        <Text style={[F.h2, { color: C.white, flex: 1 }]}>Adicionar movimento</Text>
        <Pressable hitSlop={10} onPress={onClose} accessibilityLabel="Fechar lista">
          <Icon name="xmark.circle.fill" size={24} color={C.muted} />
        </Pressable>
      </Row>
      <TextInput value={q} onChangeText={setQ} maxLength={40} placeholder="Buscar ou digitar o nome" placeholderTextColor={C.muted} keyboardAppearance="dark" autoCorrect={false} style={{ backgroundColor: C.graphite, color: C.white, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {digitado && !achados.some((a) => a.toLowerCase() === digitado.toLowerCase()) ? <Chip label={`Usar "${digitado}"`} icon="plus" active onPress={() => onPick(digitado)} /> : null}
        {achados.map((a) => (
          <Chip key={a} label={a} onPress={() => onPick(a)} />
        ))}
      </View>
    </View>
  );
}

export default function EditarWod() {
  const insets = useSafeAreaInsets();
  const { id, formato, sessao } = useLocalSearchParams<{ id: string; formato?: string; sessao?: string }>();
  const [w, setW] = useState<Wod>(() => getWod(id) ?? novoWod(FORMATOS_CROSS.find((f) => f.key === formato)?.key ?? 'amrap'));
  const [original] = useState(() => JSON.stringify(w));
  const [escolhendo, setEscolhendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const salvo = listWods().some((x) => x.id === w.id);
  const mudou = JSON.stringify(w) !== original;
  const set = (p: Partial<Wod>) => setW((o) => ({ ...o, ...p }));
  const passo = (v: number, d: number, min: number, max: number) => Math.min(max, Math.max(min, v + d));
  const pronto = (): Wod => ({ ...w, nome: w.nome.trim(), movs: w.movs.map((m) => ({ ...m, qtd: m.qtd.trim(), carga: m.carga.trim() })) });

  const trocar = (f: FormatoCross) => {
    if (f === w.formato) return;
    const b = novoWod(f);
    set({ formato: f, minutos: b.minutos, rounds: b.rounds, cada: b.cada });
  };
  /** Só guarda sozinho o que a pessoa montou; cronômetro puro não enche a lista. */
  const guardar = (x: Wod) => {
    if (mudou && (x.nome || x.movs.length)) saveWod(x);
  };
  const comecar = () => {
    const x = pronto();
    if (!colocarWod(x)) return;
    guardar(x);
    if (sessao) router.back();
    else router.replace('/academia/cross');
  };
  const enviar = async () => {
    const x = pronto();
    setEnviando(true);
    try {
      guardar(x);
      await enviarPlano(planoCross(x, meuNome()));
    } catch (e) {
      Alert.alert('Não enviou', (e as Error).message);
    } finally {
      setEnviando(false);
    }
  };
  const apagar = () =>
    Alert.alert('Apagar este WOD?', 'Os treinos que você já fez continuam no histórico.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar',
        style: 'destructive',
        onPress: () => {
          deleteWod(w.id);
          router.back();
        },
      },
    ]);

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: id === 'novo' ? 'Montar WOD' : nomeWod(w) }} />
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
        <Field label="Nome (se quiser)" value={w.nome} onChangeText={(nome) => set({ nome })} placeholder="Ex.: WOD de segunda" maxLength={60} />
        <View style={{ gap: S.sm }}>
          <Label>Formato</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {FORMATOS_CROSS.map((f) => (
              <Chip key={f.key} label={f.label} active={w.formato === f.key} onPress={() => trocar(f.key)} />
            ))}
          </View>
          <Text style={{ color: C.muted, fontSize: 13 }}>
            {w.formato === 'tabata' && w.movs.length > 1 ? `Faz os ${w.rounds} rounds de um movimento e passa para o próximo.` : `${FORMATOS_CROSS.find((f) => f.key === w.formato)!.desc.replace(/^./, (l) => l.toUpperCase())}.`}
          </Text>
          {w.formato === 'fortime' ? (
            <>
              <Passo label="Rounds" texto={String(w.rounds)} onMenos={() => set({ rounds: passo(w.rounds, -1, 1, 50) })} onMais={() => set({ rounds: passo(w.rounds, 1, 1, 50) })} />
              <Passo label="Tempo limite" texto={w.minutos ? `${w.minutos} min` : 'sem'} onMenos={() => set({ minutos: passo(w.minutos, -1, 0, 120) })} onMais={() => set({ minutos: passo(w.minutos, 1, 0, 120) })} />
            </>
          ) : null}
          {w.formato === 'amrap' || w.formato === 'emom' ? (
            <Passo label="Duração" texto={`${w.minutos} min`} onMenos={() => set({ minutos: passo(w.minutos, -1, 1, 90) })} onMais={() => set({ minutos: passo(w.minutos, 1, 1, 90) })} />
          ) : null}
          {w.formato === 'emom' ? <Passo label="A cada" texto={mmss(w.cada)} onMenos={() => set({ cada: passo(w.cada, -15, 30, 300) })} onMais={() => set({ cada: passo(w.cada, 15, 30, 300) })} /> : null}
          {w.formato === 'tabata' ? (
            <>
              <Passo label="Rounds" texto={String(w.rounds)} onMenos={() => set({ rounds: passo(w.rounds, -1, 1, 30) })} onMais={() => set({ rounds: passo(w.rounds, 1, 1, 30) })} />
              <Passo label="Forte" texto={`${w.forte} s`} onMenos={() => set({ forte: passo(w.forte, -5, 5, 300) })} onMais={() => set({ forte: passo(w.forte, 5, 5, 300) })} />
              <Passo label="Leve" texto={`${w.leve} s`} onMenos={() => set({ leve: passo(w.leve, -5, 5, 300) })} onMais={() => set({ leve: passo(w.leve, 5, 5, 300) })} />
            </>
          ) : null}
        </View>

        <View style={{ gap: S.sm }}>
          <Label>Movimentos</Label>
          {w.movs.map((m, i) => (
            <Movimento
              key={m.id}
              m={m}
              onChange={(n) => set({ movs: w.movs.map((x) => (x.id === m.id ? n : x)) })}
              onRemove={() => set({ movs: w.movs.filter((x) => x.id !== m.id) })}
              onSubir={i ? () => set({ movs: w.movs.map((x, k) => (k === i - 1 ? m : k === i ? w.movs[i - 1] : x)) }) : null}
            />
          ))}
          {escolhendo ? (
            <Escolher
              onClose={() => setEscolhendo(false)}
              onPick={(nome) => {
                if (w.movs.length < 30) set({ movs: [...w.movs, novoMov(nome, w.formato === 'tabata' ? '' : '10')] });
                setEscolhendo(false);
              }}
            />
          ) : (
            <Button title="Adicionar movimento" icon="plus" variant="secondary" onPress={() => setEscolhendo(true)} />
          )}
        </View>

        <View style={{ gap: S.sm }}>
          <Label>Nível</Label>
          <Row style={{ gap: 8 }}>
            <Chip label="Rx" active={w.nivel === 'Rx'} onPress={() => set({ nivel: 'Rx' })} />
            <Chip label="Scaled (adaptado)" active={w.nivel === 'Scaled'} onPress={() => set({ nivel: 'Scaled' })} />
          </Row>
        </View>

        <View style={{ gap: S.sm }}>
          <Button title={enviando ? 'Criando o link…' : 'Enviar por link pra galera'} icon="paperplane.fill" variant="secondary" disabled={enviando || !w.movs.length} onPress={() => void enviar()} />
          {mudou ? (
            <Button
              title="Só guardar"
              variant="ghost"
              onPress={() => {
                saveWod(pronto());
                router.back();
              }}
            />
          ) : null}
          {salvo ? <Button title="Apagar WOD" variant="ghost" onPress={apagar} /> : null}
        </View>
      </ScrollView>
      <View style={{ padding: S.md, paddingBottom: Math.max(insets.bottom, S.md) }}>
        <Button title="Começar" icon="play.fill" onPress={comecar} />
      </View>
    </KeyboardAvoidingView>
  );
}

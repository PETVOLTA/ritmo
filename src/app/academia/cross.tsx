// Cross em andamento: o tempo do treino inteiro, com partes, e o cronômetro do WOD.
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, KeyboardAvoidingView, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colocarWod, Formatos, LinhaWod, NUM } from '@/components/cross';
import { Text, TextInput } from '@/components/Text';
import { Button, Empty, Icon, Label, ProgressBar, Row } from '@/components/ui';
import {
  addCross,
  avisosWod,
  caloriasCross,
  contaRounds,
  continuar,
  estadoWod,
  fecharParte,
  fimDoTreino,
  getCross,
  historicoCross,
  listClassicos,
  listWods,
  maisRound,
  melhorQue,
  melhorResultado,
  menosRound,
  mmss,
  mudarReps,
  novaParte,
  parteAtual,
  PARTES,
  pausar,
  placar,
  registro,
  resumoCross,
  setCross,
  tempoTotal,
  tempoWod,
  terminarWod,
  textoMov,
  textoPlacar,
  tituloFormato,
  tituloTreino,
  wodAcabou,
  type Parte,
  type SessaoCross,
  type Wod,
} from '@/lib/cross';
import { emitDataChange, getActivity, getProfile, insertActivity } from '@/lib/db';
import { saveToHealth, syncActivityHeartRate } from '@/lib/health';
import { syncActivity } from '@/lib/social';
import { C, F, S } from '@/lib/theme';
import { say } from '@/lib/voice';

const GOLD = '#FFC24D';
/** Fora da tela para o título não ser refeito a cada segundo */
const TITULO = { cross: { title: 'Cross' }, wod: { title: 'WOD' }, hoje: { title: 'Treino de hoje' } };
const hora = () => Date.now();
const vibra = (forte: boolean) =>
  void (forte ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)).catch(() => null);

/** Voz e vibração entre dois instantes do WOD (negativo = contagem para começar). */
function avisar(w: Wod, antes: number, agora: number) {
  if (agora <= antes) return;
  if (antes < 0) {
    const falta = Math.ceil(-agora);
    if (agora >= 0) {
      vibra(true);
      void say('Valendo!', 1.05);
    } else if (falta !== Math.ceil(-antes) && falta <= 3) {
      vibra(false);
      void say(String(falta), 1.1);
    }
    return;
  }
  const e = estadoWod(w, agora);
  for (const a of avisosWod(w, antes, agora)) {
    vibra(a === 'fim' || a === 'bloco');
    if (a === 'fim') void say('Tempo! WOD encerrado.', 1.02);
    else if (a === 'descanso') void say('Descansa.', 1.05);
    else if (a === 'minuto') void say('Último minuto!', 1.05);
    else if (a === 'bloco') void say(w.formato === 'tabata' ? 'Vai!' : `${e.bloco}. ${e.mov ? textoMov({ ...e.mov, carga: '' }) : 'Vai!'}`, 1.05);
    else void say(a, 1.1);
  }
}

/** Largura aproximada de cada letra na fonte dos números (em relação ao tamanho). */
const largura = (t: string) => [...t].reduce((a, c) => a + (/[:.\s·]/.test(c) ? 0.32 : 0.52), 0);
/** Número gigante que sempre cabe na tela. O tamanho sai da conta: pedir para o iPhone ajustar a cada segundo pesa demais. */
function Numero({ children, cor = C.white, tam = 128 }: { children: string; cor?: string; tam?: number }) {
  const { width } = useWindowDimensions();
  const fs = Math.floor(Math.min(tam, (width - 2 * S.md - 20) / largura(children)));
  return (
    <Text
      numberOfLines={1}
      style={{ fontFamily: NUM, color: cor, fontSize: fs, lineHeight: Math.ceil(fs * 1.06), textAlign: 'center', fontVariant: ['tabular-nums'], paddingHorizontal: 10 }}>
      {children}
    </Text>
  );
}

function RepsAMais({ valor, onChange }: { valor: number; onChange: (n: number) => void }) {
  return (
    <Row style={{ backgroundColor: C.card, borderRadius: 14, padding: 12, gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.white, fontWeight: '800' }}>Repetições a mais</Text>
        <Text style={{ color: C.muted, fontSize: 13 }}>As que você fez no round que não fechou</Text>
      </View>
      <TextInput
        defaultValue={valor ? String(valor) : ''}
        onChangeText={(t) => onChange(parseInt(t, 10) || 0)}
        placeholder="0"
        placeholderTextColor={C.muted}
        keyboardType="number-pad"
        keyboardAppearance="dark"
        selectTextOnFocus
        maxLength={4}
        accessibilityLabel="Repetições a mais"
        style={{ width: 76, backgroundColor: C.graphite, color: C.white, borderRadius: 10, paddingVertical: 10, fontSize: 20, fontWeight: '900', textAlign: 'center' }}
      />
    </Row>
  );
}

function BotaoGrande({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({ backgroundColor: C.neon, opacity: disabled ? 0.35 : pressed ? 0.8 : 1, borderRadius: 22, minHeight: 92, alignItems: 'center', justifyContent: 'center' })}>
      <Text style={{ color: C.bg, fontWeight: '900', fontSize: 26 }}>{title}</Text>
    </Pressable>
  );
}

export default function CrossAoVivo() {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const [s, setS] = useState<SessaoCross | null>(getCross);
  const [agora, setAgora] = useState(() => hora());
  const [escolhendo, setEscolhendo] = useState(false);
  const ref = useRef(s);
  const antes = useRef<{ ini: number; e: number } | null>(null);
  const tela = useRef('');
  const toque = useRef(0);

  const save = (n: SessaoCross) => {
    ref.current = n;
    setS(n);
    setAgora(hora());
    setCross(n);
  };
  // volta do editor de WOD com uma parte nova
  useFocusEffect(
    useCallback(() => {
      const x = getCross();
      ref.current = x;
      setS(x);
      setAgora(hora());
    }, []),
  );
  useEffect(() => {
    const id = setInterval(() => {
      const now = hora();
      const x = ref.current;
      if (!x) return;
      const p = parteAtual(x);
      const total = tempoTotal(x, now);
      const e = p?.wod ? tempoWod(p, total) : null;
      // confere 10 vezes por segundo, mas só redesenha quando algum número da tela muda
      const est = p?.wod && e != null ? (e < 0 ? Math.ceil(-e) : JSON.stringify(estadoWod(p.wod, e), ['grande', 'bloco', 'descanso', 'acabou'])) : '';
      const nova = `${Math.floor(total)}|${est}`;
      if (nova !== tela.current) {
        tela.current = nova;
        setAgora(now);
      }
      if (!p?.wod || e == null || p.parou != null) {
        antes.current = null;
        return;
      }
      const a = antes.current;
      antes.current = { ini: p.ini, e };
      if (a && a.ini === p.ini) avisar(p.wod, a.e, e);
    }, 100);
    return () => clearInterval(id);
  }, []);

  // a tela redesenha 10 vezes por segundo: histórico e lista de WODs são lidos do banco uma vez só
  const atual = s ? parteAtual(s) : null;
  const usaHist = escolhendo || (!!s && !!atual?.wod && wodAcabou(atual, tempoTotal(s, agora)));
  const hist = useMemo(() => (usaHist ? historicoCross() : []), [usaHist]);
  const wods = useMemo(() => (escolhendo ? [...listWods(), ...listClassicos()] : []), [escolhendo]);

  if (!s) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: S.md }}>
        <Stack.Screen options={TITULO.cross} />
        <Empty icon="timer" title="Nenhum treino em andamento" text="Na aba Academia, escolha Cross e toque em Começar treino." />
        <Button title="Voltar" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const t = tempoTotal(s, agora);
  const agoraT = () => tempoTotal(ref.current ?? s, hora());
  const p = parteAtual(s);
  const pausado = s.pausadoEm != null;
  const alternar = () => {
    vibra(false);
    save(pausado ? continuar(s, hora()) : pausar(s, hora()));
  };

  const descartar = () =>
    Alert.alert('Descartar treino?', 'Nada deste treino será salvo.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: () => {
          setCross(null);
          emitDataChange();
          router.back();
        },
      },
    ]);

  const finalizar = () => {
    const x = ref.current ?? s;
    const { t: total, end } = fimDoTreino(x, hora());
    const reg = registro(x, total);
    if (reg.total < 30 && !reg.partes.length) return descartar();
    const id = insertActivity(
      {
        type: 'workout',
        title: tituloTreino(reg),
        description: resumoCross(reg),
        start_ts: x.inicio,
        end_ts: end,
        distance: 0,
        moving_time: reg.total,
        elapsed_time: Math.round((end - x.inicio) / 1000),
        elev_gain: 0,
        max_speed: 0,
        calories: caloriasCross(reg, getProfile().weight),
        gear_id: null,
        effort: null,
        photo_uri: null,
        avg_hr: null,
        max_hr: null,
        manual: 0,
        preview: null,
        source: 'gps',
      },
      null,
    );
    setCross(null);
    addCross({ ...reg, activityId: id });
    void (async () => {
      await syncActivityHeartRate(id, x.inicio, end);
      const saved = getActivity(id);
      if (saved) await saveToHealth(saved);
      await syncActivity(id).catch(() => null);
    })();
    router.dismissAll();
    router.push(`/activity/${id}`);
  };
  const perguntarFim = () =>
    Alert.alert('Finalizar treino?', `Tempo total: ${mmss(agoraT())}`, [
      { text: 'Continuar treinando', style: 'cancel' },
      { text: 'Finalizar', onPress: finalizar },
    ]);

  const nova = () => {
    const abrir = (tipo: (typeof PARTES)[number]['key'], nome: string) => {
      vibra(false);
      save(novaParte(ref.current ?? s, agoraT(), tipo, nome));
    };
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'O que vem agora?', options: ['Cancelar', 'WOD', ...PARTES.map((x) => x.label)], cancelButtonIndex: 0, userInterfaceStyle: 'dark' },
      (i) => {
        if (i === 1) setEscolhendo(true);
        if (i < 2) return;
        const parte = PARTES[i - 2];
        if (parte.key !== 'forca' && parte.key !== 'livre') return abrir(parte.key, '');
        Alert.prompt(parte.label, 'Qual movimento? (se quiser)', [
          { text: 'Pular', style: 'cancel', onPress: () => abrir(parte.key, '') },
          { text: 'Começar', onPress: (n?: string) => abrir(parte.key, n?.trim() ? `${parte.label} · ${n.trim().slice(0, 40)}` : '') },
        ]);
      },
    );
  };

  const base = { padding: S.md, gap: S.md, paddingBottom: insets.bottom + 30 };

  // ---------- WOD valendo ----------
  if (p?.wod) {
    const w = p.wod;
    const e = tempoWod(p, t);
    const fim = wodAcabou(p, t);
    const est = estadoWod(w, e);
    const rounds = p.rounds?.length ?? 0;
    const ultima = w.formato === 'fortime' && rounds + 1 >= w.rounds;
    const marcar = (f: () => SessaoCross) => {
      if (hora() - toque.current < 900) return; // toque duplo não conta dois rounds
      toque.current = hora();
      vibra(true);
      save(f());
    };
    const parar = () =>
      Alert.alert('Parar o WOD?', undefined, [
        { text: 'Continuar', style: 'cancel' },
        {
          text: 'Parar',
          style: 'destructive',
          onPress: () => {
            const x = ref.current ?? s;
            const tt = agoraT();
            const atual = parteAtual(x)!;
            if (tempoWod(atual, tt) > 0) return save(terminarWod(x, tt));
            // ainda na contagem: volta como se não tivesse começado
            const sem = { ...x, partes: x.partes.slice(0, -1) };
            if (!x.soWod) return save(sem);
            setCross(null);
            emitDataChange();
            router.back();
          },
        },
      ]);
    const topo = (
      <>
        {s.soWod ? null : (
          <Row style={{ backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11, justifyContent: 'space-between' }}>
            <Text style={{ color: C.muted, fontWeight: '700' }}>Treino todo</Text>
            <Text style={{ color: C.white, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{mmss(t)}</Text>
          </Row>
        )}
        <Text style={{ color: C.neon, fontWeight: '800', textAlign: 'center' }}>{w.nome.trim() ? `${w.nome.trim()} · ${tituloFormato(w)}` : tituloFormato(w)}</Text>
      </>
    );

    if (fim) {
      const fechado = fecharParte(s, t);
      const r = placar(fechado.partes[fechado.partes.length - 1])!;
      const best = melhorResultado(hist, w);
      const recorde = !!best && melhorQue(w, r, best.placar);
      const temReps = w.formato === 'amrap' || (w.formato === 'fortime' && !r.completo);
      return (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
          <Stack.Screen options={TITULO.wod} />
          <ScrollView contentContainerStyle={base} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
            {topo}
            <Text style={[F.title, { color: C.white, textAlign: 'center' }]}>WOD encerrado</Text>
            <Numero cor={recorde ? GOLD : C.neon} tam={92}>
              {textoPlacar(w, r)}
            </Numero>
            {best ? (
              <Text style={{ color: recorde ? GOLD : C.muted, fontWeight: '800', textAlign: 'center' }}>
                {recorde ? `Seu melhor! Antes era ${textoPlacar(w, best.placar)}` : `Seu melhor: ${textoPlacar(w, best.placar)}`}
              </Text>
            ) : null}
            {temReps ? <RepsAMais key={p.ini} valor={r.reps} onChange={(n) => save(mudarReps(ref.current ?? s, n))} /> : null}
            {p.rounds && p.rounds.length > 1 ? (
              <View style={{ backgroundColor: C.card, borderRadius: 14, paddingHorizontal: 14 }}>
                {p.rounds.map((x, i) => (
                  <Row key={i} style={{ justifyContent: 'space-between', paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: C.graphite }}>
                    <Text style={{ color: C.muted, fontWeight: '700' }}>Round {i + 1}</Text>
                    <Text style={{ color: C.white, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{mmss(x - (i ? p.rounds![i - 1] : 0))}</Text>
                  </Row>
                ))}
              </View>
            ) : null}
            {s.soWod ? <Button title="Salvar treino" icon="checkmark" onPress={finalizar} /> : null}
            <Button
              title={s.soWod ? 'Continuar treinando' : 'Voltar para o treino'}
              icon={s.soWod ? undefined : 'arrow.right'}
              variant={s.soWod ? 'secondary' : 'primary'}
              onPress={() => save({ ...fecharParte(ref.current ?? s, agoraT()), soWod: false })}
            />
            {w.formato === 'fortime' && p.rounds?.length && r.completo ? <Button title="Marquei sem querer, voltar" variant="ghost" onPress={() => save(menosRound(ref.current ?? s))} /> : null}
            {s.soWod ? <Button title="Descartar" variant="ghost" onPress={descartar} /> : null}
          </ScrollView>
        </KeyboardAvoidingView>
      );
    }

    const contagem = e < 0;
    const legenda = contagem
      ? 'prepara…'
      : pausado
        ? 'pausado'
        : w.formato === 'fortime'
          ? w.minutos
            ? `limite ${w.minutos} min`
            : 'tempo'
          : w.formato === 'amrap'
            ? 'faltando'
            : `${est.descanso ? 'descanso' : w.formato === 'tabata' ? 'forte' : 'bloco'} · ${est.bloco} de ${est.blocos}`;
    return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <Stack.Screen options={TITULO.wod} />
        <ScrollView contentContainerStyle={{ ...base, paddingBottom: S.md }}>
          {topo}
          <View style={{ gap: 2 }}>
            <Numero cor={contagem || pausado ? GOLD : est.descanso ? '#5C9EFF' : C.white} tam={contaRounds(w) ? 116 : 150}>
              {contagem ? String(Math.ceil(-e)) : est.desce && est.grande < 60 && w.formato === 'tabata' ? String(est.grande) : mmss(est.grande)}
            </Numero>
            <Text style={{ color: C.muted, fontWeight: '700', textAlign: 'center', fontSize: 16 }}>{legenda}</Text>
          </View>
          {w.formato === 'emom' || w.formato === 'tabata' ? <ProgressBar value={(est.bloco - (contagem ? 1 : 0)) / est.blocos} /> : null}
          {contaRounds(w) ? (
            <Row style={{ justifyContent: 'center', alignItems: 'baseline', gap: 8 }}>
              <Text style={{ color: C.white, fontSize: 40, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{w.formato === 'fortime' ? `${rounds}/${w.rounds}` : rounds}</Text>
              <Text style={{ color: C.muted, fontWeight: '700', fontSize: 16 }}>{rounds === 1 && w.formato === 'amrap' ? 'round' : 'rounds'}</Text>
            </Row>
          ) : null}
          <View style={{ gap: 8 }}>
            {w.movs.map((m) => {
              const vez = !contagem && est.mov?.id === m.id;
              return (
                <Row key={m.id} style={{ backgroundColor: C.card, borderRadius: 14, padding: 14, gap: 10, borderWidth: 1.5, borderColor: vez ? C.neon : C.card }}>
                  {m.qtd ? <Text style={{ color: C.neon, fontWeight: '900', fontSize: 16, minWidth: 40 }}>{m.qtd}</Text> : null}
                  <Text style={{ color: C.white, fontWeight: '800', fontSize: 16, flex: 1 }}>{m.nome}</Text>
                  {m.carga ? <Text style={{ color: C.muted, fontWeight: '700' }}>{m.carga}</Text> : null}
                </Row>
              );
            })}
          </View>
        </ScrollView>
        <View style={{ padding: S.md, gap: 10, paddingBottom: Math.max(insets.bottom, S.md) }}>
          {w.formato === 'amrap' || w.formato === 'fortime' ? (
            <BotaoGrande
              title={contaRounds(w) && !ultima ? '+1 ROUND' : 'TERMINEI'}
              disabled={contagem || pausado}
              onPress={() => marcar(() => (contaRounds(w) ? maisRound(ref.current ?? s, agoraT()) : terminarWod(ref.current ?? s, agoraT())))}
            />
          ) : null}
          <Row style={{ gap: 10 }}>
            <Button title={pausado ? 'Continuar' : 'Pausar'} variant="secondary" style={{ flex: 1 }} onPress={alternar} />
            {rounds ? <Button title="− 1" variant="ghost" style={{ flex: 1 }} onPress={() => save(menosRound(ref.current ?? s))} /> : null}
            <Button title="Parar" variant="ghost" style={{ flex: 1 }} onPress={parar} />
          </Row>
        </View>
      </View>
    );
  }

  // ---------- treino todo ----------
  const escolher = (w: Wod) => {
    if (colocarWod(w)) {
      const x = getCross();
      if (x) save(x);
      setEscolhendo(false);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={TITULO.hoje} />
      <ScrollView contentContainerStyle={base} keyboardShouldPersistTaps="handled">
        <View>
          <Numero cor={pausado ? GOLD : C.white}>{mmss(t)}</Numero>
          <Text style={{ color: C.muted, fontWeight: '700', textAlign: 'center', fontSize: 16 }}>{pausado ? 'pausado' : 'tempo total'}</Text>
        </View>

        {escolhendo ? (
          <View style={{ gap: S.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Label>Qual WOD?</Label>
              <Pressable hitSlop={10} onPress={() => setEscolhendo(false)}>
                <Text style={{ color: C.muted, fontWeight: '800' }}>Cancelar</Text>
              </Pressable>
            </Row>
            <Formatos onPress={(formato) => router.push({ pathname: '/academia/wod/[id]', params: { id: 'novo', formato, sessao: '1' } })} />
            {wods.map((w) => (
              <LinhaWod key={w.id} w={w} hist={hist} onFazer={() => escolher(w)} />
            ))}
          </View>
        ) : (
          <View style={{ gap: S.sm }}>
            {s.partes.length ? <Label>Partes</Label> : <Text style={{ color: C.muted, textAlign: 'center', lineHeight: 20 }}>O tempo já está contando. Se quiser, marque cada parte: aquecimento, força, WOD…</Text>}
            {s.partes.map((x, i) => (
              <LinhaParte key={i} p={x} t={t} />
            ))}
            <Row style={{ gap: 10 }}>
              <Button title="Começar WOD" icon="timer" variant="secondary" style={{ flex: 1 }} disabled={pausado} onPress={() => setEscolhendo(true)} />
              <Button title="Nova parte" icon="plus" variant="secondary" style={{ flex: 1 }} disabled={pausado} onPress={nova} />
            </Row>
          </View>
        )}

        {escolhendo ? null : (
          <View style={{ gap: S.sm, marginTop: S.sm }}>
            <Button title="Finalizar treino" icon="flag.checkered" onPress={perguntarFim} />
            <Button title={pausado ? 'Continuar' : 'Pausar tudo'} variant="secondary" onPress={alternar} />
            <Button title="Descartar" variant="ghost" onPress={descartar} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function LinhaParte({ p, t }: { p: Parte; t: number }) {
  const agora = p.fim == null;
  const r = p.wod ? placar(p) : null;
  return (
    <Row style={{ backgroundColor: C.card, borderRadius: 14, padding: 14, gap: 10, borderWidth: 1.5, borderColor: agora ? C.neon : C.card }}>
      {agora ? <Icon name="play.fill" size={12} color={C.neon} /> : <Icon name="checkmark" size={13} color={C.muted} />}
      <Text style={{ color: C.white, fontWeight: '800', fontSize: 16, flex: 1 }} numberOfLines={1}>
        {p.nome}
      </Text>
      <Text style={{ color: agora ? C.neon : r ? GOLD : C.muted, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{p.wod && r ? textoPlacar(p.wod, r) : mmss((p.fim ?? t) - p.ini)}</Text>
    </Row>
  );
}

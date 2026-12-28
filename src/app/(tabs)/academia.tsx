// Aba Academia: a semana de segunda a domingo, treino de hoje em destaque, recordes de carga e treino em andamento.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActionSheetIOS, AppState, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { comecarFicha } from '@/components/academia';
import { AbaCross, CrossEmAndamento } from '@/components/cross';
import { Text } from '@/components/Text';
import { Button, Icon, Label, Row } from '@/components/ui';
import {
  apelidoFicha,
  DIAS,
  espalhar,
  fmtKg,
  getSemana,
  getSessao,
  historico,
  listFichas,
  minutosEstimados,
  modeloABC,
  recordes,
  saveFichas,
  seriesFeitas,
  seriesTotal,
  setDia,
  setSemana,
  tituloFicha,
  verSemana,
  type DiaDaSemana,
  type Ficha,
} from '@/lib/academia';
import { emitDataChange, kvGet, kvSet } from '@/lib/db';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

const GOLD = '#FFC24D';
const plural = (n: number) => `${n} exercício${n === 1 ? '' : 's'}`;

/** Dia livre: criar um treino novo ou usar uma ficha que já existe. */
function escolherTreino(dia: number, fichas: Ficha[]) {
  if (!fichas.length) return router.push({ pathname: '/academia/ficha/[id]', params: { id: 'novo', dia: String(dia) } });
  const opcoes = fichas.slice(0, 8);
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title: DIAS[dia],
      message: 'O que você treina nesse dia?',
      options: ['Cancelar', 'Criar treino novo', ...opcoes.map((f) => `${tituloFicha(f)}${apelidoFicha(f) ? ` (${apelidoFicha(f)})` : ''}`)],
      cancelButtonIndex: 0,
      userInterfaceStyle: 'dark',
    },
    (i) => {
      if (i === 1) router.push({ pathname: '/academia/ficha/[id]', params: { id: 'novo', dia: String(dia) } });
      if (i > 1) setDia(dia, opcoes[i - 2].id);
    },
  );
}

function Dia({ d, fichas, ocupado }: { d: DiaDaSemana; fichas: Ficha[]; ocupado: boolean }) {
  const f = d.ficha;
  const abrir = () => (f ? router.push(`/academia/ficha/${f.id}`) : escolherTreino(d.dia, fichas));

  if (d.hoje && f)
    return (
      <View style={{ backgroundColor: C.card, borderRadius: 20, padding: 16, gap: 12, borderWidth: 2, borderColor: C.neon }}>
        <Pressable onPress={abrir} accessibilityHint="Abre a ficha para ver ou editar">
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ color: C.neon, fontWeight: '800', fontSize: 14 }}>{DIAS[d.dia]} · hoje</Text>
            {d.status === 'feito' ? (
              <Row style={{ gap: 5 }}>
                <Icon name="checkmark.circle.fill" size={16} color={C.neon} />
                <Text style={{ color: C.neon, fontWeight: '800', fontSize: 14 }}>Feito</Text>
              </Row>
            ) : (
              <Icon name="chevron.right" size={14} color={C.gray} />
            )}
          </Row>
          <Text style={[F.title, { color: C.white }]}>{tituloFicha(f)}</Text>
          <Text style={{ color: C.muted, fontWeight: '600' }}>
            {apelidoFicha(f) ? `${apelidoFicha(f)} · ` : ''}
            {plural(f.items.length)} · ~{minutosEstimados(f)} min
          </Text>
        </Pressable>
        {ocupado ? null : (
          <Button
            title={d.status === 'feito' ? 'Fazer de novo' : f.items.length ? 'Começar' : 'Adicionar exercícios'}
            icon={f.items.length ? 'play.fill' : 'plus'}
            variant={d.status === 'feito' ? 'secondary' : 'primary'}
            onPress={() => comecarFicha(f)}
          />
        )}
      </View>
    );

  const faltou = d.status === 'faltou';
  return (
    <Pressable
      onPress={abrir}
      style={({ pressed }) => ({
        minHeight: 62,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: pressed ? C.graphite : f ? C.card : 'transparent',
        borderWidth: d.hoje ? 2 : 1,
        borderColor: d.hoje ? C.neon : f ? C.card : C.graphite,
      })}>
      <Text style={{ width: 70, color: d.hoje ? C.neon : C.muted, fontWeight: '700', fontSize: 15 }}>{DIAS[d.dia]}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: f ? C.white : C.muted, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>
          {f ? tituloFicha(f) : 'Descanso'}
        </Text>
        {f ? (
          <Text style={{ color: faltou ? C.warn : C.muted, fontWeight: '600', fontSize: 13 }} numberOfLines={1}>
            {faltou ? 'Ficou para trás' : `${apelidoFicha(f) ? `${apelidoFicha(f)} · ` : ''}${plural(f.items.length)}`}
          </Text>
        ) : null}
      </View>
      {d.status === 'feito' ? (
        <Icon name="checkmark.circle.fill" size={22} color={C.neon} />
      ) : faltou && f && !ocupado ? (
        <Pressable
          onPress={() => comecarFicha(f)}
          hitSlop={8}
          accessibilityLabel={`Fazer hoje o treino de ${DIAS[d.dia].toLowerCase()}`}
          style={{ borderRadius: 99, borderWidth: 1.5, borderColor: C.warn, paddingHorizontal: 12, paddingVertical: 7 }}>
          <Text style={{ color: C.warn, fontWeight: '800', fontSize: 13 }}>Fazer hoje</Text>
        </Pressable>
      ) : (
        <Icon name={f ? 'chevron.right' : 'plus'} size={f ? 14 : 18} color={C.gray} />
      )}
    </Pressable>
  );
}

export default function Academia() {
  const insets = useSafeAreaInsets();
  const fichas = useData(listFichas);
  const hist = useData(historico);
  const sessao = useData(getSessao);
  const semana = useData(getSemana);
  const aba = useData(() => kvGet<'musculacao' | 'cross'>('academiaAba', 'musculacao'));
  // relê a data ao abrir a aba ou voltar para o app: o "hoje" muda à meia-noite
  const [agora, setAgora] = useState(() => Date.now());
  useFocusEffect(useCallback(() => setAgora(Date.now()), []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setAgora(Date.now()));
    return () => sub.remove();
  }, []);

  const dias = verSemana(semana, fichas, hist, agora);
  const montada = semana.some((d) => d && fichas.some((f) => f.id === d.ficha));
  const soltas = fichas.filter((f) => !semana.some((d) => d?.ficha === f.id));
  const prs = recordes(hist).slice(0, 6);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="never"
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ padding: S.md, paddingTop: insets.top + S.md, gap: S.md, paddingBottom: 140 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={[F.title, { color: C.white, fontSize: 30 }]}>Academia</Text>
        <Pressable
          onPress={() => router.push('/importar')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1.5, borderColor: C.neon, borderRadius: 99, paddingHorizontal: 14, height: 40 }}>
          <Icon name="square.and.arrow.down" size={16} color={C.neon} />
          <Text style={{ color: C.neon, fontWeight: '800', fontSize: 14 }}>Importar</Text>
        </Pressable>
      </Row>

      <View style={{ flexDirection: 'row', backgroundColor: C.card, borderRadius: 14, padding: 4 }}>
        {(['musculacao', 'cross'] as const).map((k) => (
          <Pressable
            key={k}
            onPress={() => {
              kvSet('academiaAba', k);
              emitDataChange();
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: aba === k }}
            style={{ flex: 1, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: aba === k ? C.neon : 'transparent' }}>
            <Text style={{ color: aba === k ? C.bg : C.muted, fontWeight: '800', fontSize: 15 }}>{k === 'cross' ? 'Cross' : 'Musculação'}</Text>
          </Pressable>
        ))}
      </View>

      {aba === 'cross' ? <AbaCross /> : <CrossEmAndamento />}

      {sessao ? (
        <Pressable
          onPress={() => router.push('/academia/treino')}
          style={{ backgroundColor: '#2A2108', borderColor: GOLD, borderWidth: 1, borderRadius: 18, padding: 16, gap: 6 }}>
          <Text style={{ color: GOLD, fontWeight: '900', letterSpacing: 0.5 }}>Treino em andamento</Text>
          <Text style={[F.h2, { color: C.white }]}>{sessao.fichaName}</Text>
          <Text style={{ color: C.muted, fontWeight: '600' }}>
            {seriesFeitas(sessao)} de {seriesTotal(sessao)} séries · toque para continuar
          </Text>
        </Pressable>
      ) : null}

      {aba === 'cross' ? null : (
        <>
      {!montada ? (
        <View style={{ backgroundColor: C.neonDim, borderRadius: 18, padding: 16, gap: 12 }}>
          <View style={{ gap: 3 }}>
            <Text style={[F.h2, { color: C.white }]}>{fichas.length ? 'Sua academia agora é por dia da semana' : 'Monte sua semana'}</Text>
            <Text style={{ color: C.white, opacity: 0.8, lineHeight: 20 }}>
              {fichas.length
                ? 'Suas fichas continuam aqui. O app pode espalhar nos dias para você, e dá para trocar tudo depois.'
                : 'Toque em um dia para criar o treino, ou comece com um modelo pronto de segunda, quarta e sexta.'}
            </Text>
          </View>
          <Button
            title={fichas.length ? 'Organizar para mim' : 'Usar o modelo pronto'}
            icon="calendar"
            onPress={() => {
              const base = fichas.length ? fichas : modeloABC();
              if (!fichas.length) saveFichas(base);
              setSemana(espalhar(base));
            }}
          />
        </View>
      ) : null}

      <View style={{ gap: 8 }}>
        {dias.map((d) => (
          <Dia key={d.dia} d={d} fichas={fichas} ocupado={!!sessao} />
        ))}
      </View>

      {soltas.length ? (
        <View style={{ gap: S.sm }}>
          <Label>Sem dia definido</Label>
          {soltas.map((f) => (
            <Pressable
              key={f.id}
              onPress={() => router.push(`/academia/ficha/${f.id}`)}
              style={({ pressed }) => ({ backgroundColor: pressed ? C.graphite : C.card, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 })}>
              <View style={{ flex: 1 }}>
                <Text style={[F.h2, { color: C.white }]} numberOfLines={1}>
                  {tituloFicha(f)}
                </Text>
                <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600' }}>
                  {apelidoFicha(f) ? `${apelidoFicha(f)} · ` : ''}
                  {plural(f.items.length)}
                </Text>
              </View>
              <Pressable hitSlop={10} onPress={() => comecarFicha(f)} accessibilityLabel={`Começar ${tituloFicha(f)}`}>
                <Icon name="play.circle.fill" size={32} color={C.neon} />
              </Pressable>
            </Pressable>
          ))}
        </View>
      ) : null}

      {prs.length ? (
        <View style={{ gap: S.sm }}>
          <Label>Recordes de carga</Label>
          <View style={{ backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 14 }}>
            {prs.map((p, i) => (
              <View
                key={p.name}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingVertical: 12,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: C.graphite,
                }}>
                <Text style={{ color: C.white, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={{ color: GOLD, fontWeight: '900' }}>
                  {fmtKg(p.kg)} kg <Text style={{ color: C.muted, fontWeight: '600' }}>× {p.reps}</Text>
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <Pressable onPress={() => router.push('/academia/enviar')} style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name="paperplane.fill" size={20} color={C.neon} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.white, fontWeight: '800', fontSize: 15 }}>Enviar treino para alguém</Text>
          <Text style={{ color: C.muted, fontSize: 13 }}>É personal? Monte aqui e mande para o aluno pelo WhatsApp</Text>
        </View>
        <Icon name="chevron.right" size={14} color={C.gray} />
      </Pressable>
        </>
      )}
    </ScrollView>
  );
}

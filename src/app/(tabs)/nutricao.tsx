// Nutrição: o dia da pessoa — calorias, macros, água e refeições.
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Anel, Aviso, COR, Fontes, MACROS } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button, Card, Icon, ProgressBar, Row } from '@/components/ui';
import { activitiesBetween } from '@/lib/db';
import { kcal } from '@/lib/metabolismo';
import { bloqueio, diaDe, gr, litros, metaDoDia, mudarDia, REFEICOES, somar } from '@/lib/nutricao';
import { aguaDoDia, getCorpo, getNutri, itensDoDia, metaAgua, somarAgua } from '@/lib/nutricao-db';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const nomeDia = (dia: string, hoje: string) => {
  if (dia === hoje) return 'Hoje';
  if (dia === mudarDia(hoje, -1)) return 'Ontem';
  const [y, m, d] = dia.split('-').map(Number);
  return `${SEM[new Date(y, m - 1, d).getDay()]}, ${d}/${m}`;
};

export default function Nutricao() {
  const insets = useSafeAreaInsets();
  const [hoje, setHoje] = useState(() => diaDe());
  const [dia, setDia] = useState(hoje);
  // virou o dia com o app aberto: volta para "hoje" sozinho
  useFocusEffect(
    useCallback(() => {
      const agora = diaDe();
      if (agora !== hoje) {
        setHoje(agora);
        setDia(agora);
      }
    }, [hoje]),
  );
  const d = useData(() => {
    const [y, m, dd] = dia.split('-').map(Number);
    const ini = new Date(y, m - 1, dd).getTime();
    const cfg = getNutri();
    const corpo = getCorpo();
    return {
      cfg,
      menor: bloqueio(corpo, 'manter') === 'menor',
      meta: metaDoDia(corpo, cfg),
      itens: itensDoDia(dia),
      agua: aguaDoDia(dia),
      metaAgua: metaAgua(),
      treino: activitiesBetween(ini, new Date(y, m - 1, dd + 1).getTime()).reduce((s, a) => s + (a.calories ?? 0), 0),
    };
  }, [dia]);
  const total = somar(d.itens);
  const copos = 10;
  const cheios = Math.min(copos, Math.floor((d.agua / d.metaAgua) * copos + 0.001));
  const seta = (n: number, icone: string, nome: string) => (
    <Pressable onPress={() => setDia(mudarDia(dia, n))} disabled={n > 0 && dia >= hoje} hitSlop={8} accessibilityLabel={nome} style={{ padding: 8, opacity: n > 0 && dia >= hoje ? 0.25 : 1 }}>
      <Icon name={icone} size={16} color={C.white} />
    </Pressable>
  );

  return (
    <ScrollView contentInsetAdjustmentBehavior="never" style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, paddingTop: insets.top + S.md, gap: 12, paddingBottom: 140 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={[F.title, { color: C.white, fontSize: 30 }]}>Nutrição</Text>
        <Row style={{ borderWidth: 1, borderColor: C.graphite, borderRadius: 999, paddingHorizontal: 4 }}>
          {seta(-1, 'chevron.left', 'Dia anterior')}
          <Text style={{ color: C.white, fontWeight: '700', minWidth: 58, textAlign: 'center' }} onPress={() => setDia(hoje)}>
            {nomeDia(dia, hoje)}
          </Text>
          {seta(1, 'chevron.right', 'Próximo dia')}
        </Row>
      </Row>

      {!d.cfg.pronto ? (
        <Card style={{ gap: S.md, padding: S.lg }}>
          <Text style={[F.title, { color: C.white }]}>Qual é o seu objetivo?</Text>
          <Text style={{ color: C.muted, lineHeight: 20 }}>Emagrecer, manter, ganhar massa ou render mais nos treinos. O app calcula suas calorias e macros com os dados do seu perfil, e você pode mudar tudo.</Text>
          <Button title="Definir meu objetivo" onPress={() => router.push('/nutricao/nivel')} />
        </Card>
      ) : null}

      <Pressable onPress={() => router.push(d.cfg.pronto ? '/nutricao/metas' : '/nutricao/nivel')} accessibilityLabel="Minhas metas">
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <Anel tamanho={136} grossura={13} partes={[{ v: d.meta ? Math.min(1, total.kcal / d.meta.kcal) : 0, cor: C.neon }]}>
            <Text style={{ color: C.white, fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{kcal(total.kcal)}</Text>
            <Text style={{ color: C.muted, fontSize: 12 }}>{d.meta ? `de ${kcal(d.meta.kcal)} kcal` : 'kcal'}</Text>
          </Anel>
          <View style={{ flex: 1, gap: 12 }}>
            {MACROS.map(({ k, nome, cor }) => (
              <View key={k} style={{ gap: 5 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text style={{ color: C.white, fontSize: 13, fontWeight: '700' }}>{nome}</Text>
                  <Text style={{ color: C.muted, fontSize: 13 }}>
                    <Text style={{ color: cor, fontWeight: '800' }}>{gr(Math.round(total[k]))}</Text>
                    {d.meta ? ` / ${d.meta[k]} g` : ' g'}
                  </Text>
                </Row>
                <ProgressBar value={d.meta ? total[k] / Math.max(1, d.meta[k]) : 0} color={cor} />
              </View>
            ))}
          </View>
        </Card>
      </Pressable>

      {d.treino > 0 ? (
        <Row style={{ gap: 8, paddingHorizontal: 4 }}>
          <Icon name="flame.fill" size={14} color={C.warn} />
          <Text style={{ color: C.muted, fontSize: 13, flex: 1 }}>
            {dia === hoje ? 'Treino de hoje' : 'Treino do dia'}: {kcal(d.treino)} kcal.{d.meta && !d.cfg.manual ? ' Já entra na sua meta.' : ''}
          </Text>
        </Row>
      ) : null}

      <Card style={{ gap: 12 }}>
        <Row style={{ gap: 8 }}>
          <Icon name="drop.fill" size={18} color={COR.agua} />
          <Text style={[F.h2, { color: C.white }]}>Água</Text>
          <Text style={{ color: C.muted, fontSize: 13, flex: 1 }}>
            {litros(d.agua)} de {litros(d.metaAgua)}
          </Text>
          {d.agua > 0 ? (
            <Pressable onPress={() => somarAgua(dia, -250)} hitSlop={10} accessibilityLabel="Tirar 250 ml" style={{ paddingHorizontal: 8 }}>
              <Icon name="minus" size={16} color={C.muted} />
            </Pressable>
          ) : null}
          <Pressable
            hitSlop={10}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              somarAgua(dia, 250);
            }}>
            <Text style={{ color: COR.agua, fontWeight: '800' }}>+ 250 ml</Text>
          </Pressable>
        </Row>
        <Row style={{ gap: 5 }}>
          {Array.from({ length: copos }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 22, borderRadius: 7, backgroundColor: i < cheios ? COR.agua : C.graphite }} />
          ))}
        </Row>
      </Card>

      {REFEICOES.map((r) => {
        const its = d.itens.filter((i) => i.refeicao === r.key);
        const t = somar(its);
        const adicionar = () => router.push({ pathname: '/nutricao/adicionar', params: { refeicao: r.key, dia } });
        return (
          <Pressable key={r.key} onPress={its.length ? () => router.push({ pathname: '/nutricao/refeicao', params: { refeicao: r.key, dia } }) : adicionar}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon name={r.icone} size={18} color={C.muted} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[F.h2, { color: C.white }]}>{r.nome}</Text>
                <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={1}>
                  {its.length ? its.map((i) => i.nome.replace(/ \(.*/, '')).join(', ') : 'Toque no + para adicionar'}
                </Text>
              </View>
              <Text style={{ color: C.white, fontWeight: '700' }}>{its.length ? `${kcal(t.kcal)} kcal` : '–'}</Text>
              <Pressable onPress={adicionar} hitSlop={8} accessibilityLabel={`Adicionar em ${r.nome}`} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.neonDim, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="plus" size={17} color={C.neon} />
              </Pressable>
            </Card>
          </Pressable>
        );
      })}

      <Aviso>{d.menor ? 'Para menores de 18 anos o app só registra a alimentação, sem meta de calorias.' : null}</Aviso>
      <Fontes />
    </ScrollView>
  );
}

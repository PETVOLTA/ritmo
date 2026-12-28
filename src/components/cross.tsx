// Cross: aba da Academia, começar treino/WOD e o resultado na atividade.
import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, Icon, Label, Row, Stat } from '@/components/ui';
import {
  comecarWod,
  FORMATOS_CROSS,
  getCross,
  historicoCross,
  listClassicos,
  listWods,
  melhorResultado,
  mmss,
  nomeWod,
  novaSessao,
  parteAtual,
  setCross,
  tempoTotal,
  textoMov,
  textoPlacar,
  tituloFormato,
  wodAcabou,
  type FormatoCross,
  type RegistroCross,
  type Wod,
} from '@/lib/cross';
import { emitDataChange } from '@/lib/db';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

const GOLD = '#FFC24D';
export const NUM = 'BarlowCondensed_900Black_Italic';

/** Começa a contar o treino inteiro (ou volta para o que já está rodando). */
export function comecarTreino() {
  if (!getCross()) {
    setCross(novaSessao(Date.now(), false));
    emitDataChange();
  }
  router.push('/academia/cross');
}

/** Começa um WOD: sozinho, ou como mais uma parte do treino que já está rodando. Devolve false se já tem um WOD valendo. */
export function colocarWod(w: Wod): boolean {
  const now = Date.now();
  const s = getCross();
  if (s) {
    const p = parteAtual(s);
    if (p?.wod && !wodAcabou(p, tempoTotal(s, now))) {
      Alert.alert('Já tem um WOD valendo', `Termine ou pare "${p.nome}" antes de começar outro.`);
      return false;
    }
    if (s.pausadoEm != null) {
      Alert.alert('Treino pausado', 'Toque em Continuar no treino antes de começar o WOD.');
      return false;
    }
  }
  setCross(comecarWod(s ? { ...s, soWod: false } : novaSessao(now, true), s ? tempoTotal(s, now) : 0, w));
  emitDataChange();
  return true;
}
export function fazerWod(w: Wod) {
  if (colocarWod(w) || getCross()) router.push('/academia/cross');
}
const criar = (formato: FormatoCross) => router.push({ pathname: '/academia/wod/[id]', params: { id: 'novo', formato } });

export function LinhaWod({ w, hist, onFazer, onAbrir }: { w: Wod; hist: RegistroCross[]; onFazer: () => void; onAbrir?: () => void }) {
  const best = melhorResultado(hist, w);
  return (
    <Pressable
      onPress={onAbrir ?? onFazer}
      accessibilityHint={onAbrir ? 'Abre o WOD para ver ou editar' : undefined}
      style={({ pressed }) => ({ backgroundColor: pressed ? C.graphite : C.card, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[F.h2, { color: C.white }]} numberOfLines={1}>
          {nomeWod(w)}
        </Text>
        <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600' }} numberOfLines={2}>
          {[w.nome.trim() ? tituloFormato(w) : '', w.movs.map((m) => m.nome).join(', ')].filter(Boolean).join(' · ') || 'Só o cronômetro'}
        </Text>
        {best ? (
          <Text style={{ color: GOLD, fontWeight: '800', fontSize: 13 }}>Melhor: {textoPlacar(w, best.placar)}</Text>
        ) : null}
      </View>
      <Pressable onPress={onFazer} hitSlop={8} accessibilityLabel={`Fazer ${nomeWod(w)}`} style={{ backgroundColor: C.neon, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 9 }}>
        <Text style={{ color: C.bg, fontWeight: '800', fontSize: 14 }}>Fazer</Text>
      </Pressable>
    </Pressable>
  );
}

export function Formatos({ onPress }: { onPress: (f: FormatoCross) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {FORMATOS_CROSS.map((f) => (
        <Pressable
          key={f.key}
          onPress={() => onPress(f.key)}
          style={({ pressed }) => ({ flexBasis: '46%', flexGrow: 1, backgroundColor: pressed ? C.graphite : C.card, borderRadius: 16, padding: 14, gap: 3 })}>
          <Text style={{ color: C.neon, fontWeight: '800', fontSize: 18 }}>{f.label}</Text>
          <Text style={{ color: C.muted, fontSize: 13 }}>{f.desc}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function CrossEmAndamento() {
  const s = useData(getCross);
  if (!s) return null;
  const p = parteAtual(s);
  return (
    <Pressable onPress={() => router.push('/academia/cross')} style={{ backgroundColor: '#2A2108', borderColor: GOLD, borderWidth: 1, borderRadius: 18, padding: 16, gap: 4 }}>
      <Text style={{ color: GOLD, fontWeight: '900' }}>Cross em andamento</Text>
      <Text style={[F.h2, { color: C.white }]}>{p?.nome ?? 'Treino de hoje'}</Text>
      <Text style={{ color: C.muted, fontWeight: '600' }}>{s.pausadoEm != null ? 'Pausado · toque para continuar' : 'Toque para continuar'}</Text>
    </Pressable>
  );
}

export function AbaCross() {
  const meus = useData(listWods);
  const classicos = useData(listClassicos);
  const hist = useData(historicoCross);
  const rodando = useData(getCross);
  const abrir = (w: Wod) => router.push(`/academia/wod/${w.id}`);
  return (
    <>
      {rodando ? (
        <CrossEmAndamento />
      ) : (
        <Pressable
          onPress={comecarTreino}
          style={({ pressed }) => ({ backgroundColor: C.neon, opacity: pressed ? 0.85 : 1, borderRadius: 20, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12 })}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.bg, fontWeight: '900', fontSize: 20 }}>Começar treino</Text>
            <Text style={{ color: C.bg, fontWeight: '600', fontSize: 14, opacity: 0.8 }}>Conta o tempo todo: aquecimento, força e WOD</Text>
          </View>
          <Icon name="play.fill" size={26} color={C.bg} />
        </Pressable>
      )}

      <View style={{ gap: S.sm }}>
        <Label>Só o WOD</Label>
        <Formatos onPress={criar} />
      </View>

      <View style={{ gap: S.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Label>Meus WODs</Label>
          <Pressable hitSlop={10} onPress={() => criar('amrap')}>
            <Text style={{ color: C.neon, fontWeight: '800' }}>+ Criar WOD</Text>
          </Pressable>
        </Row>
        {meus.length ? (
          meus.map((w) => <LinhaWod key={w.id} w={w} hist={hist} onFazer={() => fazerWod(w)} onAbrir={() => abrir(w)} />)
        ) : (
          <Text style={{ color: C.muted, lineHeight: 20 }}>Monte o WOD do seu box uma vez e ele fica guardado aqui, com o seu melhor resultado.</Text>
        )}
      </View>

      {classicos.length ? (
        <View style={{ gap: S.sm }}>
          <Label>Clássicos</Label>
          {classicos.map((w) => (
            <LinhaWod key={w.id} w={w} hist={hist} onFazer={() => fazerWod(w)} onAbrir={() => abrir(w)} />
          ))}
        </View>
      ) : null}
    </>
  );
}

/** Resultado do Cross dentro da atividade. */
export function CrossResult({ r }: { r: RegistroCross }) {
  return (
    <Card style={{ gap: S.sm }}>
      <Label color={C.neon}>Cross</Label>
      {r.soWod ? null : <Stat label="Treino todo" value={mmss(r.total)} />}
      {r.partes.map((p, i) => (
        <View key={i} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.graphite, gap: 3 }}>
          <Row style={{ justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ color: C.white, fontWeight: '800', flex: 1 }}>{p.nome}</Text>
            <Text style={{ color: p.wod ? GOLD : C.muted, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{p.wod && p.placar ? textoPlacar(p.wod, p.placar) : mmss(p.seg)}</Text>
          </Row>
          {p.wod ? (
            <Text style={{ color: C.muted, fontWeight: '600', fontSize: 13 }}>
              {p.nome === tituloFormato(p.wod) ? '' : `${tituloFormato(p.wod)} · `}
              {p.wod.nivel}
            </Text>
          ) : null}
          {p.wod?.movs.map((m) => (
            <Text key={m.id} style={{ color: C.muted, fontWeight: '600', fontSize: 13 }}>
              {textoMov(m)}
            </Text>
          ))}
        </View>
      ))}
    </Card>
  );
}

// Peças dos cards de compartilhar (story/feed). Todas funcionam com fundo transparente (PNG recortado)
// ou escuro. Usadas em share/[id] (atividade) e share/treino/[id] (treino planejado).
import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { BRAND_FONT } from '@/components/Brand';
import type { Lap } from '@/lib/guided';
import { C } from '@/lib/theme';
import { KIND_COLOR, KIND_LABEL, distText, durText, paceText, type Block, type Step } from '@/lib/workout-plan';

export const GOLD = '#F2C14E';
export const GOLD_LIGHT = '#FAD678';

const shadow = { textShadowColor: 'rgba(0,0,0,0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 } as const;

export function Brand({ gold = false }: { gold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Image
        source={gold ? require('../../assets/images/wolf-gold.png') : require('../../assets/images/wolf-small.png')}
        style={{ width: 22, height: 21 }}
        contentFit="contain"
      />
      <Text style={{ fontFamily: BRAND_FONT, color: C.white, fontSize: 15, fontStyle: 'italic', ...shadow }}>
        FLOW<Text style={{ color: gold ? GOLD : C.neon }}>RITMO</Text>
      </Text>
    </View>
  );
}

export function Checker({ w, h }: { w: number; h: number }) {
  const size = 12;
  const cells = [];
  for (let y = 0; y < h / size; y++)
    for (let x = 0; x < w / size; x++) if ((x + y) % 2) cells.push(<Rect key={`${x}-${y}`} x={x * size} y={y * size} width={size} height={size} fill="#2A2C30" />);
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      {cells}
    </Svg>
  );
}

const fmtTime = (s: number) => {
  const t = Math.round(s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const r = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

/** Recorde pessoal: lobo dourado e o PR no meio, em dourado. */
export function PRCard({ label, time, meters, others, story }: { label: string; time: number; meters: number; others: string[]; story: boolean }) {
  const wolf = story ? 170 : 120;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: story ? 16 : 10, padding: 18 }}>
      <Image source={require('../../assets/images/wolf-gold.png')} style={{ width: wolf, height: wolf * 0.957 }} contentFit="contain" />
      <Text style={{ color: GOLD_LIGHT, fontSize: 12, fontWeight: '900', letterSpacing: 3, ...shadow }}>NOVO RECORDE PESSOAL</Text>
      <View style={{ alignItems: 'center' }}>
        <Text style={{ color: GOLD, fontSize: story ? 30 : 24, fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase', ...shadow }}>{label}</Text>
        <Text style={{ color: GOLD, fontSize: story ? 64 : 50, fontWeight: '900', fontVariant: ['tabular-nums'], letterSpacing: -1.5, ...shadow }}>{fmtTime(time)}</Text>
        <Text style={{ color: C.white, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'], ...shadow }}>{paceText(Math.round(time / (meters / 1000)))} /km</Text>
      </View>
      {others.length ? (
        <Text style={{ color: GOLD_LIGHT, fontSize: 11, fontWeight: '800', textAlign: 'center', ...shadow }}>Também bateu: {others.join(' · ')}</Text>
      ) : null}
      <Brand gold />
    </View>
  );
}

/** Melhores marcas deste treino (1 milha, 3 km, 5 km…), PR em dourado. */
export function EffortsCard({ title, efforts }: { title: string; efforts: { label: string; meters: number; time: number; pr: boolean }[] }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 22, gap: 12 }}>
      <Text style={{ color: C.neon, fontSize: 11, fontWeight: '900', letterSpacing: 1.5, ...shadow }}>MELHORES MARCAS</Text>
      <Text style={{ color: C.white, fontSize: 20, fontWeight: '900', ...shadow }} numberOfLines={2}>
        {title}
      </Text>
      <View style={{ gap: 8 }}>
        {efforts.map((e) => (
          <View key={e.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 22, alignItems: 'center' }}>
              {e.pr ? <Image source={require('../../assets/images/wolf-gold.png')} style={{ width: 20, height: 19 }} contentFit="contain" /> : null}
            </View>
            <Text style={{ flex: 1, color: e.pr ? GOLD : C.white, fontSize: 16, fontWeight: '800', ...shadow }}>{e.label}</Text>
            <Text style={{ color: e.pr ? GOLD : C.white, fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'], ...shadow }}>{fmtTime(e.time)}</Text>
            <Text style={{ width: 70, textAlign: 'right', color: e.pr ? GOLD_LIGHT : C.muted, fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'], ...shadow }}>
              {paceText(Math.round(e.time / (e.meters / 1000)))} /km
            </Text>
          </View>
        ))}
      </View>
      {efforts.some((e) => e.pr) ? (
        <Text style={{ color: GOLD_LIGHT, fontSize: 11, fontWeight: '800', ...shadow }}>Lobo dourado = recorde pessoal</Text>
      ) : null}
      <Brand gold={efforts.some((e) => e.pr)} />
    </View>
  );
}

/** Parciais (por km ou por etapa do treino guiado), barra maior = mais rápido. */
export function SplitsCard({
  title,
  subtitle,
  rows,
  max,
}: {
  title: string;
  subtitle: string;
  rows: { key: string; label: string; value: string; secs: number; color?: string }[];
  max: number;
}) {
  const shown = rows.slice(0, max);
  const vals = shown.map((r) => r.secs);
  const mx = Math.max(...vals);
  const mn = Math.min(...vals);
  return (
    <View style={{ flex: 1, padding: 22, gap: 12, justifyContent: 'center' }}>
      <Text style={{ color: C.neon, fontSize: 11, fontWeight: '900', letterSpacing: 1.5, ...shadow }}>{title}</Text>
      <Text style={{ color: C.white, fontSize: 26, fontWeight: '900', ...shadow }}>{subtitle}</Text>
      <View style={{ gap: 5 }}>
        {shown.map((r) => {
          const f = mx === mn ? 1 : 0.4 + 0.6 * ((mx - r.secs) / (mx - mn));
          return (
            <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ width: 34, color: C.white, opacity: 0.75, fontWeight: '800', fontSize: 11, ...shadow }} numberOfLines={1}>
                {r.label}
              </Text>
              <View style={{ flex: 1 }}>
                <View style={{ width: `${f * 100}%`, height: 16, borderRadius: 4, backgroundColor: r.color ?? (r.secs === mn ? C.neon : C.graphite) }} />
              </View>
              <Text style={{ width: 48, textAlign: 'right', color: C.white, fontWeight: '800', fontSize: 12, fontVariant: ['tabular-nums'], ...shadow }}>{r.value}</Text>
            </View>
          );
        })}
        {rows.length > shown.length ? <Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>+ {rows.length - shown.length}</Text> : null}
      </View>
      <Brand />
    </View>
  );
}

const amount = (s: Step) => (s.dist ? distText(s.dist) : durText(s.dur ?? 0));
const lapPace = (l: Lap) => {
  const km = (l.endDist - l.startDist) / 1000;
  return km > 0.02 ? Math.round(l.time / km) : null;
};

function StepLine({ s, done }: { s: Step; done?: number | null }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: KIND_COLOR[s.kind] }} />
      <Text style={{ color: C.white, fontSize: 15, fontWeight: '800', ...shadow }}>{KIND_LABEL[s.kind]}</Text>
      <Text style={{ flex: 1, color: C.white, opacity: 0.85, fontSize: 14, fontWeight: '700', ...shadow }}>
        {amount(s)}
        {s.pace ? ` · pace ${paceText(s.pace)}` : ''}
      </Text>
      {done ? <Text style={{ color: C.neon, fontSize: 13, fontWeight: '900', fontVariant: ['tabular-nums'], ...shadow }}>{paceText(done)}</Text> : null}
    </View>
  );
}

/** O treino em si: "Treino de tiros — Aquecimento 1 km pace 10:00 / 7× Tiro 400 m pace 3:30…". Com as etapas feitas, mostra o pace real. */
export function WorkoutCard({ name, blocks, laps, hideEnds }: { name: string; blocks: Block[]; laps?: Lap[] | null; hideEnds?: boolean }) {
  // pace real por tipo de etapa, na ordem em que aconteceu
  const queue: Record<string, Lap[]> = {};
  for (const l of laps || []) (queue[l.kind] ||= []).push(l);
  const take = (kind: string) => {
    const l = queue[kind]?.shift();
    return l ? lapPace(l) : null;
  };
  const shownBlocks = blocks.filter((b, i) => {
    if (!hideEnds || b.type !== 'step') return true;
    const edge = i === 0 || i === blocks.length - 1;
    return !(edge && (b.step.kind === 'warmup' || b.step.kind === 'cooldown'));
  });
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 22, gap: 14 }}>
      <View>
        <Text style={{ color: C.neon, fontSize: 11, fontWeight: '900', letterSpacing: 1.5, ...shadow }}>{laps?.length ? 'TREINO FEITO' : 'TREINO'}</Text>
        <Text style={{ color: C.white, fontSize: 26, fontWeight: '900', ...shadow }} numberOfLines={2}>
          {name}
        </Text>
      </View>
      <View style={{ gap: 10 }}>
        {blocks.map((b) => {
          if (!shownBlocks.includes(b)) {
            // etapa escondida: consome o pace real para não desalinhar as próximas
            if (b.type === 'step') take(b.step.kind);
            return null;
          }
          if (b.type === 'step') return <StepLine key={b.id} s={b.step} done={laps ? take(b.step.kind) : null} />;
          const reals: { kind: string; p: number | null }[] = [];
          for (let i = 0; i < b.times; i++)
            b.steps.forEach((s, j) => {
              const last = i === b.times - 1 && j === b.steps.length - 1;
              if (last && b.skipLastRest && s.kind === 'rest' && b.steps.length > 1) return;
              reals.push({ kind: s.kind, p: laps ? take(s.kind) : null });
            });
          const work = reals.filter((r) => r.kind === 'work' && r.p);
          return (
            <View key={b.id} style={{ borderLeftWidth: 3, borderLeftColor: C.neon, paddingLeft: 10, gap: 6 }}>
              <Text style={{ color: C.neon, fontSize: 18, fontWeight: '900', ...shadow }}>{b.times}×</Text>
              {b.steps.map((s) => (
                <StepLine key={s.id} s={s} />
              ))}
              {work.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {work.map((r, i) => (
                    <Text key={i} style={{ color: C.neon, fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'], ...shadow }}>
                      {i + 1}: {paceText(r.p)}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <Brand />
    </View>
  );
}

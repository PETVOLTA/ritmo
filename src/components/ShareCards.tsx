// Peças dos cards de compartilhar (story/feed). Todas funcionam com fundo transparente (PNG recortado)
// ou escuro. Usadas em share/[id] (atividade) e share/treino/[id] (treino planejado).
import { createContext, useContext, useState, type ReactNode } from 'react';
import type { ViewStyle } from 'react-native';
import { Defs, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { Image, Svg, Text, View } from '@/components/arte';
import { BRAND_FONT } from '@/components/Brand';
import { NeonRoute } from '@/components/NeonRoute';
import type { Lap } from '@/lib/guided';
import { C } from '@/lib/theme';
import { KIND_COLOR, KIND_LABEL, distText, durText, paceText, type Block, type Step } from '@/lib/workout-plan';

export const GOLD = '#F2C14E';
export const GOLD_LIGHT = '#FAD678';

const shadow = { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 } as const;

/** Força do "blur" (sombra esfumada) atrás do PNG recortado: deixa os números legíveis em fotos claras. */
export type HaloLevel = 0 | 0.35 | 0.6;

/** Sombra escura esfumada atrás do conteúdo (some nas bordas), só no PNG transparente. */
export function Halo({ strength, children, style }: { strength: number; children: ReactNode; style?: ViewStyle }) {
  const [sz, setSz] = useState({ w: 0, h: 0 });
  const pad = 70;
  return (
    <View style={style} onLayout={(e) => setSz({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {strength > 0 && sz.w > 0 ? (
        <Svg width={sz.w + pad * 2} height={sz.h + pad * 2} style={{ position: 'absolute', left: -pad, top: -pad }} pointerEvents="none">
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor="#000" stopOpacity={strength} />
              <Stop offset="0.55" stopColor="#000" stopOpacity={strength * 0.85} />
              <Stop offset="0.8" stopColor="#000" stopOpacity={strength * 0.4} />
              <Stop offset="1" stopColor="#000" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={sz.w + pad * 2} height={sz.h + pad * 2} fill="url(#halo)" />
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

/** Assinatura das artes: só o lobo, sem o nome (escolha da pessoa na tela de compartilhar). */
export const SoLobo = createContext(false);

export function Brand({ gold = false }: { gold?: boolean }) {
  const soLobo = useContext(SoLobo) && !gold;
  if (soLobo) return <Image source={require('../../assets/images/wolf.png')} style={{ width: 40, height: 38 }} contentFit="contain" />;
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
export function PRCard({ label, time, meters, others, story, halo = 0 }: { label: string; time: number; meters: number; others: string[]; story: boolean; halo?: number }) {
  const wolf = story ? 170 : 120;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 18 }}>
    <Halo strength={halo} style={{ alignItems: 'center', gap: story ? 16 : 10 }}>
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
    </Halo>
    </View>
  );
}

/** Melhores marcas deste treino (1 milha, 3 km, 5 km…), PR em dourado. */
export function EffortsCard({ title, efforts, halo = 0 }: { title: string; efforts: { label: string; meters: number; time: number; pr: boolean }[]; halo?: number }) {
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 22 }}>
    <Halo strength={halo} style={{ gap: 12 }}>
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
    </Halo>
    </View>
  );
}

/** Parciais estilo Strava: "Parciais por km", barra maior = km mais rápido, pace à direita. */
export function SplitsBlock({
  title,
  rows,
  max,
  width,
}: {
  title: string;
  rows: { key: string; label: string; value: string; secs: number; color?: string }[];
  max: number;
  width?: number;
}) {
  const shown = rows.slice(0, max);
  const vals = shown.map((r) => r.secs);
  const mx = Math.max(...vals);
  const mn = Math.min(...vals);
  return (
    <View style={{ gap: 8, width }}>
      <Text style={{ color: C.white, fontSize: 20, fontWeight: '900', ...shadow }}>{title}</Text>
      <View style={{ gap: 6 }}>
        {shown.map((r) => {
          const f = mx === mn ? 1 : 0.45 + 0.55 * ((mx - r.secs) / (mx - mn));
          return (
            <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ width: 24, color: C.white, fontWeight: '800', fontSize: 12, ...shadow }} numberOfLines={1}>
                {r.label}
              </Text>
              <View style={{ flex: 1 }}>
                <View style={{ width: `${f * 100}%`, height: 11, borderRadius: 6, backgroundColor: r.color ?? C.neon }} />
              </View>
              <Text style={{ width: 42, textAlign: 'right', color: C.white, fontWeight: '800', fontSize: 12, fontVariant: ['tabular-nums'], ...shadow }}>{r.value}</Text>
            </View>
          );
        })}
        {rows.length > shown.length ? <Text style={{ color: C.white, fontSize: 11, fontWeight: '700', ...shadow }}>+ {rows.length - shown.length}</Text> : null}
      </View>
      <View style={{ alignItems: 'center', marginTop: 4 }}>
        <Brand />
      </View>
    </View>
  );
}

export function SplitsCard({
  title,
  subtitle,
  rows,
  max,
  halo = 0,
}: {
  title: string;
  subtitle: string;
  rows: { key: string; label: string; value: string; secs: number; color?: string }[];
  max: number;
  halo?: number;
}) {
  return (
    <View style={{ flex: 1, padding: 26, justifyContent: 'center' }}>
      <Halo strength={halo} style={{ gap: 6 }}>
        <Text style={{ color: C.white, opacity: 0.9, fontSize: 12, fontWeight: '800', ...shadow }}>{subtitle}</Text>
        <SplitsBlock title={title} rows={rows} max={max} />
      </Halo>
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
export function WorkoutCard({ name, blocks, laps, hideEnds, halo = 0 }: { name: string; blocks: Block[]; laps?: Lap[] | null; hideEnds?: boolean; halo?: number }) {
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
    <View style={{ flex: 1, justifyContent: 'center', padding: 22 }}>
    <Halo strength={halo} style={{ gap: 14 }}>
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
    </Halo>
    </View>
  );
}

// ---------- Modelos novos (PNG recortado no estilo FLOWRITMO) ----------

export const NUM_FONT = 'BarlowCondensed_900Black_Italic';

export type ShareNumbers = {
  kind: string; // "Corrida", "Pedal"...
  time: string; // 24:20
  dist: string | null; // 5,14 (sem unidade); null quando não tem distância
  pace: string | null; // "4:44 /km" ou "28,4 km/h"
  paceLabel: string; // Pace | Velocidade
  paceShort: string | null; // 4:44 (sem unidade, para a coluna)
  hr?: string | null; // 156 BPM
  kcal?: string | null; // 736 KCAL
};

function Sep({ color = C.neon, h = 14 }: { color?: string; h?: number }) {
  return <View style={{ width: 2, height: h, backgroundColor: color, marginHorizontal: 8, opacity: 0.9 }} />;
}

/** J · Chão 3D: marca e tempo em cima, trajeto neon deitado no chão (sem mapa, só os números). */
export function ChaoCard({ n, coords, story, halo = 0, W }: { n: ShareNumbers; coords: [number, number][]; story: boolean; halo?: number; W: number }) {
  const routeH = story ? 230 : 160;
  // sem distância (academia, funcional…): batimento e calorias no lugar de km e pace
  const linha = [n.dist ? `${n.dist} KM` : n.hr, n.dist ? n.pace?.toUpperCase() : n.kcal].filter((x): x is string => !!x);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: story ? 26 : 14 }}>
      <Halo strength={halo} style={{ alignItems: 'center', gap: 2 }}>
        <Brand />
        <Text style={{ fontFamily: NUM_FONT, color: C.neon, fontSize: story ? 66 : 54, lineHeight: story ? 72 : 60, marginTop: 4, paddingHorizontal: 8, ...shadow }}>{n.time}</Text>
        {linha.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {linha.map((x, i) => (
              <View key={x} style={{ flexDirection: 'row', alignItems: 'center' }}>
                {i ? <Sep color={C.white} /> : null}
                <Text style={numSmall}>{x}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Halo>
      {coords.length > 1 ? <NeonRoute coords={coords} width={W - 8} height={routeH} strokeWidth={3.2} padding={12} tilt={58} /> : null}
    </View>
  );
}

const numSmall = { color: C.white, fontSize: 14, fontWeight: '900' as const, letterSpacing: 1, fontVariant: ['tabular-nums' as const], ...shadow };

/** D · Trajeto: percurso neon grande e três números embaixo. */
export function TrajetoCard({ n, coords, story, halo = 0, W }: { n: ShareNumbers; coords: [number, number][]; story: boolean; halo?: number; W: number }) {
  const cols: [string, string, string | null, boolean][] = [
    ...(n.dist ? ([['Distância', n.dist, 'km', false]] as [string, string, string | null, boolean][]) : []),
    ['Tempo', n.time, null, true],
    ...(n.paceShort ? ([[n.paceLabel, n.paceShort, null, false]] as [string, string, string | null, boolean][]) : []),
  ];
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: story ? 22 : 12 }}>
      <NeonRoute coords={coords} width={W * 0.8} height={story ? 250 : 170} strokeWidth={3.4} />
      <Halo strength={halo} style={{ alignItems: 'center', gap: 10 }}>
        <View style={{ flexDirection: 'row', gap: 22 }}>
          {cols.map(([l, v, u, hot]) => (
            <View key={l} style={{ alignItems: 'center' }}>
              <Text style={{ color: C.white, fontSize: 8, fontWeight: '900', letterSpacing: 1.5, textTransform: 'uppercase', ...shadow }}>{l}</Text>
              <Text style={{ fontFamily: NUM_FONT, color: hot ? C.neon : C.white, fontSize: 32, lineHeight: 36, paddingHorizontal: 4, ...shadow }}>
                {v}
                {u ? <Text style={{ fontSize: 15 }}> {u.toUpperCase()}</Text> : null}
              </Text>
            </View>
          ))}
        </View>
        <Brand />
      </Halo>
    </View>
  );
}

/** E · Número gigante: a distância vazada em neon. */
export function GiganteCard({ n, story, halo = 0, W }: { n: ShareNumbers; story: boolean; halo?: number; W: number }) {
  const big = n.dist ?? n.time;
  const unit = n.dist ? 'QUILÔMETROS' : 'DE TREINO';
  const fs = Math.min(story ? 140 : 118, (W - 24) / (big.length * 0.5));
  const h = fs * 0.92;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Halo strength={halo} style={{ alignItems: 'center' }}>
        <Text style={{ color: C.white, fontSize: 10, fontWeight: '900', letterSpacing: 4, marginBottom: 4, ...shadow }}>{n.kind.toUpperCase()}</Text>
        <Svg width={W - 10} height={h}>
          <SvgText
            x={(W - 10) / 2}
            y={h * 0.9}
            textAnchor="middle"
            fontFamily={NUM_FONT}
            fontSize={fs}
            fill="none"
            stroke={C.neon}
            strokeWidth={1.6}
            strokeLinejoin="round"
          >
            {big}
          </SvgText>
        </Svg>
        <Text style={{ fontFamily: NUM_FONT, color: C.white, fontSize: story ? 40 : 34, lineHeight: story ? 44 : 38, marginTop: -6, paddingHorizontal: 6, ...shadow }}>{unit}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
          {n.dist ? <Text style={{ ...numSmall, fontSize: 16, letterSpacing: 0 }}>{n.time}</Text> : null}
          {n.dist && n.pace ? <Sep /> : null}
          {n.pace && n.dist ? <Text style={{ ...numSmall, fontSize: 16, letterSpacing: 0 }}>{n.pace}</Text> : null}
        </View>
        <View style={{ marginTop: 16 }}>
          <Brand />
        </View>
      </Halo>
    </View>
  );
}

/** F · Número de peito: tempo no lugar do número de prova. */
export function PeitoCard({ n, W }: { n: ShareNumbers; W: number }) {
  const cw = W * 0.84;
  const hole = (pos: ViewStyle) => <View style={{ position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: '#26272B', ...pos }} />;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: cw,
          borderRadius: 10,
          backgroundColor: '#F4F5F6',
          overflow: 'hidden',
          transform: [{ rotate: '-4deg' }],
          shadowColor: '#000',
          shadowOpacity: 0.45,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
        }}
      >
        <View style={{ backgroundColor: C.neon, height: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Image source={require('../../assets/images/wolf-small.png')} style={{ width: 20, height: 19 }} contentFit="contain" tintColor="#0A0A0A" />
          <Text style={{ fontFamily: BRAND_FONT, color: '#0A0A0A', fontSize: 15, fontStyle: 'italic' }}>FLOWRITMO</Text>
        </View>
        <View style={{ alignItems: 'center', paddingTop: 6, paddingBottom: 14 }}>
          <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontFamily: NUM_FONT, color: '#0A0A0A', fontSize: 92, lineHeight: 98, paddingHorizontal: 18 }}>
            {n.time}
          </Text>
          {n.dist || n.pace ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: -2 }}>
              {n.dist ? <Text style={bibSmall}>{n.dist} KM</Text> : null}
              {n.dist && n.pace ? <Sep color="#A9ABB0" h={16} /> : null}
              {n.pace ? <Text style={bibSmall}>{n.pace.toUpperCase()}</Text> : null}
            </View>
          ) : null}
          <Text style={{ color: '#7A7D83', fontSize: 8, fontWeight: '900', letterSpacing: 3, marginTop: 8 }}>{`${n.kind} DA MATILHA`.toUpperCase()}</Text>
        </View>
        {hole({ top: 13, left: 10 })}
        {hole({ top: 13, right: 10 })}
        {hole({ bottom: 10, left: 10 })}
        {hole({ bottom: 10, right: 10 })}
      </View>
    </View>
  );
}

const bibSmall = { color: '#0A0A0A', fontSize: 14, fontWeight: '900' as const, letterSpacing: 0.5, fontVariant: ['tabular-nums' as const] };

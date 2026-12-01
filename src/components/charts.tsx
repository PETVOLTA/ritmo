// Gráficos leves em SVG (sem biblioteca extra).
import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Line, Path, Polyline, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { C } from '@/lib/theme';

type Pt = { x: number; y: number };

/** Desenha um trajeto [[lat,lon],...] centralizado na caixa, mantendo a proporção real. */
export function RouteSvg({
  coords,
  width,
  height,
  color = C.neon,
  strokeWidth = 4,
  padding = 8,
  showEnds = true,
}: {
  coords: [number, number][];
  width: number;
  height: number;
  color?: string;
  strokeWidth?: number;
  padding?: number;
  showEnds?: boolean;
}) {
  if (coords.length < 2) return <View style={{ width, height }} />;
  const latMid = coords.reduce((s, c) => s + c[0], 0) / coords.length;
  const k = Math.cos((latMid * Math.PI) / 180);
  const xs = coords.map((c) => c[1] * k);
  const ys = coords.map((c) => -c[0]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = maxX - minX || 1e-6;
  const h = maxY - minY || 1e-6;
  const scale = Math.min((width - 2 * padding) / w, (height - 2 * padding) / h);
  const ox = (width - w * scale) / 2;
  const oy = (height - h * scale) / 2;
  const pts = xs.map((x, i) => [ox + (x - minX) * scale, oy + (ys[i] - minY) * scale]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const s = pts[0];
  const e = pts[pts.length - 1];
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={color} strokeWidth={strokeWidth} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      {showEnds ? (
        <>
          <Rect x={s[0] - strokeWidth} y={s[1] - strokeWidth} width={strokeWidth * 2} height={strokeWidth * 2} rx={strokeWidth} fill={C.white} />
          <Rect x={e[0] - strokeWidth * 1.2} y={e[1] - strokeWidth * 1.2} width={strokeWidth * 2.4} height={strokeWidth * 2.4} rx={2} fill={color} stroke={C.bg} strokeWidth={1.5} />
        </>
      ) : null}
    </Svg>
  );
}

/** Gráfico de área com toque para ver o valor. */
export function AreaChart({
  data,
  height = 140,
  color = C.neon,
  invert = false,
  formatY,
  formatX = (x) => `${x.toFixed(1).replace('.', ',')} km`,
}: {
  data: Pt[];
  height?: number;
  color?: string;
  invert?: boolean; // pace: menor = melhor, então desenha invertido
  formatY: (y: number) => string;
  formatX?: (x: number) => string;
}) {
  const [width, setWidth] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  if (data.length < 2) return null;
  const xs = data.map((d) => d.x);
  const ys = data.map((d) => d.y);
  // corta extremos (percentis 3–97) para o ruído não achatar o gráfico
  const sorted = [...ys].sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.03)];
  const hi = sorted[Math.ceil(sorted.length * 0.97) - 1];
  const minX = xs[0];
  const maxX = xs[xs.length - 1] || 1;
  const pad = (hi - lo) * 0.1 || 1;
  const yMin = lo - pad;
  const yMax = hi + pad;
  const top = 18;
  const H = height - top;
  const px = (x: number) => ((x - minX) / (maxX - minX || 1)) * width;
  const py = (y: number) => {
    const c = Math.min(yMax, Math.max(yMin, y));
    const f = (c - yMin) / (yMax - yMin);
    return top + (invert ? f : 1 - f) * H;
  };
  const line = data.map((d) => `${px(d.x).toFixed(1)},${py(d.y).toFixed(1)}`).join(' ');
  const area = `M0,${height} L${data.map((d) => `${px(d.x).toFixed(1)},${py(d.y).toFixed(1)}`).join(' L')} L${width},${height} Z`;
  const avg = ys.reduce((s, y) => s + y, 0) / ys.length;
  const onTouch = (x: number) => {
    const target = minX + (x / width) * (maxX - minX);
    let best = 0;
    for (let i = 0; i < data.length; i++) if (Math.abs(data[i].x - target) < Math.abs(data[best].x - target)) best = i;
    setSel(best);
  };
  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => onTouch(e.nativeEvent.locationX)}
      onResponderMove={(e) => onTouch(e.nativeEvent.locationX)}
      onResponderRelease={() => setSel(null)}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.45} />
              <Stop offset="1" stopColor={color} stopOpacity={0.02} />
            </LinearGradient>
          </Defs>
          <Path d={area} fill="url(#g)" />
          <Polyline points={line} stroke={color} strokeWidth={2} fill="none" />
          <Line x1={0} x2={width} y1={py(avg)} y2={py(avg)} stroke={C.white} strokeOpacity={0.35} strokeDasharray="4 4" />
          <SvgText x={4} y={12} fill={C.muted} fontSize={11} fontWeight="700">
            {`média ${formatY(avg)}`}
          </SvgText>
          {sel != null ? (
            <>
              <Line x1={px(data[sel].x)} x2={px(data[sel].x)} y1={top} y2={height} stroke={C.white} strokeWidth={1} />
            </>
          ) : null}
        </Svg>
      ) : (
        <View style={{ height }} />
      )}
      {sel != null ? (
        <Text style={{ position: 'absolute', right: 4, top: 0, color: C.white, fontWeight: '800', fontSize: 12 }}>
          {formatX(data[sel].x)} · {formatY(data[sel].y)}
        </Text>
      ) : null}
    </View>
  );
}

/** Barras verticais simples (ex.: km por semana). */
export function Bars({
  values,
  labels,
  height = 140,
  highlightLast = true,
  format = (v) => v.toFixed(0),
}: {
  values: number[];
  labels: string[];
  height?: number;
  highlightLast?: boolean;
  format?: (v: number) => string;
}) {
  const [width, setWidth] = useState(0);
  const max = Math.max(1, ...values);
  const n = values.length;
  const gap = 6;
  const bw = width > 0 ? (width - gap * (n - 1)) / n : 0;
  const H = height - 32;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          {values.map((v, i) => {
            const h = Math.max(2, (v / max) * H);
            const x = i * (bw + gap);
            const hot = highlightLast && i === n - 1;
            return (
              <Rect key={i} x={x} y={16 + H - h} width={bw} height={h} rx={4} fill={hot ? C.neon : v > 0 ? C.gray : C.graphite} />
            );
          })}
          {values.map((v, i) =>
            v > 0 && (i === n - 1 || v === max) ? (
              <SvgText key={`v${i}`} x={i * (bw + gap) + bw / 2} y={12 + H - (v / max) * H} fill={C.white} fontSize={10} fontWeight="800" textAnchor="middle">
                {format(v)}
              </SvgText>
            ) : null,
          )}
          {labels.map((l, i) =>
            i % Math.ceil(n / 6) === 0 || i === n - 1 ? (
              <SvgText key={`l${i}`} x={i * (bw + gap) + bw / 2} y={height - 4} fill={C.muted} fontSize={10} fontWeight="700" textAnchor="middle">
                {l}
              </SvgText>
            ) : null,
          )}
        </Svg>
      ) : (
        <View style={{ height }} />
      )}
    </View>
  );
}

/** Barras horizontais das parciais por km. */
export function SplitBars({ items }: { items: { label: string; value: number; text: string; sub?: string }[] }) {
  const max = Math.max(...items.map((i) => i.value));
  const min = Math.min(...items.map((i) => i.value));
  return (
    <View style={{ gap: 6 }}>
      {items.map((it, i) => {
        // pace mais rápido = barra maior
        const f = max === min ? 1 : 0.35 + 0.65 * ((max - it.value) / (max - min));
        const best = it.value === min && items.length > 1;
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ width: 34, color: C.muted, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{it.label}</Text>
            <View style={{ flex: 1, height: 22, justifyContent: 'center' }}>
              <View style={{ width: `${f * 100}%`, height: 22, borderRadius: 6, backgroundColor: best ? C.neon : C.graphite }} />
              <Text style={{ position: 'absolute', left: 8, color: best ? C.bg : C.white, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                {it.text}
              </Text>
            </View>
            <Text style={{ width: 48, textAlign: 'right', color: C.muted, fontSize: 12, fontWeight: '700' }}>{it.sub ?? ''}</Text>
          </View>
        );
      })}
    </View>
  );
}

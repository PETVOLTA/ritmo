// Trajeto em neon (brilho verde em camadas + núcleo claro), usado em todos os cards de compartilhar.
import { Circle, Ellipse, G, Path } from 'react-native-svg';

import { Svg, View } from '@/components/arte';
import { pathD, routePoints } from '@/lib/route-art';
import { C } from '@/lib/theme';

export function NeonRoute({
  coords,
  width,
  height,
  strokeWidth = 4,
  padding,
  showEnds = true,
  tilt = 0,
  limpo = false,
}: {
  coords: [number, number][];
  width: number;
  height: number;
  strokeWidth?: number;
  padding?: number;
  showEnds?: boolean;
  /** graus de inclinação para trás (0 = de cima; ~58 = deitado no chão) */
  tilt?: number;
  /** linha sólida, sem brilho em volta (borda nítida) */
  limpo?: boolean;
}) {
  if (coords.length < 2) return <View style={{ width, height }} />;
  const sw = strokeWidth;
  const pts = routePoints(coords, width, height, padding ?? sw * 4, tilt);
  const d = pathD(pts);
  const s = pts[0];
  const e = pts[pts.length - 1];
  const glow = limpo
    ? []
    : [
    { w: sw * 7, o: 0.07 },
    { w: sw * 4.5, o: 0.12 },
    { w: sw * 2.6, o: 0.28 },
  ];
  const squash = tilt ? Math.max(0.35, Math.cos((tilt * Math.PI) / 180)) : 1;
  const dot = (p: [number, number], fill: string, r: number) =>
    tilt ? <Ellipse cx={p[0]} cy={p[1]} rx={r} ry={r * squash} fill={fill} /> : <Circle cx={p[0]} cy={p[1]} r={r} fill={fill} />;
  return (
    <Svg width={width} height={height}>
      <G fill="none" strokeLinejoin="round" strokeLinecap="round">
        {glow.map((g) => (
          <Path key={g.w} d={d} stroke={C.neon} strokeOpacity={g.o} strokeWidth={g.w} />
        ))}
        <Path d={d} stroke={C.neon} strokeWidth={sw} />
        {limpo ? null : <Path d={d} stroke="#E9FFE9" strokeOpacity={0.9} strokeWidth={Math.max(1, sw * 0.32)} />}
      </G>
      {showEnds ? (
        <>
          {limpo ? null : dot(s, C.neon, sw * 1.9)}
          {dot(limpo ? s : e, C.white, sw * 1.6)}
        </>
      ) : null}
    </Svg>
  );
}

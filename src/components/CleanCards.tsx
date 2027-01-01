// Modelos limpos (sem sombra e sem brilho): números em Sora, trajeto em linha sólida e o lobo.
// Desenhados em 360 de largura e encaixados na arte com <Zoom>.
import { Fragment, type ReactNode } from 'react';
import { G, Path } from 'react-native-svg';

import { Image, Svg, Text, View, Zoom } from '@/components/arte';
import { NeonRoute } from '@/components/NeonRoute';
import { NUM_FONT } from '@/components/ShareCards';
import { MARCA } from '@/lib/marca-path';
import { C } from '@/lib/theme';

export type CleanKind = 'lateral' | 'lateralrota' | 'rota3' | 'coluna' | 'grade' | 'linha' | 'etiqueta' | 'hyrox';
export const CLEAN: { key: CleanKind; label: string; rota?: boolean; hyrox?: boolean }[] = [
  { key: 'hyrox', label: 'HYROX', hyrox: true },
  { key: 'rota3', label: 'Trajeto + números', rota: true },
  { key: 'lateralrota', label: 'Lateral + trajeto', rota: true },
  { key: 'lateral', label: 'Lateral' },
  { key: 'coluna', label: 'Coluna' },
  { key: 'grade', label: 'Grade' },
  { key: 'linha', label: 'Linha' },
  { key: 'etiqueta', label: 'Etiqueta do dia' },
];
export type Stat = [rotulo: string, valor: string];

type Props = {
  kind: CleanKind;
  /** até 6 números, os 3 primeiros são os principais */
  stats: Stat[];
  coords: [number, number][];
  /** proporção story (9:16) ou feed (4:5) */
  story: boolean;
  soLobo: boolean;
  dia: string; // "terça-feira"
  data: string; // "22 de dezembro"
  destaque: string; // "4,87 KM"
  W: number;
};

const BASE = 360;

function Marca({ s, lobo, soLobo }: { s: number; lobo: number; soLobo: boolean }) {
  const h = soLobo ? lobo : s * 1.45;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Image source={require('../../assets/images/wolf.png')} style={{ width: h * 1.045, height: h }} contentFit="contain" />
      {soLobo ? null : (
        <Svg width={(MARCA.w * s) / 1000} height={(MARCA.h * s) / 1000}>
          <G transform={`scale(${s / 1000}) translate(${-MARCA.x} ${-MARCA.y})`}>
            <Path d={MARCA.flow} fill={C.white} />
            <Path d={MARCA.ritmo} fill={C.neon} />
          </G>
        </Svg>
      )}
    </View>
  );
}

function Numero({ s, align = 'center', grow = false }: { s: Stat; align?: 'center' | 'flex-start'; grow?: boolean }) {
  const textAlign = align === 'center' ? ('center' as const) : ('left' as const);
  return (
    <View style={{ alignItems: align, ...(grow ? { flex: 1, minWidth: 0 } : {}) }}>
      <Text style={{ color: C.white, fontSize: 12, lineHeight: 16, fontWeight: '700', textAlign }}>{s[0]}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ color: C.white, fontSize: 23, lineHeight: 29, fontWeight: '900', letterSpacing: -0.4, textAlign, fontVariant: ['tabular-nums'] }}>
        {s[1]}
      </Text>
    </View>
  );
}

const Meio = ({ children }: { children: ReactNode }) => <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;

/** Pares de números em pé, na borda direita (lê-se de baixo para cima). */
function Laterais({ stats, H }: { stats: Stat[]; H: number }) {
  const pares: Stat[][] = [];
  for (let i = 0; i < stats.length; i += 2) pares.push(stats.slice(i, i + 2));
  const comp = 124; // comprimento de cada par
  const larg = 38;
  const sobra = pares.length > 1 ? (H - 76 - comp * pares.length) / (pares.length - 1) : 0;
  return (
    <>
      {pares.map((par, i) => {
        const bottom = 38 + i * (comp + sobra);
        // caixa comp × larg girada em torno do centro
        return (
          <View
            key={par[0][0]}
            style={{ position: 'absolute', right: 26 - (comp - larg) / 2, bottom: bottom + (comp - larg) / 2, width: comp, height: larg, transform: [{ rotate: '-90deg' }] }}
          >
            {par.map(([l, v]) => (
              <View key={l} style={{ height: larg / 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text numberOfLines={1} style={{ color: C.white, fontSize: 12, fontWeight: '700' }}>{l}</Text>
                <Text numberOfLines={1} style={{ color: C.white, fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{v}</Text>
              </View>
            ))}
          </View>
        );
      })}
    </>
  );
}

function Etiqueta({ dia, data, destaque, soLobo }: { dia: string; data: string; destaque: string; soLobo: boolean }) {
  const w = 212;
  const h = 262;
  return (
    <View style={{ width: w, height: h }}>
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <G fill="none" stroke={C.white}>
          <Path
            d="M12,1.25H200a10.75,10.75 0 0 1 10.75,10.75V82a11,11 0 0 0 0,22V250a10.75,10.75 0 0 1 -10.75,10.75H12A10.75,10.75 0 0 1 1.25,250V104a11,11 0 0 0 0,-22V12A10.75,10.75 0 0 1 12,1.25Z"
            strokeWidth={2}
          />
          <Path d="M20,93H192" strokeWidth={1.5} strokeDasharray="1 7" strokeLinecap="round" />
        </G>
      </Svg>
      <View style={{ height: 93, alignItems: 'center', justifyContent: 'center' }}>
        <Marca s={20} lobo={56} soLobo={soLobo} />
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 }}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: C.white, fontSize: 27, lineHeight: 34, fontWeight: '900', letterSpacing: -0.4 }}>{dia}</Text>
        <Text style={{ color: C.white, fontSize: 12, lineHeight: 17, fontWeight: '700' }}>{data}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: NUM_FONT, color: C.neon, fontSize: 46, lineHeight: 50, marginTop: 10, paddingHorizontal: 6 }}>
          {destaque}
        </Text>
      </View>
    </View>
  );
}

export function CleanCard({ kind, stats, coords, story, soLobo, dia, data, destaque, W }: Props) {
  const H = story ? (BASE * 16) / 9 : (BASE * 5) / 4;
  const tres = stats.slice(0, 3);
  const corpo = () => {
    switch (kind) {
      case 'lateral':
      case 'lateralrota':
        return (
          <View style={{ flex: 1 }}>
            <View style={{ position: 'absolute', left: 26, top: 38 }}>
              <Marca s={17} lobo={36} soLobo={soLobo} />
            </View>
            {kind === 'lateralrota' ? (
              <View style={{ position: 'absolute', left: 22, top: 0, bottom: 0, justifyContent: 'center' }}>
                <NeonRoute coords={coords} width={252} height={story ? 300 : 230} strokeWidth={4.5} padding={9} limpo />
              </View>
            ) : null}
            {/* no feed só cabem 2 pares sem encostar um no outro */}
            <Laterais stats={story ? stats : stats.slice(0, 4)} H={H} />
          </View>
        );
      case 'rota3':
        return (
          <Meio>
            <NeonRoute coords={coords} width={330} height={story ? 330 : 235} strokeWidth={story ? 6.5 : 5.5} padding={13} limpo />
            <View style={{ height: story ? 22 : 10 }} />
            <Marca s={25} lobo={story ? 62 : 46} soLobo={soLobo} />
            <View style={{ height: story ? 20 : 10 }} />
            <View style={{ width: 324, flexDirection: 'row', gap: 6 }}>
              {tres.map((s) => (
                <Numero key={s[0]} s={s} grow />
              ))}
            </View>
          </Meio>
        );
      case 'coluna':
        return (
          <Meio>
            <Marca s={19} lobo={story ? 54 : 44} soLobo={soLobo} />
            <View style={{ height: story ? 22 : 10 }} />
            <View style={{ gap: story ? 14 : 6, width: 300 }}>
              {stats.map((s) => (
                <Numero key={s[0]} s={s} />
              ))}
            </View>
          </Meio>
        );
      case 'grade':
      case 'linha': {
        const linhas = kind === 'linha' ? [tres] : [tres, stats.slice(3, 6)].filter((l) => l.length);
        return (
          <Meio>
            <View style={{ width: 324 }}>
              <Marca s={25} lobo={62} soLobo={soLobo} />
              <View style={{ height: 18 }} />
              <View style={{ gap: 14 }}>
                {linhas.map((l, i) => (
                  <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
                    {l.map((s) => (
                      <Numero key={s[0]} s={s} align="flex-start" grow />
                    ))}
                    {/* completa a linha para as colunas continuarem alinhadas */}
                    {Array.from({ length: 3 - l.length }, (_, j) => (
                      <Fragment key={j}>{i ? <View style={{ flex: 1 }} /> : null}</Fragment>
                    ))}
                  </View>
                ))}
              </View>
            </View>
          </Meio>
        );
      }
      case 'hyrox':
        return (
          <View style={{ flex: 1, justifyContent: 'flex-end', paddingHorizontal: 28, paddingBottom: story ? 92 : 34 }}>
            <Marca s={19} lobo={48} soLobo={soLobo} />
            <Text style={{ color: C.white, fontSize: 46, lineHeight: 56, fontWeight: '900', letterSpacing: -1, marginTop: story ? 20 : 10 }}>HYROX</Text>
            <Text style={{ color: C.white, fontSize: 14, lineHeight: 19, fontWeight: '700' }}>{dia + ' · ' + data}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: NUM_FONT, color: C.neon, fontSize: 92, lineHeight: 100, marginTop: 6, paddingRight: 8 }}>
              {destaque}
            </Text>
            <View style={{ flexDirection: 'row', gap: 26, marginTop: 8 }}>
              {stats.slice(1, 4).map((s) => (
                <Numero key={s[0]} s={s} align="flex-start" />
              ))}
            </View>
          </View>
        );
      case 'etiqueta':
        return (
          <Meio>
            <Etiqueta dia={dia} data={data} destaque={destaque} soLobo={soLobo} />
          </Meio>
        );
    }
  };
  return (
    <Zoom por={W / BASE}>
      <View style={{ width: BASE, height: H }}>{corpo()}</View>
    </Zoom>
  );
}

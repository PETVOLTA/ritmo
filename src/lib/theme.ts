// Paleta e tipografia do Ritmo (mesma identidade do FLOW).
// Para trocar uma cor do app inteiro, mude aqui.

export const C = {
  bg: '#080808', // preto profundo
  card: '#151618', // superfície levemente acima do fundo
  graphite: '#303236', // grafite
  gray: '#45474B', // cinza secundário
  muted: '#8B8E94', // texto secundário
  white: '#FFFFFF',
  neon: '#00F52A', // verde neon
  neonDim: 'rgba(0,245,42,0.14)',
  danger: '#FF3B30',
  warn: '#FFB020',
  hr: '#FF375F',
} as const;

export const F = {
  // Exo 2 (ver fonts.ts e components/Text.tsx); números tabulares para não "pular" no cronômetro
  hero: { fontSize: 72, fontWeight: '900' as const, fontVariant: ['tabular-nums' as const], letterSpacing: -1 },
  big: { fontSize: 40, fontWeight: '800' as const, fontVariant: ['tabular-nums' as const], letterSpacing: -0.5 },
  num: { fontSize: 26, fontWeight: '800' as const, fontVariant: ['tabular-nums' as const] },
  title: { fontSize: 22, fontWeight: '800' as const },
  h2: { fontSize: 17, fontWeight: '700' as const },
  body: { fontSize: 15, fontWeight: '500' as const },
  label: { fontSize: 12, fontWeight: '700' as const, letterSpacing: 1.2, textTransform: 'uppercase' as const },
};

export const R = { sm: 10, md: 16, lg: 24, pill: 999 };
export const S = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };

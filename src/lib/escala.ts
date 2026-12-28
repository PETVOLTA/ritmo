// Multiplica as medidas de um estilo (tamanhos, margens, letras, sombras…) por k. Função pura — testada.
const MEDIDAS = new Set([
  'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight', 'flexBasis',
  'left', 'right', 'top', 'bottom', 'gap', 'rowGap', 'columnGap',
  'fontSize', 'lineHeight', 'letterSpacing', 'textShadowRadius', 'shadowRadius',
]);
const FAMILIAS = /^(padding|margin)|^border.*(Width|Radius)$/;
const MOVE = new Set(['translateX', 'translateY']);

export function escalar<T>(style: T, k: number): T {
  if (!style || k === 1) return style;
  const out: Record<string, unknown> = {};
  for (const [nome, v] of Object.entries(style as Record<string, unknown>)) {
    if (typeof v === 'number' && (MEDIDAS.has(nome) || FAMILIAS.test(nome))) out[nome] = v * k;
    else if ((nome === 'textShadowOffset' || nome === 'shadowOffset') && v) {
      const o = v as { width: number; height: number };
      out[nome] = { width: o.width * k, height: o.height * k };
    } else if (nome === 'transform' && Array.isArray(v)) {
      out[nome] = v.map((t: Record<string, unknown>) => Object.fromEntries(Object.entries(t).map(([a, b]) => [a, MOVE.has(a) && typeof b === 'number' ? b * k : b])));
    } else out[nome] = v;
  }
  return out as T;
}

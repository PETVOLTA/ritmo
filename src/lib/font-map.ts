/** Peso pedido na tela → arquivo da Exo 2. Um passo mais leve que o SF Pro nos pesos altos, para ficar elegante. */
export function familia(weight?: string | number | null): string {
  const w = weight == null || weight === 'normal' ? 400 : weight === 'bold' ? 700 : Number(weight) || 400;
  if (w >= 900) return 'Exo2_800ExtraBold';
  if (w >= 700) return 'Exo2_700Bold';
  if (w >= 600) return 'Exo2_600SemiBold';
  if (w >= 500) return 'Exo2_500Medium';
  return 'Exo2_400Regular';
}

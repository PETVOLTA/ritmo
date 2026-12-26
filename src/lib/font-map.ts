/** Peso pedido na tela → arquivo da Sora. Um passo mais leve que o pedido, para ficar elegante e limpo. */
export function familia(weight?: string | number | null): string {
  const w = weight == null || weight === 'normal' ? 400 : weight === 'bold' ? 700 : Number(weight) || 400;
  if (w >= 800) return 'Sora_700Bold';
  if (w >= 700) return 'Sora_600SemiBold';
  if (w >= 600) return 'Sora_500Medium';
  return 'Sora_400Regular';
}
/** A Sora é mais larga que a fonte do sistema: um tiquinho menor, tudo cabe e parece do mesmo tamanho. */
export const ESCALA = 0.93;

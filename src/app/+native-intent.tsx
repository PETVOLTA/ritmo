// Arquivos (.gpx) abertos pelo "Compartilhar" não são telas: quem importa é o _layout, aqui só evitamos a tela de "não encontrado".
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (path.startsWith('file:') || /\.gpx$/i.test(path)) return initial ? '/' : null;
  return path;
}

# FLOWRITMO

App de corrida/pedal no estilo Strava para iPhone, no visual preto + verde neon do FLOW. Publicado pela App Store (bundle `com.flowritmo.app`).

## O que tem

- **Gravação com GPS** de tela apagada (corrida, caminhada, pedal, trilha), modo cronômetro e registro manual
- **App Saúde (HealthKit):** treinos e batimentos de qualquer relógio
- **Análise:** mapa, parciais, gráficos, recordes, progresso, metas, tênis e bikes
- **Matilha (com conta):** seguir atletas, feed, uivos, comentários, X1, Território (Alfa do Trajeto) e Caçada 100 m
- **Moderação:** denunciar treino/comentário/atleta e bloquear (`supabase/moderacao.sql`)
- **Privacidade:** zona de privacidade corta o trajeto perto de casa; "Excluir minha conta" no Perfil

Os treinos ficam no iPhone (SQLite); a Matilha usa o Supabase do easytime (tabelas `fr_*`).

Páginas públicas: [privacidade](https://easytime-henna.vercel.app/flowritmo/privacidade) · [termos](https://easytime-henna.vercel.app/flowritmo/termos) · [suporte](https://easytime-henna.vercel.app/flowritmo/suporte)

## Como sai um build novo

Todo push na `main` roda **Actions → TestFlight**: monta o app assinado e envia para o TestFlight (uns 40–60 min). Depois, no App Store Connect, o build aparece para testar ou para enviar à revisão.

## Para programadores

```bash
npm install
npm test          # testes dos cálculos (distância, pace, parciais, recordes)
npm run typecheck
npx eslint src
```

- Expo SDK 58 + Expo Router; pasta `ios/` é gerada pelo `expo prebuild` (não editar)
- Cores: `src/lib/theme.ts`
- GPS em segundo plano: `src/lib/recorder.ts`
- FC via HealthKit: `src/lib/health.ts`

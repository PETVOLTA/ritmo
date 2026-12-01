# Ritmo

App pessoal de corrida/pedal no estilo Strava, feito para iPhone, no visual preto + verde neon do FLOW.

## O que tem

- **Gravação com GPS** funcionando de tela apagada (corrida, caminhada, pedal, trilha), com pausa e aviso por voz a cada km
- **Modo cronômetro** sem GPS (esteira, funcional/Hyrox) e **registro manual**
- **Detalhe da atividade:** mapa (normal/satélite), parciais por km, gráficos de pace/velocidade e elevação, melhores esforços com selo de recorde
- **Frequência cardíaca do relógio:** Haylou → app Haylou Fun → app Saúde → Ritmo (FC média/máx., gráfico e zonas)
- **Imagens para o Instagram:** sticker transparente, card escuro, estatísticas sobre a sua foto e parciais, em story (9:16) ou feed (4:5)
- **Progresso:** totais por semana/mês/ano, gráfico de km, sequência de semanas, calendário, metas
- **Recordes pessoais** (400 m até maratona; 5 a 100 km no pedal)
- **Tênis e bikes** com quilometragem e aviso de troca
- **Exportar GPX** (dá para subir no Strava se quiser) e **backup/restauração** de tudo

Os dados ficam só no iPhone, em SQLite (sem servidor e sem login).

## Como gerar o IPA

1. Aba **Actions** do repositório → **Gerar IPA** → **Run workflow**
2. Espere terminar (uns 20 minutos) e baixe o **Ritmo-ipa** no fim da página
3. Descompacte o .zip baixado → sai o `Ritmo.ipa`
4. No **Sideloadly**: arraste o `Ritmo.ipa`, coloque o seu Apple ID e clique em **Start**
5. No iPhone: Ajustes → Geral → VPN e Gerenciamento de Dispositivo → confie no seu Apple ID

> Com Apple ID gratuito, o app vence em 7 dias. Reinstale pelo Sideloadly **por cima** (mesmo IPA) antes de vencer: os dados continuam. Faça backup no Perfil de vez em quando.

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

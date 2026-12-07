// Troca a tela padrão do expo-live-activity pela do FLOWRITMO (ios-widget/*.swift).
// Roda no fim do "prebuild" (withFinalizedMod), depois que o expo-live-activity criou o alvo LiveActivity.
const fs = require('fs');
const path = require('path');
const { withFinalizedMod } = require('expo/config-plugins');

module.exports = function withFlowWidget(config) {
  return withFinalizedMod(config, [
    'ios',
    async (cfg) => {
      const src = path.join(cfg.modRequest.projectRoot, 'ios-widget');
      const dest = path.join(cfg.modRequest.platformProjectRoot, 'LiveActivity');
      if (!fs.existsSync(dest)) throw new Error('withFlowWidget: pasta ios/LiveActivity não encontrada (o expo-live-activity rodou?)');
      for (const f of fs.readdirSync(src).filter((x) => x.endsWith('.swift'))) {
        if (!fs.existsSync(path.join(dest, f))) throw new Error(`withFlowWidget: ${f} não existe no alvo LiveActivity`);
        fs.copyFileSync(path.join(src, f), path.join(dest, f));
      }
      return cfg;
    },
  ]);
};

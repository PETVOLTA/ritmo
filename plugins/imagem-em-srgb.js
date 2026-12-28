// Roda depois do `npm install`. A biblioteca que gera as artes salvava em Display P3 (cor do iPhone), e em
// apps que não leem esse formato o verde saía apagado. Aqui ela passa a salvar em sRGB, o padrão da internet.
const fs = require('fs');
const path = require('path');

const f = path.join(__dirname, '..', 'node_modules', 'react-native-view-shot', 'ios', 'RNViewShot.mm');
const antes = 'rendererFormat.opaque = NO;';
const depois = `${antes}\n    rendererFormat.preferredRange = UIGraphicsImageRendererFormatRangeStandard; // FLOWRITMO: sRGB`;
const s = fs.readFileSync(f, 'utf8');
if (!s.includes('UIGraphicsImageRendererFormatRangeStandard')) {
  if (s.split(antes).length !== 2) throw new Error('react-native-view-shot mudou: revise plugins/imagem-em-srgb.js');
  fs.writeFileSync(f, s.replace(antes, depois));
}
console.log('imagens em sRGB ok');

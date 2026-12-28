import assert from 'node:assert/strict';

import { escalar } from '../src/lib/escala';

const s = escalar({ width: '80%', height: 10, paddingHorizontal: 4, marginTop: -2, borderLeftWidth: 3, borderRadius: 5, flex: 1, opacity: 0.5, fontWeight: '900', fontSize: 20, textShadowOffset: { width: 0, height: 1 }, transform: [{ rotate: '-4deg' }, { translateX: 5 }] } as Record<string, unknown>, 2);
assert.deepEqual(s, { width: '80%', height: 20, paddingHorizontal: 8, marginTop: -4, borderLeftWidth: 6, borderRadius: 10, flex: 1, opacity: 0.5, fontWeight: '900', fontSize: 40, textShadowOffset: { width: 0, height: 2 }, transform: [{ rotate: '-4deg' }, { translateX: 10 }] });
assert.equal(escalar(undefined, 2), undefined);
const igual = { height: 1 };
assert.equal(escalar(igual, 1), igual);
console.log('escala ok');

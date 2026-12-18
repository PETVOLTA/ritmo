// Testes da calculadora de metabolismo (rodar com: npx tsx tests/metabolismo.test.ts)
import assert from 'node:assert/strict';

import { faixaEmagrecer, idadeDe, ndc, tmb } from '../src/lib/metabolismo';

const near = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

// Mesmo resultado da calculadora da Unimed (homem 76 kg, 173 cm, 34 anos)
near(tmb('M', 76, 173, 34), 1741, 0.01);
near(ndc(1741, 'nenhuma'), 2176.25, 0.01);
near(ndc(1741, 'moderada'), 2350.35, 0.01);
near(ndc(1741, 'intensa'), 2524.45, 0.01);
near(tmb('F', 60, 165, 30), 655 + 576 + 297 - 141, 0.01);
assert.equal(tmb('M', 0, 175, 30), 0);


// emagrecer: NDC − 500 a 600, nunca abaixo da TMB
assert.deepEqual(faixaEmagrecer(1800, 2800), { min: 2200, max: 2300, travouNaTmb: false });
const t = faixaEmagrecer(1800, 2200);
assert.equal(t.min, 1800);
assert.equal(t.travouNaTmb, true);

const hoje = new Date(2026, 11, 17);
assert.equal(idadeDe('1992-12-18', null, hoje), 33);
assert.equal(idadeDe('1992-12-17', null, hoje), 34);
assert.equal(idadeDe(null, 1990, hoje), 36);
assert.equal(idadeDe(null, null, hoje), null);

console.log('metabolismo ok');

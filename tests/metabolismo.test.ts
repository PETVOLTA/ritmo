// Testes da calculadora de metabolismo (rodar com: npx tsx tests/metabolismo.test.ts)
import assert from 'node:assert/strict';

import { faixaEmagrecer, idadeDe, ndc, tmb } from '../src/lib/metabolismo';

const near = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

// Harris-Benedict: homem 80 kg, 175 cm, 30 anos ≈ 1.829 kcal; mulher 60 kg, 165 cm, 30 anos ≈ 1.383 kcal
near(tmb('M', 80, 175, 30), 66.47 + 1100 + 875.525 - 202.65);
near(tmb('F', 60, 165, 30), 655.1 + 573.78 + 305.25 - 140.28);
assert.equal(tmb('M', 0, 175, 30), 0);

near(ndc(1000, 'nenhuma'), 1200);
near(ndc(1000, 'moderada'), 1550);
near(ndc(1000, 'intensa'), 1725);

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

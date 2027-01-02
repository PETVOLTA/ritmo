import assert from 'node:assert/strict';
import { ALIM, aguaSugerida, alimentoDaTabela, bloqueio, buscar, calcularMeta, codigoValido, deOpenFoodFacts, dividir, MEDIDAS, metaDoDia, mudarDia, nivelPelosTreinos, NUTRI_PADRAO, pisoKcal, por100, porcao, porcentagens, rotuloEstranho, somar, gramasPorMl, kcalDosMacros, textoQtd, unidadesDe, type NutriConfig } from '../src/lib/nutricao';

const paulo = { sexo: 'M' as const, peso: 76, altura: 173, idade: 34 };
const cfg = (x: Partial<NutriConfig> = {}): NutriConfig => ({ ...NUTRI_PADRAO, pronto: true, nivel: 'alto', ...x });

// o exemplo aprovado no esboço: TMB 1741, gasto 2.700, emagrecer 2.160
const e = calcularMeta(paulo, cfg({ objetivo: 'emagrecer' }))!;
assert.deepEqual([e.tmb, e.gasto, e.kcal, e.p, e.g, e.travou], [1741, 2700, 2160, 137, 72, false]);
assert.equal(calcularMeta(paulo, cfg({ objetivo: 'manter' }))!.kcal, 2700);
assert.equal(calcularMeta(paulo, cfg({ objetivo: 'massa' }))!.kcal, 2970);
const r = calcularMeta(paulo, cfg({ objetivo: 'render' }))!;
assert.ok(r.kcal === 2700 && r.c > calcularMeta(paulo, cfg())!.c);
// macros somam a meta (folga do arredondamento)
for (const o of ['emagrecer', 'manter', 'massa', 'render'] as const)
  for (const divisao of ['peso', 'padrao', 'equilibrada', 'menosGordura', 'maisProteina', 'pessoal'] as const) {
    const m = calcularMeta(paulo, cfg({ objetivo: o, divisao }))!;
    assert.ok(Math.abs(m.p * 4 + m.c * 4 + m.g * 9 - m.kcal) <= 9, `${o} ${divisao}`);
    const q = porcentagens(m);
    assert.equal(q.p + q.c + q.g, 100);
  }
// nunca abaixo da TMB, nem mexendo na barra
const t = calcularMeta(paulo, cfg({ objetivo: 'emagrecer', nivel: 'baixo' }))!;
assert.ok(t.kcal >= 1741 && t.travou);
assert.ok(calcularMeta(paulo, cfg({ nivel: 'baixo', ajuste: -90 }))!.kcal >= 1741);
// proteína por quilo tem teto de 35% das calorias
assert.ok((dividir(2000, 150, cfg({ objetivo: 'massa' })).p * 4) / 2000 <= 0.352);
// quem não recebe meta
assert.equal(bloqueio({ ...paulo, idade: 16 }, 'manter'), 'menor');
assert.equal(bloqueio({ ...paulo, peso: 52 }, 'emagrecer'), 'magro');
assert.equal(bloqueio({ ...paulo, peso: 52 }, 'massa'), null);
assert.equal(bloqueio({ ...paulo, altura: null }, 'manter'), 'dados');
assert.equal(calcularMeta({ ...paulo, idade: 16 }, cfg()), null);
assert.equal(metaDoDia({ ...paulo, idade: 16 }, cfg({ manual: { kcal: 1800, p: 1, c: 1, g: 1 } })), null);
const magro = calcularMeta({ ...paulo, peso: 52 }, cfg({ ajuste: -20 }))!;
assert.ok(Math.abs(magro.kcal - magro.gasto) <= 10);
assert.equal(metaDoDia(paulo, cfg({ objetivo: 'livre' })), null);
assert.equal(metaDoDia(paulo, cfg({ manual: { kcal: 2222, p: 139, c: 278, g: 62 } }))!.kcal, 2222);
assert.equal(pisoKcal(paulo, 'alto'), 1750);

assert.equal(aguaSugerida(76), 2750);
assert.equal(aguaSugerida(30), 1500);

// nível pelos treinos
const D = 86400000, agora = new Date(2026, 11, 26, 12).getTime();
const cada = (n: number, dias = 28) => Array.from({ length: Math.floor((dias * n) / 7) }, (_, i) => agora - (i * 7 * D) / n - 1000);
assert.equal(nivelPelosTreinos(cada(4), agora)!.nivel, 'alto');
assert.equal(nivelPelosTreinos(cada(1), agora)!.nivel, 'leve');
assert.equal(nivelPelosTreinos(cada(7), agora)!.nivel, 'muito');
assert.equal(nivelPelosTreinos([agora - D], agora), null);
assert.equal(nivelPelosTreinos([], agora), null);

// tabela
assert.equal(ALIM.length, 865);
assert.equal(new Set(ALIM.map((a) => a.ref)).size, 865);
for (const k of Object.keys(MEDIDAS)) assert.ok(alimentoDaTabela(k), k);
for (const a of ALIM) assert.ok(a.kcal >= 0 && a.kcal <= 905 && a.p + a.c + a.g <= 106, a.nome);
const primeiro = (q: string) => buscar(q)[0]?.nome;
assert.equal(primeiro('arroz'), 'Arroz branco cozido');
assert.equal(primeiro('feijao'), 'Feijão carioca cozido');
assert.equal(primeiro('frango grelhado'), 'Peito de frango sem pele grelhado');
assert.match(primeiro('ovo'), /^Ovo de galinha/);
assert.match(primeiro('bananas'), /^Banana/);
assert.match(primeiro('pao frances'), /francês/);
assert.equal(primeiro('leite'), 'Leite integral');
assert.match(primeiro('carne moída'), /^Carne moída/);
assert.match(primeiro('maçã'), /^Maçã/);
assert.match(primeiro('mussarela'), /mozarela|muçarela/);
assert.match(primeiro('batata doce'), /doce cozida/);
assert.match(primeiro('whey'), /Whey/);
// sem acento, letra errada, grafia, tudo junto, nome de outra região
for (const [q, r] of [
  ['pao', /^Pão francês/], ['pa', /^(Pão|Pa)/], ['paum de queijo', /^Pão de queijo/], ['paodequeijo', /^Pão de queijo/], ['kibe', /^Quibe/], ['esfiha', /^Esfirra/], ['esfira', /^Esfirra/],
  ['musarela', /mozarela/], ['strogonoff', /^Estrogonofe/], ['estrogonofi', /^Estrogonofe/], ['hamburger', /^Hambúrguer/], ['amburguer', /^Hambúrguer/], ['linguica', /^Linguiça/], ['linguisa', /^Linguiça/],
  ['macarao', /^Macarrão/], ['bricadeiro', /^Brigadeiro/], ['tilapia', /^Peixe de água doce/], ['aipim', /andioca|aipim/], ['gueroba', /^Guariroba/], ['salchicha', /^Salsicha/], ['cachorro quente', /^Cachorro/],
  ['fejao', /^Feijão/], ['aros', /^Arroz/], ['ovos mexidos', /^Ovo mexido/], ['pao com ovo', /^Pão com ovo/], ['galinhada', /^Galinhada/], ['batata dose', /doce/], ['xburguer', /burg/], ['a', /./], ['pao de queijo mineirinho', /^Pão de queijo/],
] as const) assert.match(primeiro(q) ?? '', r, q);
for (const [q, r] of [
  ['uva', /^Uva (It|Ru)/], ['tomate', /^Tomate cru/], ['pera', /^Pêra/], ['cha', /^Chá/], ['oleo', /^Óleo de soja/], ['manteiga', /^Manteiga com sal/], ['palmito', /^Palmito/], ['requeijao', /requeijão/i], ['linguica', /porco/], ['torrada', /^Torrada/],
  ['acucar', /^Açúcar/], ['fran', /rango/], ['bolacha', /^Biscoito/], ['mingau', /^Mingau/], ['banana frita', /^Banana frita/], ['pam', /^Pamonha/], ['toddy', /^Achocolatado/], ['toddynho', /^Leite achocolatado/], ['garapa', /^Caldo de cana/], ['danone', /^Iogurte/], ['bolacha agua e sal', /^Biscoito/], ['miojo', /instantâneo/],
] as const) assert.match(primeiro(q) ?? '', r, q);
assert.ok(buscar('pamomha').slice(0, 3).some((a) => /^Pamonha/.test(a.nome)));
assert.deepEqual(buscar('kkkk'), []);
assert.equal(buscar('pao', [], 40, ['t52'])[0].ref, 't52');
assert.deepEqual(buscar('xyzabc'), []);
assert.deepEqual(buscar('  '), []);

// porções
const arroz = alimentoDaTabela('t3')!;
assert.deepEqual(porcao(arroz, 150), { kcal: 192, p: 3.8, c: 42.2, g: 0.3 });
assert.equal(somar([porcao(arroz, 100), porcao(arroz, 50)]).kcal, 192);
assert.deepEqual(por100({ kcal: 120, p: 24, c: 3, g: 1.5 }, 30), { kcal: 400, p: 80, c: 10, g: 5 });
assert.equal(rotuloEstranho({ kcal: 120, p: 24, c: 3, g: 1.5 }), false);
assert.equal(rotuloEstranho({ kcal: 1200, p: 24, c: 3, g: 1.5 }), true);

// código de barras
assert.ok(codigoValido('7891000100103') && codigoValido('96385074') && codigoValido('036000291452'));
assert.ok(!codigoValido('7891000100104') && !codigoValido('123') && !codigoValido('abc'));
const off = deOpenFoodFacts({ product_name: 'Aveia', brands: 'X, Y', serving_quantity: '30', nutriments: { 'energy-kj_100g': 1648, proteins_100g: '14', carbohydrates_100g: 57, fat_100g: 7.5 } })!;
assert.deepEqual([off.kcal, off.p, off.marca, off.porcao], [394, 14, 'X', 30]);
assert.equal(deOpenFoodFacts({ product_name: 'Sem nada', nutriments: {} }), null);
assert.equal(deOpenFoodFacts({ product_name: 'Errado', nutriments: { 'energy-kcal_100g': 5000 } }), null);
assert.equal(deOpenFoodFacts(null), null);
assert.equal(mudarDia('2026-12-31', 1), '2027-01-01');
assert.equal(mudarDia('2026-03-01', -1), '2026-02-28');
console.log('nutrição ok');

// unidades: g, ml e medidas
const nomes = (ref: string) => unidadesDe(alimentoDaTabela(ref)!).map((u) => u.nome);
assert.deepEqual(nomes('u1'), ['copo', 'g', 'ml']);
assert.deepEqual(nomes('t3'), ['colher de sopa cheia', 'g']);
assert.equal(gramasPorMl(alimentoDaTabela('t260')!), 0.92);
for (const [q, ml] of [['leite integral pó', null], ['cerveja', 1], ['suco de laranja pera', 1], ['café sem açúcar', 1], ['leite condensado', 1.3], ['chantilly', null], ['peito de frango', null]] as const) assert.equal(gramasPorMl(buscar(q)[0]), ml, q);
const suco = { ref: 'm1', nome: 'Suco', kcal: 45, p: 0, c: 11, g: 0, unidade: 'ml' as const, fonte: 'Você' as const, medidas: [{ nome: 'copo', g: 200 }] };
assert.deepEqual(unidadesDe(suco, [{ nome: 'copo', g: 300 }, { nome: 'garrafa', g: 500 }]), [{ nome: 'copo', g: 300 }, { nome: 'garrafa', g: 500 }, { nome: 'ml', g: 1 }]);
assert.equal(textoQtd({ gramas: 50, medida: 'fatia', n: 2, unidade: 'g' }), '2 × fatia · 50 g');
assert.equal(textoQtd({ gramas: 184, medida: 'ml', n: 200, unidade: 'g' }), '200 ml');
assert.equal(textoQtd({ gramas: 200, medida: 'copo', n: 1, unidade: 'ml' }), '1 × copo · 200 ml');
assert.equal(textoQtd({ gramas: 150 }), '150 g');
assert.equal(kcalDosMacros({ p: 24, c: 3, g: 1.5 }), 122);
console.log('unidades ok');

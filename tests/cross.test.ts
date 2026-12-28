// Testes do Cross (rodar com: npx tsx tests/cross.test.ts)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import * as X from '../src/lib/cross-plan';

const amrap = { ...X.novoWod('amrap'), id: 'x', minutos: 12, movs: [X.novoMov('Thruster', '10', '43 kg')] };
const emom = { ...X.novoWod('emom'), id: 'x', minutos: 3, movs: [X.novoMov('Burpee', '12'), X.novoMov('Clean', '10')] };
const tab = { ...X.novoWod('tabata'), id: 'x', rounds: 8, movs: [X.novoMov('Air Squat', ''), X.novoMov('Sit-up', '')] };
const T0 = 1_000_000;

// cronômetros
assert.equal(X.estadoWod(amrap, 0).grande, 720);
assert.equal(X.estadoWod(amrap, 0.4).grande, 720);
assert.ok(X.estadoWod(amrap, 720).acabou);
let e = X.estadoWod(emom, 60);
assert.deepEqual([e.bloco, e.blocos, e.mov?.nome, e.prox?.nome, e.grande], [2, 3, 'Clean', 'Burpee', 60]);
assert.equal(X.estadoWod(emom, 125).prox, null);
assert.equal(X.duracaoWod(tab), 16 * 30 - 10);
e = X.estadoWod(tab, 21);
assert.deepEqual([e.descanso, e.grande, e.bloco, e.mov?.nome], [true, 9, 1, 'Air Squat']);
assert.equal(X.estadoWod(tab, 8 * 30 + 1).mov?.nome, 'Sit-up');
assert.equal(X.duracaoWod(X.novoWod('fortime')), null);

// avisos: roda cada formato inteiro, de 0,25 em 0,25 s
const roda = (w: X.Wod, ate: number) => { const c: Record<string, number> = {}; for (let t = 0; t < ate; t += 0.25) for (const a of X.avisosWod(w, t, t + 0.25)) c[a] = (c[a] ?? 0) + 1; return c; };
assert.deepEqual(roda(emom, 200), { 3: 3, 2: 3, 1: 3, bloco: 2, fim: 1 });
assert.deepEqual(roda(amrap, 730), { minuto: 1, 3: 1, 2: 1, 1: 1, fim: 1 });
assert.deepEqual(roda(tab, 480), { 3: 31, 2: 31, 1: 31, bloco: 15, descanso: 15, fim: 1 });
assert.deepEqual(X.avisosWod(emom, 10, 130), ['bloco'], 'tela apagada: avisa uma vez só');

// treino inteiro com pausa: aquece 300 s, pausa, força, AMRAP
let s = X.novaSessao(T0, false);
s = X.novaParte(s, 0, 'aquecimento', '');
s = X.pausar(s, T0 + 300e3);
assert.equal(X.tempoTotal(s, T0 + 999e3), 300);
s = X.continuar(s, T0 + 400e3);
assert.equal(X.tempoTotal(s, T0 + 410e3), 310);
s = X.novaParte(s, 310, 'forca', 'Back Squat');
s = X.comecarWod(s, 1000, amrap);
assert.equal(X.maisRound(s, 1005), s, 'não conta round na contagem');
s = X.maisRound(s, 1010 + 100); s = X.maisRound(s, 1010 + 200); s = X.maisRound(s, 1010 + 201); s = X.menosRound(s);
assert.equal(X.parteAtual(s)!.rounds!.length, 2);
assert.ok(X.wodAcabou(X.parteAtual(s)!, 1010 + 720));
assert.equal(X.maisRound(s, 1010 + 721), s);
s = X.mudarReps(s, 8);
const r = X.registro(s, 1800);
assert.deepEqual(r.partes.map((p) => [p.nome, p.seg]), [['Aquecimento', 310], ['Back Squat', 690], ['AMRAP 12 min', 720]]);
assert.equal(X.textoPlacar(amrap, r.partes[2].placar!), '2 rounds + 8');
assert.equal(r.total, 1800);
assert.match(X.resumoCross(r), /Back Squat: 11:30\nAMRAP 12 min: 2 rounds \+ 8\n10 Thruster \(43 kg\)/);
assert.ok(X.caloriasCross(r, 80) > 200 && X.caloriasCross(r, 80) < 400);

// For Time com voltas: a última encerra; desfazer reabre
const helen = X.classicos(false).find((w) => w.id === 'helen')!;
let f = X.comecarWod(X.novaSessao(T0, true), 0, helen);
f = X.maisRound(f, 110); f = X.maisRound(f, 210); f = X.maisRound(f, 322.4);
assert.ok(X.wodAcabou(X.parteAtual(f)!, 9999));
assert.equal(X.textoPlacar(helen, X.registro(f, 400).partes[0].placar!), '5:12');
assert.ok(!X.wodAcabou(X.parteAtual(X.menosRound(f))!, 330));
assert.deepEqual(X.fimDoTreino(f, T0 + 900e3), { t: 322.4, end: T0 + 322400 }, 'só o WOD: o treino acaba com ele');
// For Time com limite: não terminou
const lim = { ...X.novoWod('fortime'), id: 'x', minutos: 10 };
let g = X.comecarWod(X.novaSessao(T0, true), 0, lim);
assert.ok(X.wodAcabou(X.parteAtual(g)!, 610));
g = X.mudarReps(g, 45);
assert.equal(X.textoPlacar(lim, X.registro(g, 700).partes[0].placar!), 'limite · 45 reps');
// parou no meio da contagem: não vira resultado
assert.equal(X.registro(X.comecarWod(X.novaSessao(T0, true), 0, lim), 4).partes.length, 0);

// recordes
const fran = X.classicos(true)[0];
assert.equal(fran.movs[0].carga, '29 kg');
const reg = (tempo: number, completo = true): X.RegistroCross => ({ activityId: 1, ts: tempo, total: 0, soWod: true, partes: [{ tipo: 'wod', nome: 'Fran', seg: tempo, wod: fran, placar: { tempo, rounds: 0, reps: 0, completo } }] });
assert.equal(X.melhorResultado([reg(300), reg(292), reg(100, false)], fran)!.placar.tempo, 292);
assert.equal(X.melhorResultado([reg(300)], { ...fran, minutos: 5 }), null);

// relógio
const volta = X.lerWod(JSON.parse(JSON.stringify(X.wodParaRelogio(fran))))!;
assert.deepEqual([volta.id, volta.nome, volta.movs.map(X.textoMov)], ['fran', 'Fran', fran.movs.map(X.textoMov)]);
const w = X.crossDoRelogio(JSON.stringify({ v: 1, t: 3120, s: false, p: [['forca', 'Força', 900, null, null], ['wod', 'Fran', 292, X.wodParaRelogio(fran), [0, 0, 292, true]]] }), 5)!;
assert.equal(X.tituloTreino(w), 'Cross · Fran');
assert.equal(w.partes[1].wod!.id, 'fran');
for (const ruim of [undefined, 'x', '{"v":2}', JSON.stringify({ v: 1, t: 1, p: [['voar', 'x', 1, null, null]] }), JSON.stringify({ v: 1, t: 1, p: [['wod', 'x', 1, null, null]] })]) assert.equal(X.crossDoRelogio(ruim, 0), null);
assert.equal(X.lerWod({ formato: 'dança' }), null);
assert.equal(X.lerWod({ formato: 'amrap', minutos: 9999, movs: [{ nome: '' }, { nome: 'A'.repeat(99) }] })!.minutos, 180);

// ---------- o relógio faz as mesmas contas (ios-watch-teste/CrossTeste.swift lê estes casos) ----------
{
  const casos = [amrap, emom, tab, helen, lim, fran, { ...emom, minutos: 4, cada: 90 }, { ...X.novoWod('tabata'), id: 'x' }].map((w) => {
    const total = X.duracaoWod(w) ?? 400;
    const ts = [0, 0.4, 20, 21, 59.8, 60, 61, 90, 125, 241, 330, total - 60, total - 0.5, total, total + 9].filter((x) => x >= 0);
    let av = '';
    for (let i = 0; i < (total + 2) * 4; i++) av += X.avisosWod(w, i / 4, (i + 1) / 4).map((a) => a[0]).join('');
    return {
      w: X.wodParaRelogio(w),
      n: X.tituloFormato(w).replace(/ · a cada .*/, ''),
      e: ts.map((x) => { const e = X.estadoWod(w, x); return [x, e.acabou, e.grande, e.desce, e.bloco, e.blocos, e.descanso, e.mov?.nome ?? '', e.prox?.nome ?? '']; }),
      a: av,
    };
  });
  // mesma sequência de toques dos dois lados
  let k = X.novaParte(X.novaSessao(T0, false), 0, 'aquecimento', 'Aquecimento');
  k = X.comecarWod(k, 310, amrap);
  for (const x of [315, 420, 520.5, 640]) k = X.maisRound(k, x);
  k = X.mudarReps(X.menosRound(k), 8);
  k = X.comecarWod(k, 1100, helen);
  for (const x of [1200, 1300, 1422.5, 1430]) k = X.maisRound(k, x);
  k = X.comecarWod(k, 1500, fran);
  k = X.terminarWod(k, 1505);
  k = X.terminarWod(k, 1802.5);
  k = X.novaParte(k, 1900, 'alongamento', 'Alongamento');
  const reg = X.registro(k, 2200);
  const saude = JSON.stringify({ v: 1, t: reg.total, s: false, p: reg.partes.map((q) => (q.wod ? [q.tipo, q.nome, q.seg, X.wodParaRelogio(q.wod), [q.placar!.rounds, q.placar!.reps, q.placar!.tempo, q.placar!.completo]] : [q.tipo, q.nome, q.seg, null, null])) });
  const lido = X.crossDoRelogio(saude, reg.ts)!;
  assert.equal(X.resumoCross(lido), X.resumoCross(reg));
  assert.deepEqual(lido.partes.map((q) => q.placar), reg.partes.map((q) => q.placar));
  assert.match(X.resumoCross(reg), /Aquecimento: 5:10\nAMRAP 12 min: 2 rounds \+ 8[\s\S]*Helen: 5:12[\s\S]*Fran: 4:52[\s\S]*Alongamento: 5:00/);
  const limpo = (x: unknown) => JSON.stringify(x);
  const exemplo = limpo({ c: [{ ...amrap, id: 'seg', nome: 'WOD de segunda' }, ...X.classicos(false)].map((w) => ({ ...X.wodParaRelogio(w), ...(w.id === 'fran' ? { b: '4:52' } : {}) })) });
  const novo = `// Gerado por tests/cross.test.ts (GRAVAR=1). Não editar na mão.\nenum CrossCasos {\n    static let casos = #"${limpo(casos)}"#\n    static let saude = #"${saude}"#\n}\n`;
  const arq = new URL('../ios-watch-teste/CrossCasos.swift', import.meta.url);
  const ponte = new URL('../ios-watch/PontePlanos.swift', import.meta.url);
  if (process.env.GRAVAR) {
    writeFileSync(arq, novo);
    writeFileSync(ponte, readFileSync(ponte, 'utf8').replace(/exemploWods = #".*"#/, () => `exemploWods = #"${exemplo}"#`));
  }
  assert.equal(readFileSync(arq, 'utf8'), novo, 'rode GRAVAR=1 npx tsx tests/cross.test.ts');
  assert.ok(readFileSync(ponte, 'utf8').includes(`exemploWods = #"${exemplo}"#`));
}
{
  // treino que o app do relógio gravou de verdade no simulador (28/12/2026)
  const gravado = '{"p":[["aquecimento","Aquecimento",10,null,null],["wod","Teste",15,{"c":60,"d":10,"f":"fortime","k":"","m":0,"n":"Teste","r":3,"t":20,"v":"Rx","x":[["5","Burpee",""]]},[3,0,15,true]],["wod","AMRAP 1 min",60,{"c":60,"d":10,"f":"amrap","k":"","m":1,"n":"AMRAP 1 min","r":1,"t":20,"v":"Rx","x":[]},[11,7,60,true]]],"s":false,"t":127,"v":1}';
  const r = X.crossDoRelogio(gravado, 1)!;
  assert.equal(X.resumoCross(r), 'Aquecimento: 0:10\nTeste: 0:15\nFor Time · 3 rounds\n5 Burpee\nAMRAP 1 min: 11 rounds + 7');
  assert.equal(r.total, 127);
}
console.log('cross: ok');

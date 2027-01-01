// O código que o relógio põe no QR Code e a assinatura dele.
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { build } from 'esbuild'
const { outputFiles } = await build({ entryPoints: ['lib/camera.js'], bundle: true, format: 'esm', write: false })
const C = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const certo = (s) => crypto.createHash('sha256').update(s).digest('hex')
for (const s of ['', 'abc', 'a'.repeat(55), 'b'.repeat(56), 'c'.repeat(64), 'd'.repeat(700)]) assert.equal(C.sha256(s), certo(s))
for (let i = 0; i < 300; i++) { const s = crypto.randomBytes(i).toString('hex'); assert.equal(C.sha256(s), certo(s)) }
const chave = 'x'.repeat(43)
const h = certo(chave)
const x = { id: '1798750300000', inicio: 1798750300000, fim: 1798750300000 + 3000e3, feito: true, r: { v: 1, k: 'ab12cd34:1xyz', n: 'Hyrox', l: [['run', 'Corrida 1', null, 312.4, 1000, null], ['station', 'SkiErg', null, 275, 0, 'ski']] } }
const c = C.codigoCamera(chave, x)
const [, corpo, mac] = /^(.*)\.([0-9a-f]{16})$/.exec(c)
assert.equal(corpo, ['1', h.slice(0, 10), (1798750300000).toString(36), (3000).toString(36), 1, '8o-rs_7n', 'p:' + certo('ab12cd34:1xyz').slice(0, 8)].join('.'))
assert.equal(mac, certo(h + '|' + corpo + '|' + h).slice(0, 16))
const hx = C.codigoCamera(chave, { ...x, feito: false, r: { v: 1, d: 'open-m', f: 'meio', l: [['run', 150, 500]] } })
assert.ok(hx.includes('.0.46-dw.h:open-m:meio.'))
// 24 etapas (12 corridas e 12 estações) têm que caber num QR Code de no máximo 57 quadradinhos (213 letras na correção média)
const longo = C.SITE + C.codigoCamera(chave, { ...x, r: { ...x.r, l: Array.from({ length: 24 }, (_, i) => (i % 2 ? ['station', 'x', null, 199, 0, null] : ['run', 'x', null, 312, 1000, null])) } })
assert.ok(longo.length <= 213, String(longo.length))
console.log('camera: ok (' + longo.length + ' letras com 24 etapas)')

// Controla a janela do simulador: node cdp.mjs <porta> <arquivo.js> -> roda o código na página e imprime o resultado
import { readFileSync } from 'node:fs'
const [porta, arq, qual = 'index.html'] = process.argv.slice(2)
const l = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()
if (arq === 'lista') { console.log(l.map((x) => `${x.type} ${x.title} ${x.url}`).join('\n')); process.exit() }
const a = l.find((x) => x.url.includes(qual))
const ws = new WebSocket(a.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(async()=>{${readFileSync(arq, 'utf8')}})()`, awaitPromise: true, returnByValue: true, userGesture: true } }))
ws.onmessage = (m) => { const j = JSON.parse(m.data); if (j.id === 1) { const r = j.result; console.log(typeof r.result?.value === 'string' ? r.result.value : JSON.stringify(r.exceptionDetails ?? r.result)); process.exit() } }
setTimeout(() => { console.log('sem resposta'); process.exit(1) }, 60000)

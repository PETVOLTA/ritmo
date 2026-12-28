// Prepara a pasta para o pacote da loja da Zepp: só Balance 2 (o relógio que vamos testar), sem internet e sem tela de teste.
import { cpSync, readFileSync, writeFileSync } from 'node:fs'

writeFileSync('lib/variante.js', 'export const LOJA = true\n')
const a = JSON.parse(readFileSync('app.json', 'utf8'))
const t = a.targets.common
delete t.module['app-side']
t.platforms = [9568512, 9568513, 9568515].map((deviceSource) => ({ name: 'balance2', deviceSource }))
a.app.version = { code: 10, name: '1.0.0' }
a.app.description = 'Guia de tiros e prova hibrida dentro do treino'
writeFileSync('app.json', JSON.stringify(a, null, 2))
cpSync('assets/common.r', 'assets/common', { recursive: true }) // pacote de um relógio só usa a pasta sem sufixo
